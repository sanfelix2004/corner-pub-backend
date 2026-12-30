/* Gestionale Corner Pub — Menu, categorie, piatti in evidenza, promozioni. */
'use strict';

const NO_PHOTO = '/images/about-img.png';
const photoOf = url => (url && !String(url).includes('about-img') ? url : '');
const thumb = url => `<span class="thumb">${photoOf(url) ? `<img src="${esc(url)}" alt="" loading="lazy">` : icon('photo')}</span>`;
const menuFilter = { query: '', category: '' };

const loadCategories = async options => (await loadList('/admin/categories', options)).map(entry => ({ id: entry.id, name: entry.name }));
const loadMenu = options => Promise.all([loadList('/admin/menu', options), loadCategories(options), loadList('/admin/in_evidenza', options)]);
const menuTabs = current => tabs([['menu', 'Piatti'], ['menu/categorie', 'Categorie']], current);

/* ---------- Piatti ---------- */

const dishRow = (dish, starred) => `
  <li class="row dish ${dish.visibile ? '' : 'is-off'}">
    <button type="button" class="row-main with-thumb" data-act="editDish" data-id="${dish.id}">
      ${thumb(dish.imageUrl)}
      <span class="row-text"><strong>${esc(dish.titolo)}</strong>
        <span class="clip">${esc(dish.descrizione || 'Senza descrizione')}</span>
        <b>${money(dish.prezzo)}</b></span>
    </button>
    <div class="row-side">
      <button type="button" class="icon-btn star" data-act="starDish" data-id="${dish.id}" aria-pressed="${starred}"
        aria-label="${esc(dish.titolo)}: in evidenza">${icon('star')}</button>
      <span class="switch-word">${dish.visibile ? 'Sul sito' : 'Nascosto'}</span>
      ${toggle('showDish', dish.visibile, `${dish.titolo}: visibile sul sito`, `data-id="${dish.id}"`)}
    </div>
  </li>`;

views.menu = async options => {
  const [dishes, categories, highlights] = await loadMenu(options);
  const starred = new Set(highlights.map(entry => entry.itemId));
  const names = categories.map(category => category.name);
  dishes.forEach(dish => { if (!names.includes(dish.categoryName)) names.push(dish.categoryName); });
  const hidden = dishes.filter(dish => !dish.visibile);
  const special = { '*evidenza': dish => starred.has(dish.id), '*nascosti': dish => !dish.visibile };
  if (menuFilter.category && !special[menuFilter.category] && !names.includes(menuFilter.category)) menuFilter.category = '';
  const pick = special[menuFilter.category] || (dish => !menuFilter.category || dish.categoryName === menuFilter.category);
  const shown = dishes.filter(dish => pick(dish) && matches(menuFilter.query, dish.titolo, dish.descrizione, dish.categoryName));
  const chip = (key, label, count) => `<button type="button" class="chip" data-act="menuCategory" data-key="${esc(key)}"
    aria-pressed="${menuFilter.category === key}">${esc(label)} <b>${count}</b></button>`;
  const groups = names.map(name => [name, shown.filter(dish => dish.categoryName === name)]).filter(([, list]) => list.length);

  return `
    ${pageHead('Menu', addButton('newDish', 'Nuovo piatto'), 'Tocca un piatto per cambiare prezzo, foto o allergeni. La stella lo mette in evidenza sul sito.')}
    ${menuTabs('menu')}
    <div class="tools">${searchBox('menuSearch', menuFilter.query, 'Cerca un piatto')}</div>
    <div class="chips">${chip('', 'Tutti', dishes.length)}${chip('*evidenza', 'In evidenza', dishes.filter(special['*evidenza']).length)}
      ${hidden.length ? chip('*nascosti', 'Nascosti', hidden.length) : ''}
      ${names.map(name => chip(name, name, dishes.filter(dish => dish.categoryName === name).length)).join('')}</div>
    ${groups.map(([name, list]) => `<section class="panel"><header class="panel-head"><h2>${esc(name)}</h2><p>${plural(list.length, 'piatto', 'piatti')}</p></header>
      <ul class="rows">${list.map(dish => dishRow(dish, starred.has(dish.id))).join('')}</ul></section>`).join('')
    || `<section class="panel">${empty(dishes.length ? 'Nessun piatto trovato' : 'Il menu è vuoto', dishes.length ? 'Prova con un\'altra parola o categoria.' : 'Crea prima una categoria, poi aggiungi i piatti.')}</section>`}`;
};

