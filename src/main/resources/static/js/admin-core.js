/* Gestionale Corner Pub — funzioni comuni: dati, date, finestre, avvisi. */
'use strict';

/* ---------- Testo e numeri ---------- */

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

// Tutto quello che arriva dal server passa da qui prima di finire nella pagina.
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[ch]));

const plural = (n, one, many) => `${n} ${Number(n) === 1 ? one : many}`;
const money = value => Number(value || 0).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' });
const fold = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const matches = (query, ...fields) => {
  const text = fold(fields.join(' '));
  return fold(query).split(/\s+/).filter(Boolean).every(word => text.includes(word));
};
const fullName = person => [person?.name, person?.surname].filter(Boolean).join(' ').trim() || 'Senza nome';
const sum = (list, pick) => list.reduce((total, entry) => total + Number(pick(entry) || 0), 0);
const groupBy = (list, pick) => {
  const map = new Map();
  list.forEach(entry => {
    const key = pick(entry);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(entry);
  });
  return map;
};

/* ---------- Icone ---------- */

const ICONS = {
  today: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  book: '<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>',
  menu: '<path d="M4 11a8 6 0 0 1 16 0zM3 14.5h18M5 18h14a0 0 0 0 1 0 0 3 3 0 0 1-3 3H8a3 3 0 0 1-3-3z"/>',
  promo: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.2"/>',
  event: '<path d="M3 9V6h18v3a3 3 0 0 0 0 6v3H3v-3a3 3 0 0 0 0-6zM14 6v12"/>',
  special: '<path d="M4 10v4h4l8 5V5L8 10zM19 9.500a4 4 0 0 1 0 5"/>',
  gift: '<rect x="4" y="11" width="16" height="10" rx="1"/><path d="M3 7h18v4H3zM12 7v14M12 7c-4 0-5-4-2.500-4S12 7 12 7s0-4 2.500-4S16 7 12 7"/>',
  people: '<circle cx="9" cy="8" r="3.500"/><path d="M2.500 20a6.500 6.500 0 0 1 13 0M16 5a3.500 3.500 0 0 1 0 6.500M18 14.500a6.500 6.500 0 0 1 3.500 5.500"/>',
  more: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  run: '<circle cx="15" cy="4.500" r="1.800"/><path d="M6 10l4-3 4 2-3 5 4 2v5M11 14l-2 3H5M14 9l2 3h3"/>',
  exit: '<path d="M14 4H5v16h9M10 12h11M17 8l4 4-4 4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  search: '<circle cx="11" cy="11" r="6.500"/><path d="M16 16l5 5"/>',
  phone: '<path d="M5 3h4l2 5-2.500 1.500a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/>',
  chat: '<path d="M4 20l1.500-4.500A8 8 0 1 1 8.500 18.500zM9 10h6M9 13h4"/>',
  edit: '<path d="M4 20l1-4L16 5l3 3L8 19zM13.500 7.500l3 3"/>',
  star: '<path d="M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900L12 16.900 6.800 19.700l1-5.900L3.500 9.700l5.900-.8z"/>',
  photo: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.500" cy="10" r="1.500"/><path d="M5 18l5-5 3 3 3-3 4 4"/>',
  alert: '<path d="M12 4l9 16H3zM12 10v4M12 17v.5"/>',
  right: '<path d="M9 5l7 7-7 7"/>',
  table: '<path d="M3 8h18M6 8v11M18 8v11"/>',
};
const icon = name => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ''}</svg>`;

/* ---------- Date (sempre ora italiana) ---------- */

const romeDay = (date = new Date()) => date.toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
const today = () => romeDay();
const romeTime = () => new Date().toLocaleTimeString('it-IT', { timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit' });
const isoDay = value => String(value ?? '').slice(0, 10);
const hhmm = value => {
  const text = String(value ?? '');
  return text.includes('T') ? text.slice(11, 16) : text.slice(0, 5);
};
const addDays = (iso, days) => {
  const date = new Date(`${iso}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};
