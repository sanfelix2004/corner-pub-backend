/* Gestionale Corner Pub — navigazione e avvio. */
'use strict';

const SECTIONS = [
  ['Ogni sera', [['oggi', 'Oggi', 'today'], ['prenotazioni', 'Prenotazioni', 'book'], ['clienti', 'Clienti', 'people']]],
  ['Sul sito', [['menu', 'Menu', 'menu'], ['promozioni', 'Promozioni', 'promo'], ['eventi', 'Eventi', 'event'],
    ['speciali', 'Speciali', 'special'], ['avvento', 'Avvento', 'gift']]],
];
const DOCK = [['oggi', 'Oggi', 'today'], ['prenotazioni', 'Prenotazioni', 'book'], ['menu', 'Menu', 'menu'], ['eventi', 'Eventi', 'event']];
// Vecchi indirizzi salvati nei preferiti dello staff.
const OLD_ROUTES = { home: 'oggi', evidenza: 'menu', categorie: 'menu/categorie', utenti: 'clienti' };

const view = $('#view');
let route = '';
let turn = 0;

const navLink = ([key, label, name]) => `<a href="#${key}" data-route="${key}">${icon(name)}<span>${label}</span></a>`;
$('#sideNav').innerHTML = SECTIONS.map(([title, items]) => `<p>${title}</p>${items.map(navLink).join('')}`).join('');
$('#dock').innerHTML = `${DOCK.map(navLink).join('')}<button type="button" data-act="openNav">${icon('more')}<span>Altro</span></button>`;
$$('.side-foot a').forEach(link => { link.innerHTML = `${icon(link.dataset.icon)}<span>${link.textContent}</span>`; });

const go = target => {
  if (location.hash === `#${target}`) refresh();
  else location.hash = target;
};

const navOpen = open => document.documentElement.classList.toggle('nav-open', open);
actions.openNav = () => navOpen(true);
actions.closeNav = () => navOpen(false);

/* Mentre si scrive nella ricerca, la riga con la casella non viene toccata: la tastiera del telefono resta aperta. */
function paint(html) {
  const active = document.activeElement;
  const keep = active?.type === 'search' && view.contains(active) ? active.closest('.tools') : null;
  if (!keep) {
    view.innerHTML = html;
    return;
  }
  const next = document.createElement('div');
  next.innerHTML = html;
  const twin = $('.tools', next);
  if (!twin) {
    view.innerHTML = html;
    return;
  }
  const nodes = [...next.childNodes];
  const at = nodes.indexOf(twin);
  [...view.childNodes].forEach(node => { if (node !== keep) node.remove(); });
  keep.before(...nodes.slice(0, at));
  keep.after(...nodes.slice(at + 1));
}

/* Ridisegna la sezione senza far perdere il punto in cui si stava leggendo o scrivendo. */
async function draw({ fresh = false, reset = false } = {}) {
  const mine = ++turn;
  const target = route;
  if (reset) view.innerHTML = '<p class="loading">Carico…</p>';
  try {
    const html = await views[target]({ fresh });
    if (mine !== turn) return;
    if (view.dataset.html === html && !reset) return;
    const chips = $('.chips', view)?.scrollLeft;
    const open = $$('details', view).map(box => box.open);
    paint(html);
    view.dataset.html = html;
    if (reset) return;
    if (chips) $('.chips', view)?.scrollTo(chips, 0);
    $$('details', view).forEach((box, index) => { box.open = Boolean(open[index]); });
  } catch (err) {
    if (mine !== turn) return;
    if (!reset) {
      failed(err);
      return;
    }
    view.dataset.html = '';
    view.innerHTML = `<section class="panel">${empty('Non riesco a caricare i dati', esc(err.message), '<button type="button" class="btn" data-act="retry">Riprova</button>')}</section>`;
  }
}
const refresh = options => draw(options);
actions.retry = () => draw({ fresh: true, reset: true });

function open() {
  const wanted = decodeURIComponent(location.hash.slice(1));
  const target = OLD_ROUTES[wanted] || wanted;
  route = views[target] ? target : 'oggi';
  const section = route.split('/')[0];
  $$('[data-route]').forEach(link => {
    if (link.dataset.route === section) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  const label = SECTIONS.flatMap(([, items]) => items).find(([key]) => key === section)?.[1];
  document.title = `${label} – Gestionale Corner Pub`;
  navOpen(false);
  window.scrollTo(0, 0);
  draw({ reset: true });
}

document.addEventListener('click', async event => {
  const target = event.target.closest('[data-act]');
  if (!target || target.dataset.busy) return;
  target.dataset.busy = '1';
  try {
    await actions[target.dataset.act]?.(target);
  } catch (err) {
    failed(err);
  } finally {
    delete target.dataset.busy;
  }
});

/* Ricerche e filtri */
document.addEventListener('input', event => {
  const { id, value } = event.target;
  if (id === 'bookingSearch') booking.query = value.trim();
  else if (id === 'menuSearch') menuFilter.query = value.trim();
  else if (id === 'clientSearch') Object.assign(clients, { query: value.trim(), limit: 60 });
  else return;
  refresh();
});
document.addEventListener('change', event => {
  const { id, value } = event.target;
  if (id === 'bookingDay' && value) { booking.day = value; booking.query = ''; refresh(); }
  if (id === 'eventFilter') { booking.eventId = value; refresh(); }
  if (event.target.matches('[data-photo]')) {
    const file = event.target.files[0];
    if (file) $(`#${event.target.name}View`).innerHTML = `<img src="${URL.createObjectURL(file)}" alt="">`;
  }
});

/* Finestre: Esc e tocco fuori passano dal controllo "modifiche non salvate". */
$('#sheet').addEventListener('cancel', event => { event.preventDefault(); sheet.tryClose(); });
$('#sheet').addEventListener('mousedown', event => { if (event.target === event.currentTarget) sheet.tryClose(); });
$('#sheet').addEventListener('close', () => document.documentElement.classList.remove('has-sheet'));
document.addEventListener('keydown', event => { if (event.key === 'Escape') navOpen(false); });
document.addEventListener('error', event => {
  if (event.target.tagName === 'IMG' && event.target.closest('.thumb, .photo-view')) event.target.outerHTML = icon('photo');
}, true);

/* Le prenotazioni nuove arrivano da sole, senza ricaricare la pagina. */
const LIVE = ['oggi', 'prenotazioni', 'prenotazioni/eventi'];
const live = () => {
  if (document.hidden || !LIVE.includes(route) || $('#sheet').open || $('#ask').open) return;
  draw({ fresh: true });
};
setInterval(live, 45000);
document.addEventListener('visibilitychange', live);

window.addEventListener('hashchange', open);
open();
loadGates().catch(() => {});
