/* Gestionale Corner Pub — Eventi, speciali, calendario dell'Avvento. */
'use strict';

/* ---------- Lettura di un evento ---------- */

const eventDays = event => {
  const list = Array.isArray(event.prossimeDate) ? event.prossimeDate.map(isoDay) : [];
  if (list.length) return list;
  return !event.ricorrente && isoDay(event.data) >= today() ? [isoDay(event.data)] : [];
};
const isPastEvent = event => (event.ricorrente
  ? Boolean(event.dataFine) && isoDay(event.dataFine) < today()
  : isoDay(event.data) < today());
const upcomingEvents = events => events.filter(event => !isPastEvent(event))
  .sort((a, b) => String(a.data).localeCompare(String(b.data)));
const repeatText = raw => {
  const names = ['lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato', 'domenica'];
  const list = String(raw ?? '').split(/\D+/).filter(Boolean).map(day => names[day - 1]).filter(Boolean);
  return list.length ? `Ogni ${list.join(', ').replace(/, ([^,]*)$/, ' e $1')}` : '';
};
const eventWhen = (event, brief = false) => {
  if (event.ricorrente) return repeatText(event.giorniSettimana) || 'Ogni settimana';
  return `${brief ? shortDay(event.data) : longDay(event.data)}${brief ? '' : ` alle ${hhmm(event.data)}`}`;
};
const eventSeats = event => {
  if (event.figliCount) return plural(event.figliCount, 'data', 'date');
  const used = Number(event.postiOccupati || 0);
  if (!event.postiTotali) return `${plural(used, 'iscritto', 'iscritti')}, posti illimitati`;
  return used >= event.postiTotali ? `Al completo (${event.postiTotali})` : `${used} di ${event.postiTotali} posti`;
};

/* ---------- Eventi ---------- */

const eventRow = event => `
  <li class="row">
    <button type="button" class="row-main with-thumb" data-act="editEvent" data-id="${event.id}">
      ${thumb(event.posterUrl)}
      <span class="row-text"><strong>${esc(event.titolo)}</strong>
        <span>${eventWhen(event)}${event.ricorrente ? ` alle ${hhmm(event.data)}${event.dataFine ? `, fino al ${plainDay(event.dataFine)}` : ''}` : ''}</span>
        <span>${eventSeats(event)}${event.ricorrente && !event.figliCount ? ' per la prossima data' : ''}
          ${event.specialeId ? '<span class="tag">Collegato a uno speciale</span>' : ''}</span></span>
    </button>
    <div class="row-side">
      <button type="button" class="btn btn-small" data-act="eventGuests" data-id="${event.id}">${icon('people')}Iscritti</button>
    </div>
  </li>`;

const eventBlock = (event, children) => (children.length ? `${eventRow(event)}
  <li class="nested"><details><summary>${plural(children.length, 'data', 'date')} da questo evento</summary>
    <ul class="rows">${children.map(eventRow).join('')}</ul></details></li>` : eventRow(event));

views.eventi = async options => {
  const events = await loadList('/admin/events', options);
  const ids = new Set(events.map(event => event.id));
  const children = groupBy(events.filter(event => ids.has(event.parentEventId)), event => event.parentEventId);
  const roots = events.filter(event => !ids.has(event.parentEventId));
  const next = upcomingEvents(roots);
  const past = roots.filter(isPastEvent).reverse();
  const list = group => `<ul class="rows">${group.map(event => eventBlock(event, upcomingEvents(children.get(event.id) || []))).join('')}</ul>`;
  return `
    ${pageHead('Eventi', addButton('newEvent', 'Nuovo evento'), 'Serate a cui i clienti si iscrivono dal sito.')}
    <section class="panel">${next.length ? list(next) : empty('Nessun evento in programma', 'Crea un evento e i clienti potranno iscriversi dal sito.')}</section>
    ${past.length ? `<details class="fold panel"><summary>Eventi passati <span>${past.length}</span></summary>${list(past)}</details>` : ''}`;
};