const weekday = iso => new Date(`${iso}T12:00:00Z`).getUTCDay() || 7;
const dayText = (iso, options) => {
  if (!iso) return '';
  const date = new Date(`${isoDay(iso)}T12:00:00Z`);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('it-IT', { timeZone: 'UTC', ...options });
};
const longDay = iso => {
  const text = dayText(iso, { weekday: 'long', day: 'numeric', month: 'long' });
  if (isoDay(iso) === today()) return `Oggi, ${text}`;
  if (isoDay(iso) === addDays(today(), 1)) return `Domani, ${text}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
};
const shortDay = iso => dayText(iso, { weekday: 'short', day: 'numeric', month: 'short' });
const plainDay = iso => dayText(iso, isoDay(iso).slice(0, 4) === today().slice(0, 4)
  ? { day: 'numeric', month: 'long' } : { day: 'numeric', month: 'long', year: 'numeric' });

const SLOTS = ['20:00', '20:30', '21:00', '21:30', '22:00', '22:30', '23:00'];
const WEEKDAYS = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];

/* ---------- Telefono ---------- */

const cleanPhone = value => String(value ?? '').trim().replace(/^(\+|00)39/, '').replace(/\D/g, '');
const waNumber = value => {
  const digits = String(value ?? '').replace(/\D/g, '');
  return digits.length > 10 && digits.startsWith('39') ? digits : `39${digits}`;
};
const contactLinks = person => (cleanPhone(person.phone) ? `
  <a class="icon-btn" href="tel:${cleanPhone(person.phone)}" aria-label="Chiama ${esc(fullName(person))}">${icon('phone')}</a>
  <a class="icon-btn" href="https://wa.me/${waNumber(person.phone)}" target="_blank" rel="noopener"
     aria-label="Scrivi su WhatsApp a ${esc(fullName(person))}">${icon('chat')}</a>` : '');

/* ---------- Dati ---------- */

const cache = new Map();
const CACHE_MS = 15000;

function serverMessage(body, status) {
  const text = String(body?.error || body?.message || '').replace(/^Unexpected error:\s*/i, '').trim();
  if (text === 'Validation failed') return 'Controlla i campi: manca qualcosa o un valore non è valido.';
  if (status === 413 || /upload size/i.test(text)) return 'La foto è troppo pesante. Usane una sotto i 10 MB.';
  if (/value too long/i.test(text)) return 'Un testo è troppo lungo: accorcialo e riprova.';
  const technical = !text || /sql|constraint|could not|hibernate|exception|java\.|null|JSON|PRIVACY_|ALLERGENS_/i.test(text);
  return technical ? (body?.message && !/sql|constraint|java\.|Unexpected/i.test(body.message) ? body.message : 'Il server non è riuscito a completare la richiesta. Riprova.') : text;
}

async function api(url, { method = 'GET', json, form } = {}) {
  const options = { method, headers: { Accept: 'application/json' }, credentials: 'same-origin' };
  if (json !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(json);
  } else if (form) {
    options.body = form;
  }
  let res;
  try {
    res = await fetch(url, options);
  } catch (err) {
    throw new Error('Connessione assente. Controlla internet e riprova.');
  }
  if (res.redirected && res.url.includes('login.html')) {
    location.href = '/login.html?scaduta';
    throw new Error('Accesso scaduto. Rientra con la password.');
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(serverMessage(body, res.status));
  if (method !== 'GET') cache.clear();
  return body;
}

function load(url, { fresh = false } = {}) {
  const hit = cache.get(url);
  if (!fresh && hit && Date.now() - hit.at < CACHE_MS) return hit.promise;
  const promise = api(url);
  cache.set(url, { at: Date.now(), promise });
  promise.catch(() => cache.delete(url));
  return promise;
}
const loadList = async (url, options) => {
  const data = await load(url, options);
  return Array.isArray(data) ? data : [];
};

// Le foto del telefono pesano molto: le riduce prima di inviarle.
async function shrinkPhoto(file) {
  if (!file || file.size < 700000 || file.type === 'image/gif' || file.type === 'image/svg+xml') return file;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(done => canvas.toBlob(done, 'image/jpeg', 0.88));
    return blob && blob.size < file.size ? new File([blob], 'foto.jpg', { type: 'image/jpeg' }) : file;
  } catch (err) {
    return file;
  }
}

/* ---------- Avvisi brevi ---------- */

function toast(text, { undo, bad = false } = {}) {
  const box = $('#toasts');
  const item = document.createElement('div');
  item.className = `toast${bad ? ' is-bad' : ''}`;
  item.append(text);
  const remove = () => {
    item.remove();
    if (!box.children.length && box.matches(':popover-open')) box.hidePopover();
  };
  if (undo) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Annulla';
    button.addEventListener('click', () => { remove(); undo(); });
    item.append(button);
  }
  box.append(item);
  // Il popover tiene l'avviso sopra anche alle finestre aperte.
  if (box.showPopover) {
    if (box.matches(':popover-open')) box.hidePopover();
    box.showPopover();
  }
  setTimeout(remove, undo || bad ? 7000 : 3500);
}

const failed = err => toast(err.message || 'Qualcosa non ha funzionato. Riprova.', { bad: true });

/* ---------- Conferma ---------- */

function ask({ title, text = '', ok = 'Conferma', cancel = 'Annulla', danger = false, typed = '' }) {
  const dialog = $('#ask');
  dialog.innerHTML = `
    <form method="dialog">
      <h2 id="askTitle">${esc(title)}</h2>
      ${text ? `<p>${esc(text)}</p>` : ''}
      ${typed ? `<label class="field"><span>Per confermare scrivi ${esc(typed)}</span>
        <input name="typed" autocomplete="off" autocapitalize="characters"></label>` : ''}
      <div class="ask-foot">
        <button class="btn" value="no">${esc(cancel)}</button>
        <button class="btn ${danger ? 'btn-danger' : 'btn-main'}" value="ok" ${typed ? 'disabled' : ''}>${esc(ok)}</button>
      </div>
    </form>`;
  const confirm = $('[value=ok]', dialog);
  $('[name=typed]', dialog)?.addEventListener('input', event => {
    confirm.disabled = event.target.value.trim().toUpperCase() !== typed;
  });
  // Invio da tastiera non deve mai valere come conferma di una cancellazione.
  $('form', dialog).addEventListener('keydown', event => {
    if (event.key === 'Enter' && event.target.tagName === 'INPUT') event.preventDefault();
  });
  dialog.returnValue = 'no';
  dialog.showModal();
  (danger ? $('[value=no]', dialog) : confirm).focus();
  return new Promise(resolve => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'ok'), { once: true });
  });
}

/* ---------- Finestra di modifica ---------- */

const sheet = {
  dirty: false,
  open({ title, body, submit = 'Salva', onSubmit, onReady, danger }) {
    const dialog = $('#sheet');
    dialog.innerHTML = `
      <form class="sheet-form" novalidate>
        <header><h2 id="sheetTitle">${esc(title)}</h2>
          <button type="button" class="icon-btn" data-act="closeSheet" aria-label="Chiudi">${icon('close')}</button></header>
        <div class="sheet-body">${body}<p class="form-error" role="alert" hidden></p></div>
        ${onSubmit || danger ? `<footer>
          ${danger ? `<button type="button" class="btn btn-text-danger" id="sheetDanger">${esc(danger.label)}</button>` : ''}
          ${onSubmit ? `<button class="btn btn-main" id="sheetSubmit">${esc(submit)}</button>` : ''}
        </footer>` : ''}
      </form>`;
    const form = $('form', dialog);
    sheet.dirty = false;
    ['input', 'change'].forEach(type => form.addEventListener(type, event => {
      if (!event.target.closest('[data-no-dirty]')) sheet.dirty = true;
      event.target.closest('.field')?.classList.remove('is-wrong');
    }));
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (!onSubmit || !sheet.valid(form)) return;
      const button = $('#sheetSubmit', dialog);
      button.disabled = true;
      button.textContent = 'Salvo…';
      try {
        await onSubmit(form);
        sheet.close();
      } catch (err) {
        sheet.error(err.message);
      } finally {
        button.disabled = false;
        button.textContent = submit;
      }
    });
    $('#sheetDanger', dialog)?.addEventListener('click', async () => {
      try {
        if (await danger.run()) sheet.close();
      } catch (err) {
        sheet.error(err.message);
      }
    });
    if (!dialog.open) dialog.showModal();
    document.documentElement.classList.add('has-sheet');
    onReady?.(form);
    $('.sheet-body', dialog).scrollTop = 0;
  },
  valid(form) {
    const wrong = [...form.elements].find(el => el.willValidate && !el.checkValidity());
    if (!wrong) {
      sheet.error('');
      return true;
    }
    const field = wrong.closest('.field');
    field?.classList.add('is-wrong');
    const label = $('span', field || form)?.textContent.replace(/\s*\(.*\)$/, '') || 'un campo';
    let message = `Controlla “${label}”.`;
    if (wrong.validity.valueMissing) message = `Manca “${label}”.`;
    else if (wrong.validity.customError) message = wrong.validationMessage;
    sheet.error(message);
    wrong.focus();
    return false;
  },
  error(message) {
    const box = $('#sheet .form-error');
    if (!box) {
      if (message) toast(message, { bad: true });
      return;
    }
    box.textContent = message;
    box.hidden = !message;
    if (message) box.scrollIntoView({ block: 'nearest' });
  },
  close() {
    sheet.dirty = false;
    $('#sheet').close();
  },
  async tryClose() {
    if (sheet.dirty && !await ask({
      title: 'Chiudere senza salvare?', text: 'Le modifiche fatte qui andranno perse.', ok: 'Chiudi senza salvare', cancel: 'Continua',
    })) return;
    sheet.close();
  },
};

/* ---------- Pezzi di modulo ---------- */

const field = (label, control, { hint = '', cls = '' } = {}) => `
  <label class="field ${cls}"><span>${label}</span>${control}${hint ? `<small>${hint}</small>` : ''}</label>`;
const input = (name, value = '', attrs = '') => `<input name="${name}" value="${esc(value)}" ${attrs}>`;
const area = (name, value = '', attrs = '') => `<textarea name="${name}" rows="3" ${attrs}>${esc(value)}</textarea>`;
const select = (name, options, value, attrs = '') => `<select name="${name}" ${attrs}>${options.map(option => {
  const [key, label] = Array.isArray(option) ? option : [option, option];
  return `<option value="${esc(key)}" ${String(key) === String(value ?? '') ? 'selected' : ''}>${esc(label)}</option>`;
}).join('')}</select>`;
const check = (name, label, checked, hint = '') => `
  <label class="check"><input type="checkbox" name="${name}" ${checked ? 'checked' : ''}><i class="knob" aria-hidden="true"></i>
    <span>${label}${hint ? `<small>${hint}</small>` : ''}</span></label>`;
const stepper = (name, value, min, max) => `<div class="stepper">
  <button type="button" data-act="step" data-by="-1" aria-label="Uno in meno">−</button>
  <input name="${name}" type="number" inputmode="numeric" min="${min}" ${max ? `max="${max}"` : ''} value="${esc(value)}" required>
  <button type="button" data-act="step" data-by="1" aria-label="Uno in più">+</button></div>`;
const days = (name, raw) => {
  const chosen = String(raw ?? '').split(/\D+/);
  return `<div class="pills">${WEEKDAYS.map((label, index) => `
    <label class="pill"><input type="checkbox" name="${name}" value="${index + 1}" ${chosen.includes(String(index + 1)) ? 'checked' : ''}><span>${label}</span></label>`).join('')}</div>`;
};
const chosenDays = (form, name) => $$(`[name="${name}"]:checked`, form).map(el => el.value).join(',');

const photoPicker = (name, url, label = 'Foto', removable = false) => `
  <div class="photo-pick">
    <div class="photo-view" id="${name}View">${url ? `<img src="${esc(url)}" alt="">` : icon('photo')}</div>
    <div><strong>${label}</strong>
      <label class="btn btn-small">${url ? 'Cambia foto' : 'Scegli foto'}<input type="file" name="${name}" accept="image/*" data-photo hidden></label>
      ${url && removable ? `<button type="button" class="btn btn-small btn-text-danger" data-photo-remove>Togli foto</button>` : ''}
    </div>
  </div>`;

/* Interruttore: cambia subito, senza pulsante Salva. */
const toggle = (act, on, label, data = '') => `
  <button type="button" class="switch" role="switch" aria-checked="${Boolean(on)}" data-act="${act}" ${data} aria-label="${esc(label)}">
    <i class="knob" aria-hidden="true"></i></button>`;

const empty = (title, text = '', action = '') => `
  <div class="empty"><strong>${title}</strong>${text ? `<p>${text}</p>` : ''}${action}</div>`;
const pageHead = (title, actions = '', sub = '') => `
  <header class="page-head"><div><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div><div class="page-actions">${actions}</div></header>`;
const addButton = (act, label, data = '') => `<button type="button" class="btn btn-main" data-act="${act}" ${data}>${icon('plus')}${label}</button>`;
const searchBox = (id, value, placeholder) => `<label class="search">${icon('search')}
  <input type="search" id="${id}" value="${esc(value)}" placeholder="${placeholder}" aria-label="${placeholder}" autocomplete="off"></label>`;
const tabs = (items, current) => `<nav class="tabs">${items.map(([key, label]) => `
  <a href="#${key}" ${key === current ? 'aria-current="page"' : ''}>${label}</a>`).join('')}</nav>`;

/* Sezioni e comandi: ogni file aggiunge i suoi. */
const views = {};
const actions = {
  closeSheet: () => sheet.tryClose(),
  step(button) {
    const box = button.parentElement.querySelector('input');
    const next = Number(box.value || 0) + Number(button.dataset.by);
    if (next < Number(box.min) || (box.max && next > Number(box.max))) return;
    box.value = next;
    box.dispatchEvent(new Event('input', { bubbles: true }));
  },
};