actions.menuCategory = button => { menuFilter.category = button.dataset.key; refresh(); };
const findDish = async id => (await loadList('/admin/menu')).find(dish => String(dish.id) === String(id));

actions.showDish = async button => {
  const id = button.dataset.id;
  const flip = () => api(`/admin/menu/${id}/toggle`, { method: 'PATCH' }).then(dish => { refresh(); return dish; });
  const dish = await flip();
  toast(dish.visibile ? `${dish.titolo} è di nuovo sul sito.` : `${dish.titolo} è nascosto dal sito.`, { undo: () => flip().catch(failed) });
};

actions.starDish = async button => {
  const dish = await findDish(button.dataset.id);
  const current = (await loadList('/admin/in_evidenza')).filter(entry => entry.itemId === dish.id);
  if (current.length) {
    for (const entry of current) await api(`/admin/in_evidenza/${entry.id}`, { method: 'DELETE' });
  } else {
    await api('/admin/in_evidenza', { method: 'POST', json: { categoria: dish.categoryName, itemId: dish.id } });
  }
  refresh();
  toast(current.length ? `${dish.titolo} non è più in evidenza.` : `${dish.titolo} è in evidenza sul sito.`);
};

const ALLERGEN_STATES = [['', 'No'], ['CONTAINS', 'Contiene'], ['MAY_CONTAIN', 'Tracce']];