const findEvent = async id => (await loadList('/admin/events')).find(event => String(event.id) === String(id));

function eventSheet(event = {}) {
  const isNew = !event.id;
  const series = event.figliCount > 0;
  sheet.open({
    title: isNew ? 'Nuovo evento' : 'Modifica evento',
    submit: isNew ? 'Crea evento' : 'Salva modifiche',
    body: `
      ${photoPicker('poster', photoOf(event.posterUrl), 'Locandina', true)}
      ${field('Titolo', input('titolo', event.titolo, 'required'))}
      <div class="two">
        ${field('Data', input('day', isoDay(event.data), `type="date" required ${isNew ? `min="${today()}"` : ''}`))}
        ${field('Ora di inizio', input('time', hhmm(event.data) || '20:00', 'type="time" required'))}
      </div>
      ${event.parentEventId ? '' : check('ricorrente', 'Si ripete ogni settimana', event.ricorrente)}
      <div id="repeatFields" class="sub">
        <fieldset class="field"><legend>${series ? 'In quale giorno' : 'In quali giorni'}</legend>${days('giorni', event.giorniSettimana)}</fieldset>
        ${field('Fino al (facoltativo)', input('dataFine', isoDay(event.dataFine), 'type="date"'), { hint: 'Vuoto: continua finché non lo fermi tu.' })}
      </div>
      ${field('Posti disponibili (facoltativo)', input('postiTotali', event.postiTotali || '', 'type="number" inputmode="numeric" min="1"'), { hint: 'Vuoto: posti illimitati. Se si ripete, i posti valgono per ogni serata.' })}
      ${field('Descrizione', area('descrizione', event.descrizione))}`,
    danger: isNew ? null : { label: 'Elimina evento', run: () => deleteEvent(event) },
    onReady(form) {
      const sync = () => {
        const on = Boolean(form.ricorrente?.checked);
        $('#repeatFields').hidden = !on;
        if (on && !chosenDays(form, 'giorni') && form.day.value) {
          $(`[name=giorni][value="${weekday(form.day.value)}"]`, form).checked = true;
        }
      };
      form.ricorrente?.addEventListener('change', sync);
      sync();
      $('[data-photo-remove]', form)?.addEventListener('click', async () => {
        if (!await ask({ title: 'Togliere la locandina?', text: 'L\'evento resta, senza immagine.', ok: 'Togli', danger: true })) return;
        try {
          await api(`/admin/events/${event.id}/poster`, { method: 'DELETE' });
          $('#posterView').innerHTML = icon('photo');
          $('[data-photo-remove]', form).remove();
          refresh();
          toast('Locandina tolta.');
        } catch (err) {
          sheet.error(err.message);
        }
      });
    },
    async onSubmit(form) {
      const repeat = Boolean(form.ricorrente?.checked);
      const chosen = chosenDays(form, 'giorni');
      if (repeat && !chosen) throw new Error('Scegli almeno un giorno della settimana.');
      if (repeat && series && chosen.includes(',')) throw new Error('Per questo evento si può scegliere un solo giorno.');
      const body = new FormData();
      body.append('titolo', form.titolo.value.trim());
      body.append('descrizione', form.descrizione.value.trim());
      body.append('data', `${form.day.value}T${form.time.value}`);
      if (form.postiTotali.value) body.append('postiTotali', form.postiTotali.value);
      body.append('ricorrente', String(repeat));
      if (repeat) {
        body.append(series ? 'giornoSettimana' : 'giorniSettimana', chosen);
        if (form.dataFine.value) body.append('dataFine', form.dataFine.value);
      }
      const poster = await shrinkPhoto(form.poster.files[0]);
      if (poster) body.append('poster', poster);
      await api(isNew ? '/admin/events' : `/admin/events/${event.id}`, { method: isNew ? 'POST' : 'PUT', form: body });
      refresh();
      toast(isNew ? 'Evento creato: è già prenotabile sul sito.' : 'Evento aggiornato.');
    },
  });
}