async function dishSheet(dish = {}) {
  const isNew = !dish.id;
  const [categories, allergens] = await Promise.all([loadCategories(), loadList('/admin/menu/allergens')]);
  if (!categories.length) {
    toast('Prima crea una categoria.', { bad: true });
    go('menu/categorie');
    return;
  }
  const state = Object.fromEntries((dish.allergens || []).map(entry => [entry.code, entry.status]));
  const count = Object.values(state).filter(status => status !== 'FREE').length;
  const category = dish.categoryName || (categories.some(entry => entry.name === menuFilter.category) ? menuFilter.category : '');
  sheet.open({
    title: isNew ? 'Nuovo piatto' : dish.titolo,
    submit: isNew ? 'Aggiungi al menu' : 'Salva modifiche',
    body: `
      ${photoPicker('image', photoOf(dish.imageUrl), 'Foto del piatto', true)}
      ${field('Nome', input('titolo', dish.titolo, 'required'))}
      <div class="two">
        ${field('Prezzo (€)', input('prezzo', dish.prezzo == null ? '' : Number(dish.prezzo).toFixed(2).replace('.', ','), 'inputmode="decimal" required autocomplete="off"'))}
        ${field('Categoria', select('categoryName', [['', 'Scegli…'], ...categories.map(entry => entry.name)], category, 'required'))}
      </div>
      ${field('Descrizione (ingredienti)', area('descrizione', dish.descrizione))}
      ${check('visibile', 'Mostra sul sito', dish.visibile !== false)}
      <details class="fold" ${count ? 'open' : ''}><summary>Allergeni <span id="allergenCount">${count || 'nessuno'}</span></summary>
        <div class="allergens">${allergens.map(entry => `<fieldset><legend>${esc(entry.label)}</legend><div class="segment">${ALLERGEN_STATES.map(([value, label]) => `
          <label><input type="radio" name="al-${esc(entry.code)}" value="${value}" ${(state[entry.code] === 'FREE' ? '' : state[entry.code] || '') === value ? 'checked' : ''}><span>${label}</span></label>`).join('')}</div></fieldset>`).join('')}</div>
      </details>`,
    danger: isNew ? null : { label: 'Elimina piatto', run: () => deleteDish(dish) },
    onReady(form) {
      const price = form.prezzo;
      const checkPrice = () => price.setCustomValidity(price.value.trim() && !/^\d+([.,]\d{1,2})?$/.test(price.value.trim()) ? 'Scrivi il prezzo così: 8,50' : '');
      price.addEventListener('input', checkPrice);
      form.addEventListener('change', () => {
        $('#allergenCount').textContent = $$('.allergens input:checked', form).filter(el => el.value).length || 'nessuno';
      });
      $('[data-photo-remove]', form)?.addEventListener('click', async () => {
        if (!await ask({ title: 'Togliere la foto?', text: 'Il piatto resta nel menu senza foto.', ok: 'Togli foto', danger: true })) return;
        try {
          await api(`/admin/menu/${dish.id}/image`, { method: 'DELETE' });
          $('#imageView').innerHTML = icon('photo');
          $('[data-photo-remove]', form).remove();
          refresh();
          toast('Foto tolta.');
        } catch (err) {
          sheet.error(err.message);
        }
      });
    },
    async onSubmit(form) {
      const data = {
        titolo: form.titolo.value.trim(),
        categoryName: form.categoryName.value,
        descrizione: form.descrizione.value.trim(),
        prezzo: Number(form.prezzo.value.trim().replace(',', '.')),
        visibile: form.visibile.checked,
        allergens: $$('.allergens input:checked', form).filter(el => el.value).map(el => ({ code: el.name.slice(3), status: el.value })),
      };
      const body = new FormData();
      body.append('data', new Blob([JSON.stringify(data)], { type: 'application/json' }));
      const photo = await shrinkPhoto(form.image.files[0]);
      if (photo) body.append('image', photo);
      await api(isNew ? '/admin/menu' : `/admin/menu/${dish.id}`, { method: isNew ? 'POST' : 'PUT', form: body });
      refresh();
      toast(isNew ? `${data.titolo} aggiunto al menu.` : `${data.titolo}: modifiche salvate.`);
    },
  });
}

async function deleteDish(dish) {
  if (!await ask({
    title: `Eliminare ${dish.titolo}?`,
    text: 'Vengono cancellati il piatto e la foto, e il piatto esce anche dalle promozioni. Se vuoi solo toglierlo dal sito per un po\', basta nasconderlo.',
    ok: 'Elimina', danger: true,
  })) return false;
  await api(`/admin/menu/${dish.id}`, { method: 'DELETE' });
  refresh();
  toast(`${dish.titolo} eliminato.`);
  return true;
}
actions.newDish = () => dishSheet();
actions.editDish = async button => dishSheet(await findDish(button.dataset.id));

/* ---------- Categorie ---------- */

views['menu/categorie'] = async options => {
  const [dishes, categories] = await loadMenu(options);
  return `
    ${pageHead('Menu', addButton('newCategory', 'Nuova categoria'), 'Le categorie sono nell\'ordine in cui compaiono sul sito.')}
    ${menuTabs('menu/categorie')}
    <section class="panel">${categories.length ? `<ul class="links">${categories.map(category => `<li>
      <button type="button" data-act="editCategory" data-id="${category.id}"><strong>${esc(category.name)}</strong>
        <span>${plural(dishes.filter(dish => dish.categoryName === category.name).length, 'piatto', 'piatti')}</span>${icon('edit')}</button></li>`).join('')}</ul>`
    : empty('Nessuna categoria', 'Creane una per iniziare, per esempio Panini.')}</section>`;
};

async function categorySheet(category = {}) {
  const isNew = !category.id;
  const count = isNew ? 0 : (await loadList('/admin/menu')).filter(dish => dish.categoryName === category.name).length;
  sheet.open({
    title: isNew ? 'Nuova categoria' : 'Modifica categoria',
    body: field('Nome', input('name', category.name, 'required maxlength="80"'), { hint: count ? 'Il nuovo nome vale anche per i piatti già inseriti.' : '' }),
    danger: isNew ? null : {
      label: 'Elimina categoria',
      async run() {
        if (!await ask({
          title: `Eliminare ${category.name}?`,
          text: count ? `Attenzione: vengono cancellati anche ${count === 1 ? 'il piatto' : `i ${count} piatti`} che contiene, con le foto. Non si può annullare.` : 'La categoria è vuota.',
          ok: 'Elimina', danger: true, typed: count ? 'ELIMINA' : '',
        })) return false;
        await api(`/admin/categories/${category.id}`, { method: 'DELETE' });
        refresh();
        toast('Categoria eliminata.');
        return true;
      },
    },
    async onSubmit(form) {
      const name = form.name.value.trim();
      await api(isNew ? '/admin/categories' : `/admin/categories/${category.id}`, { method: isNew ? 'POST' : 'PUT', json: { name } });
      if (menuFilter.category === category.name) menuFilter.category = name;
      refresh();
      toast(isNew ? 'Categoria aggiunta.' : 'Categoria aggiornata.');
    },
  });
}
actions.newCategory = () => categorySheet();
actions.editCategory = async button => categorySheet((await loadCategories()).find(entry => String(entry.id) === button.dataset.id));

/* ---------- Promozioni ---------- */

const promoState = promo => {
  if (!promo.attiva) return ['Spenta', ''];
  if (isoDay(promo.dataInizio) > today()) return [`Parte il ${plainDay(promo.dataInizio)}`, 'wait'];
  if (promo.dataFine && isoDay(promo.dataFine) < today()) return ['Scaduta', ''];
  return ['Sul sito', 'good'];
};
const promoDiscounts = promo => [...new Set((promo.items || []).map(item => Number(item.scontoPercentuale) || 0))];

views.promozioni = async options => {
  const promos = (await loadList('/admin/promotions', options))
    .sort((a, b) => String(b.dataInizio).localeCompare(String(a.dataInizio)));
  return `
    ${pageHead('Promozioni', addButton('newPromo', 'Nuova promozione'), 'Sconti su uno o più piatti, per un periodo.')}
    <section class="panel">${promos.length ? `<ul class="rows">${promos.map(promo => {
    const [text, tone] = promoState(promo);
    const off = promoDiscounts(promo);
    return `<li class="row"><button type="button" class="row-main" data-act="editPromo" data-id="${promo.id}">
        <strong>${esc(promo.nome)}</strong>
        <span>${off.length > 1 ? 'Sconti diversi' : `−${off[0] || 0}%`} su ${plural((promo.items || []).length, 'piatto', 'piatti')} · dal ${plainDay(promo.dataInizio)} al ${plainDay(promo.dataFine)}</span></button>
        <div class="row-side"><span class="tag ${tone}">${text}</span>${toggle('togglePromo', promo.attiva, `Promozione ${promo.nome} accesa`, `data-id="${promo.id}"`)}</div></li>`;
  }).join('')}</ul>` : empty('Nessuna promozione', 'Quando ne crei una, sul sito compaiono i piatti con il prezzo scontato.')}</section>`;
};

const findPromo = async id => (await loadList('/admin/promotions')).find(promo => String(promo.id) === id);

actions.togglePromo = async button => {
  const on = button.getAttribute('aria-checked') !== 'true';
  await api(`/admin/promotions/${button.dataset.id}/${on ? 'attiva' : 'disattiva'}`, { method: 'PUT' });
  refresh();
  toast(on ? 'Promozione accesa.' : 'Promozione spenta.');
};