async function deleteEvent(event) {
  const guests = (await loadGuests()).filter(guest => guest.event.id === event.id || guest.event.parentEventId === event.id);
  const lost = [];
  if (guests.length) lost.push(`${plural(guests.length, 'iscrizione', 'iscrizioni')}`);
  if (event.figliCount) lost.push(`${plural(event.figliCount, 'data collegata', 'date collegate')}`);
  if (!await ask({
    title: `Eliminare ${event.titolo}?`,
    text: `${lost.length ? `Vengono cancellate anche: ${lost.join(' e ')}. ` : ''}Gli iscritti non vengono avvisati e non si può annullare.`,
    ok: 'Elimina', danger: true, typed: guests.length ? 'ELIMINA' : '',
  })) return false;
  await api(`/admin/events/${event.id}`, { method: 'DELETE' });
  refresh();
  toast('Evento eliminato.');
  return true;
}
actions.newEvent = () => eventSheet();
actions.editEvent = async button => eventSheet(await findEvent(button.dataset.id));

/* ---------- Speciali ---------- */

const specialState = item => {
  if (!item.attivo) return ['Spento', ''];
  if (isoDay(item.dataInizio) > today()) return [`Parte il ${plainDay(item.dataInizio)}`, 'wait'];
  if (item.dataFine && isoDay(item.dataFine) < today()) return ['Scaduto', ''];
  return ['Sul sito', 'good'];
};
const specialWhen = item => [
  repeatText(item.giorniSettimana),
  item.dataFine ? `dal ${plainDay(item.dataInizio)} al ${plainDay(item.dataFine)}` : `dal ${plainDay(item.dataInizio)}, senza fine`,
].filter(Boolean).join(', ').replace(/^d/, 'D');

views.speciali = async options => {
  const list = await loadList('/admin/speciali', options);
  return `
    ${pageHead('Speciali', addButton('newSpecial', 'Nuovo speciale'), 'Annunci in primo piano sul sito, per esempio un panino del mese o una serata.')}
    <section class="panel">${list.length ? `<ul class="rows">${list.map(item => {
    const [text, tone] = specialState(item);
    return `<li class="row"><button type="button" class="row-main with-thumb" data-act="editSpecial" data-id="${item.id}">${thumb(item.immagineUrl)}
        <span class="row-text"><strong>${esc(item.titolo)}</strong><span>${esc(specialWhen(item))}</span>
          ${item.eventoId ? '<span><span class="tag">Prenotabile</span></span>' : ''}</span></button>
        <div class="row-side"><span class="tag ${tone}">${text}</span>${toggle('toggleSpecial', item.attivo, `Speciale ${item.titolo} acceso`, `data-id="${item.id}"`)}</div></li>`;
  }).join('')}</ul>` : empty('Nessuno speciale', 'Usalo per dare risalto a una novità con foto, testo e un pulsante.')}</section>`;
};

const findSpecial = async id => (await loadList('/admin/speciali')).find(item => String(item.id) === String(id));

actions.toggleSpecial = async button => {
  const on = button.getAttribute('aria-checked') !== 'true';
  await api(`/admin/speciali/${button.dataset.id}/${on ? 'attiva' : 'disattiva'}`, { method: 'PUT' });
  refresh();
  toast(on ? 'Speciale acceso.' : 'Speciale spento.');
};

const buttonKind = item => {
  if (item.ctaCategoria) return 'menu';
  if (item.ctaUrl) return 'link';
  return item.ctaTesto ? 'book' : '';
};