async function promoSheet(promo = {}) {
  const isNew = !promo.id;
  const [dishes, categories] = await loadMenu();
  const old = new Map((promo.items || []).map(item => [String(item.itemId), Number(item.scontoPercentuale) || 0]));
  const off = isNew ? [] : promoDiscounts(promo);
  const order = categories.map(category => category.name);
  const groups = [...groupBy(dishes, dish => dish.categoryName)].sort(([a], [b]) => order.indexOf(a) - order.indexOf(b));
  sheet.open({
    title: isNew ? 'Nuova promozione' : 'Modifica promozione',
    submit: isNew ? 'Crea promozione' : 'Salva modifiche',
    body: `
      ${field('Nome', input('nome', promo.nome, 'required placeholder="Es. Martedì dei fritti"'))}
      ${field('Sconto (%)', input('sconto', off.length === 1 ? off[0] : '', `type="number" inputmode="numeric" min="1" max="100" ${off.length > 1 ? 'placeholder="Diversi: scrivi un numero per usarne uno solo"' : 'required'}`))}
      <div class="two">${field('Dal', input('dataInizio', isoDay(promo.dataInizio) || today(), 'type="date" required'))}${field('Al', input('dataFine', isoDay(promo.dataFine), 'type="date" required'))}</div>
      ${field('Descrizione (facoltativa)', area('descrizione', promo.descrizione))}
      <fieldset class="field"><legend>Piatti in promozione <span id="promoCount"></span></legend>
        <div data-no-dirty>${searchBox('promoSearch', '', 'Cerca un piatto')}</div>
        <div class="pick-list">${groups.map(([name, list]) => `<div><h3>${esc(name)}</h3>${list.map(dish => `
          <label class="pick" data-text="${esc(fold(`${dish.titolo} ${name}`))}"><input type="checkbox" name="dish" value="${dish.id}" ${old.has(String(dish.id)) ? 'checked' : ''}>
            <span>${esc(dish.titolo)}</span><b>${money(dish.prezzo)}</b></label>`).join('')}</div>`).join('')}</div></fieldset>`,
    danger: isNew ? null : {
      label: 'Elimina',
      async run() {
        if (!await ask({ title: `Eliminare ${promo.nome}?`, text: 'Se vuoi solo sospenderla, basta spegnerla.', ok: 'Elimina', danger: true })) return false;
        await api(`/admin/promotions/${promo.id}`, { method: 'DELETE' });
        refresh();
        toast('Promozione eliminata.');
        return true;
      },
    },
    onReady(form) {
      const count = () => { $('#promoCount').textContent = `(${$$('[name=dish]:checked', form).length} scelti)`; };
      form.addEventListener('change', count);
      $('#promoSearch').addEventListener('input', event => {
        $$('.pick', form).forEach(row => { row.hidden = !row.dataset.text.includes(fold(event.target.value.trim())); });
        $$('.pick-list > div', form).forEach(box => { box.hidden = !$('.pick:not([hidden])', box); });
      });
      count();
    },
    async onSubmit(form) {
      const ids = $$('[name=dish]:checked', form).map(el => el.value);
      if (!ids.length) throw new Error('Scegli almeno un piatto.');
      if (form.dataFine.value < form.dataInizio.value) throw new Error('La data di fine viene prima di quella di inizio.');
      const discount = Number(form.sconto.value);
      if (!discount && ids.some(id => !old.has(id))) throw new Error('Scrivi lo sconto per i piatti che hai aggiunto.');
      await api(isNew ? '/admin/promotions' : `/admin/promotions/${promo.id}`, {
        method: isNew ? 'POST' : 'PUT',
        json: {
          nome: form.nome.value.trim(),
          descrizione: form.descrizione.value.trim(),
          dataInizio: form.dataInizio.value,
          dataFine: form.dataFine.value,
          attiva: isNew ? true : promo.attiva,
          items: ids.map(id => ({ menuItemId: Number(id), scontoPercentuale: discount || old.get(id) })),
        },
      });
      refresh();
      toast(isNew ? 'Promozione creata.' : 'Promozione aggiornata.');
    },
  });
}
actions.newPromo = () => promoSheet();
actions.editPromo = async button => promoSheet(await findPromo(button.dataset.id));