async function specialSheet(item = {}) {
  const isNew = !item.id;
  const names = (await loadCategories()).map(category => category.name);
  if (item.ctaCategoria && !names.includes(item.ctaCategoria)) names.push(item.ctaCategoria);
  sheet.open({
    title: isNew ? 'Nuovo speciale' : 'Modifica speciale',
    submit: isNew ? 'Crea speciale' : 'Salva modifiche',
    body: `
      ${photoPicker('immagine', photoOf(item.immagineUrl), 'Immagine')}
      ${field('Titolo', input('titolo', item.titolo, 'required maxlength="120"'))}
      ${field('Riga sopra il titolo (facoltativa)', input('kicker', item.kicker, 'maxlength="120" placeholder="Es. Solo a gennaio"'))}
      ${field('Descrizione', area('descrizione', item.descrizione, 'maxlength="2000"'))}
      <div class="two">${field('Dal', input('dataInizio', isoDay(item.dataInizio) || today(), 'type="date" required'))}
        ${field('Al (facoltativo)', input('dataFine', isoDay(item.dataFine), 'type="date"'), { hint: 'Vuoto: resta sul sito finché non lo spegni.' })}</div>
      <fieldset class="field"><legend>Solo in alcuni giorni (facoltativo)</legend>${days('giorni', item.giorniSettimana)}</fieldset>
      ${field('Pulsante sull\'annuncio', select('kind', [['', 'Nessun pulsante'], ['menu', 'Apre una categoria del menu'], ['book', 'Porta alle prenotazioni'], ['link', 'Apre un link']], buttonKind(item)))}
      <div class="sub two" id="ctaFields">
        ${field('Scritta sul pulsante', input('ctaTesto', item.ctaTesto, 'maxlength="80" placeholder="Es. Guarda i panini"'))}
        <div id="ctaMenu">${field('Categoria', select('ctaCategoria', names, item.ctaCategoria))}</div>
        <div id="ctaLink">${field('Link', input('ctaUrl', item.ctaUrl, 'inputmode="url" placeholder="https://…"'))}</div>
      </div>
      ${isNew ? `${check('bookable', 'I clienti possono prenotarsi', false, 'Crea anche l\'evento collegato, con le iscrizioni.')}
      <div class="sub" id="bookFields">
        <fieldset class="field"><legend>In quali giorni ci si prenota</legend>${days('eventoGiorni', '')}
          <small>Vuoto: gli stessi giorni dello speciale.</small></fieldset>
        <div class="two">${field('Ora', input('eventoOra', '20:00', 'type="time"'))}${field('Posti (facoltativo)', input('eventoPostiTotali', '', 'type="number" inputmode="numeric" min="1"'), { hint: 'Vuoto: illimitati' })}</div>
      </div>` : item.eventoId ? check('mostraPrenotati', 'Mostra il pulsante “Prenotati ora”', item.mostraPrenotati !== false, 'Lo speciale ha un evento collegato.') : ''}
      ${check('attivo', 'Mostra sul sito', item.attivo !== false)}`,
    danger: isNew ? null : { label: 'Elimina', run: () => deleteSpecial(item) },
    onReady(form) {
      const sync = () => {
        const kind = form.kind.value;
        $('#ctaFields').hidden = !kind;
        $('#ctaMenu').hidden = kind !== 'menu';
        $('#ctaLink').hidden = kind !== 'link';
        form.ctaTesto.required = Boolean(kind);
        form.ctaUrl.required = kind === 'link';
        if ($('#bookFields')) $('#bookFields').hidden = !form.bookable.checked;
      };
      form.addEventListener('change', sync);
      sync();
    },
    async onSubmit(form) {
      if (form.dataFine.value && form.dataFine.value < form.dataInizio.value) throw new Error('La data di fine viene prima di quella di inizio.');
      const kind = form.kind.value;
      const body = new FormData();
      const put = (key, value) => { if (value) body.append(key, value); };
      body.append('titolo', form.titolo.value.trim());
      body.append('kicker', form.kicker.value.trim());
      body.append('descrizione', form.descrizione.value.trim());
      body.append('dataInizio', form.dataInizio.value);
      put('dataFine', form.dataFine.value);
      put('giorniSettimana', chosenDays(form, 'giorni'));
      body.append('ctaTesto', kind ? form.ctaTesto.value.trim() : '');
      body.append('ctaCategoria', kind === 'menu' ? form.ctaCategoria.value : '');
      body.append('ctaUrl', kind === 'link' ? form.ctaUrl.value.trim() : '');
      body.append('attivo', String(form.attivo.checked));
      if (isNew) {
        const bookable = form.bookable.checked;
        body.append('tema', 'default');
        body.append('creaEventoSubordinato', String(bookable));
        body.append('mostraPrenotati', String(bookable));
        if (bookable) {
          const own = chosenDays(form, 'eventoGiorni');
          if (!own && !chosenDays(form, 'giorni') && !form.dataFine.value) throw new Error('Scegli in quali giorni ci si prenota, oppure metti una data di fine.');
          body.append('eventoPeriodoMode', own ? 'RICORRENTE' : 'STESSO');
          put('eventoGiorniSettimana', own);
          put('eventoOra', form.eventoOra.value);
          put('eventoPostiTotali', form.eventoPostiTotali.value);
        }
      } else {
        body.append('mostraPrenotati', String(Boolean(form.mostraPrenotati?.checked)));
      }
      const photo = await shrinkPhoto(form.immagine.files[0]);
      if (photo) body.append('immagine', photo);
      await api(isNew ? '/admin/speciali' : `/admin/speciali/${item.id}`, { method: isNew ? 'POST' : 'PUT', form: body });
      refresh();
      toast(isNew ? 'Speciale creato.' : 'Speciale aggiornato.');
    },
  });
}

async function deleteSpecial(item) {
  if (!await ask({ title: `Eliminare ${item.titolo}?`, text: 'Se vuoi solo toglierlo dal sito, basta spegnerlo.', ok: 'Elimina', danger: true })) return false;
  await api(`/admin/speciali/${item.id}`, { method: 'DELETE' });
  const event = item.eventoId ? await findEvent(item.eventoId) : null;
  refresh();
  toast('Speciale eliminato.');
  if (event) {
    sheet.close();
    if (await ask({ title: 'Eliminare anche l\'evento collegato?', text: `“${event.titolo}” resta prenotabile sul sito finché non lo elimini.`, ok: 'Continua', cancel: 'Tieni l\'evento' })) {
      await deleteEvent(event);
    }
  }
  return true;
}
actions.newSpecial = () => specialSheet();
actions.editSpecial = async button => specialSheet(await findSpecial(button.dataset.id));

/* ---------- Calendario dell'Avvento ---------- */

const loadAdvent = options => load('/admin/advent', options);
const saveAdvent = async json => {
  await api('/admin/advent/settings', { method: 'PUT', json });
  refresh();
};

views.avvento = async options => {
  const data = await loadAdvent(options);
  const now = today();
  const season = now >= `${data.anno}-12-01` && now <= `${data.anno}-12-23`;
  const ready = data.giorni.filter(day => day.attivo && day.sconto).length;
  return `
    ${pageHead('Calendario dell\'Avvento', '', `Una sorpresa al giorno dall'1 al 23 dicembre ${data.anno}. ${ready} caselle pronte su 23.`)}
    <div class="gates is-single"><div class="gate ${data.abilitato ? '' : 'is-closed'}"><div><strong>Calendario sul sito</strong>
      <span>${data.abilitato ? (season ? 'Acceso: si vede la casella di oggi' : 'Acceso, ma si vede solo dall\'1 al 23 dicembre') : 'Spento'}</span></div>
      ${toggle('toggleAdvent', data.abilitato, 'Calendario sul sito')}</div></div>
    ${data.testAttivo || data.forzaGiorno ? `<p class="warn-line panel">${icon('alert')}<span><strong>C'è una prova accesa.</strong> Il sito usa ${data.testAttivo ? 'la promo di prova' : `la casella del ${data.forzaGiorno}`} al posto della casella del giorno.
      <button type="button" class="link" data-act="stopAdventTest">Spegni la prova</button></span></p>` : ''}
    <section class="panel"><div class="advent">${data.giorni.map(day => `
      <button type="button" class="${day.attivo && day.sconto ? 'is-ready' : ''} ${season && day.giorno === Number(now.slice(8)) ? 'is-today' : ''}" data-act="editAdvent" data-day="${day.giorno}">
        <b>${day.giorno}</b><span>${esc(day.sconto || 'Vuota')}</span>${day.sconto && !day.attivo ? '<small>Spenta</small>' : ''}</button>`).join('')}</div></section>
    <button type="button" class="btn" data-act="adventTest">Fai una prova sul sito</button>`;
};

actions.toggleAdvent = async button => {
  const on = button.getAttribute('aria-checked') !== 'true';
  await saveAdvent({ abilitato: on });
  toast(on ? 'Calendario acceso.' : 'Calendario spento.');
};
actions.stopAdventTest = async () => { await saveAdvent({ testAttivo: false, forzaGiorno: 0 }); toast('Prova spenta.'); };

actions.editAdvent = async button => {
  const data = await loadAdvent();
  const day = data.giorni.find(entry => String(entry.giorno) === button.dataset.day);
  sheet.open({
    title: `${day.giorno} dicembre`,
    body: `
      ${field('Sorpresa', input('sconto', day.sconto, 'maxlength="180" placeholder="Es. Alette a 2 €, bibita gratis"'), { hint: 'Vuota: quel giorno sul sito non esce nulla.' })}
      ${field('Titolo', input('titolo', day.titolo, 'maxlength="120"'))}
      ${field('Dettagli per il cliente (facoltativo)', area('descrizione', day.descrizione, 'maxlength="1000"'))}
      ${check('attivo', 'Casella accesa', day.attivo || !day.sconto)}`,
    async onSubmit(form) {
      const sconto = form.sconto.value.trim();
      await api(`/admin/advent/${data.anno}/${day.giorno}`, {
        method: 'PUT',
        json: { sconto, titolo: form.titolo.value.trim(), descrizione: form.descrizione.value.trim(), attivo: Boolean(sconto) && form.attivo.checked },
      });
      refresh();
      toast(`${day.giorno} dicembre salvato.`);
    },
  });
};

actions.adventTest = async () => {
  const data = await loadAdvent();
  sheet.open({
    title: 'Prova sul sito',
    submit: 'Salva prova',
    body: `<p class="lead">Serve per vedere come viene, anche fuori stagione. Mentre è accesa può vederla chiunque apra il sito: spegnila appena hai finito.</p>
      ${field('Cosa provare', select('mode', [['', 'Niente, prova spenta'], ['test', 'Una sorpresa scritta qui sotto'], ['day', 'Una casella del calendario']], data.testAttivo ? 'test' : data.forzaGiorno ? 'day' : ''))}
      <div class="sub" id="testFields">${field('Sorpresa', input('testPremio', data.testPremio, 'maxlength="180"'))}${field('Titolo', input('testTitolo', data.testTitolo, 'maxlength="120"'))}${field('Dettagli', area('testDescrizione', data.testDescrizione, 'maxlength="1000"'))}</div>
      <div class="sub" id="dayField">${field('Casella', select('forzaGiorno', data.giorni.map(day => [day.giorno, `${day.giorno} dicembre: ${day.sconto || 'vuota'}`]), data.forzaGiorno || 1))}</div>`,
    onReady(form) {
      const sync = () => {
        $('#testFields').hidden = form.mode.value !== 'test';
        $('#dayField').hidden = form.mode.value !== 'day';
        form.testPremio.required = form.mode.value === 'test';
      };
      form.mode.addEventListener('change', sync);
      sync();
    },
    async onSubmit(form) {
      const mode = form.mode.value;
      await saveAdvent({
        testAttivo: mode === 'test',
        forzaGiorno: mode === 'day' ? Number(form.forzaGiorno.value) : 0,
        ...(mode === 'test' ? { testPremio: form.testPremio.value.trim(), testTitolo: form.testTitolo.value.trim(), testDescrizione: form.testDescrizione.value.trim() } : {}),
      });
      toast(mode ? 'Prova accesa.' : 'Prova spenta.');
    },
  });
};
