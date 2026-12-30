/* Gestionale Corner Pub — Oggi, Prenotazioni, Iscritti agli eventi, Clienti. */
'use strict';

const RESERVATIONS = '/admin/reservations';
const REGISTRATIONS = '/admin/events/registrations';
const TABLES = Array.from({ length: 12 }, (_, index) => String(index + 1));
const booking = { day: '', query: '', eventId: '' };

const loadBookings = async options => (await loadList(RESERVATIONS, options))
  .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
// Gli iscritti del Run Club hanno il loro gestionale.
const loadGuests = async options => (await loadList(REGISTRATIONS, options)).filter(entry => entry.event && !entry.event.runClub);
const guestDay = guest => isoDay(guest.occurrenceDate || guest.event?.data);

/* ---------- Apertura prenotazioni dal sito ---------- */

let gates = null;
const GATE_KEYS = { table: 'tableBookingsBlocked', event: 'eventBookingsBlocked' };
const GATE_NAMES = { table: 'Prenotazioni tavoli', event: 'Iscrizioni agli eventi' };

async function loadGates(options) {
  gates = await load('/admin/booking-settings', options);
  renderClosedBar();
  return gates;
}

function renderClosedBar() {
  const bar = $('#closedBar');
  const closed = Object.keys(GATE_KEYS).filter(kind => gates?.[GATE_KEYS[kind]]);
  bar.hidden = !closed.length;
  bar.innerHTML = closed.map(kind => `<p><strong>${GATE_NAMES[kind]} chiuse sul sito.</strong>
    <button type="button" data-act="setGate" data-kind="${kind}" data-closed="false">Riapri</button></p>`).join('');
}

const gateRow = kind => {
  const closed = Boolean(gates?.[GATE_KEYS[kind]]);
  return `<div class="gate ${closed ? 'is-closed' : ''}">
    <div><strong>${GATE_NAMES[kind]}</strong><span>${closed ? 'Chiuse sul sito' : 'Aperte sul sito'}</span></div>
    ${toggle('toggleGate', !closed, `${GATE_NAMES[kind]} dal sito`, `data-kind="${kind}"`)}</div>`;
};

async function setGate(kind, closed) {
  await api('/admin/booking-settings', { method: 'PUT', json: { [GATE_KEYS[kind]]: closed } });
  await loadGates({ fresh: true });
  refresh();
  toast(`${GATE_NAMES[kind]}: ${closed ? 'chiuse' : 'aperte'} sul sito.`, { undo: () => setGate(kind, !closed).catch(failed) });
}
actions.toggleGate = button => setGate(button.dataset.kind, button.getAttribute('aria-checked') === 'true');
actions.setGate = button => setGate(button.dataset.kind, button.dataset.closed === 'true');

/* ---------- Righe ---------- */

const allergyLine = entry => (entry.allergensNote
  ? `<p class="warn-line">${icon('alert')}<span><strong>Allergie:</strong> ${esc(entry.allergensNote)}</span></p>` : '');
const noteLine = entry => (entry.note ? `<p class="note-line">${esc(entry.note)}</p>` : '');

const bookingRow = (entry, showDay = false) => `
  <li class="row">
    <button type="button" class="row-main" data-act="editBooking" data-id="${entry.id}">
      <strong>${esc(fullName(entry))}</strong>
      <span>${showDay ? `${shortDay(entry.date)}, ${hhmm(entry.time)} · ` : ''}${plural(entry.people, 'persona', 'persone')}</span>
      ${noteLine(entry)}${allergyLine(entry)}
    </button>
    <div class="row-side">
      ${contactLinks(entry)}
      <button type="button" class="table-btn ${entry.tableNumber ? 'is-set' : ''}" data-act="pickTable" data-id="${entry.id}">
        ${entry.tableNumber ? `Tavolo ${esc(entry.tableNumber)}` : 'Assegna tavolo'}</button>
    </div>
  </li>`;

const bySlot = list => [...groupBy(list, entry => hhmm(entry.time))].map(([time, group]) => `
  <section class="slot">
    <h3>${time}<span>${plural(group.length, 'tavolo', 'tavoli')} · ${plural(sum(group, b => b.people), 'persona', 'persone')}</span></h3>
    <ul class="rows">${group.map(entry => bookingRow(entry)).join('')}</ul>
  </section>`).join('');

/* ---------- Oggi ---------- */

views.oggi = async options => {
  const [bookings, events, guests] = await Promise.all([
    loadBookings(options), loadList('/admin/events', options), loadGuests(options), loadGates(options),
  ]);
  const now = today();
  const tonight = bookings.filter(entry => isoDay(entry.date) === now);
  const tonightGuests = guests.filter(guest => guestDay(guest) === now);
  const missing = tonight.filter(entry => !entry.tableNumber).length;
  const next = [...groupBy(bookings.filter(entry => isoDay(entry.date) > now), entry => isoDay(entry.date))].slice(0, 6);
  const upcoming = upcomingEvents(events).slice(0, 5);

  return `
    ${pageHead('Oggi', addButton('newBooking', 'Nuova prenotazione'), longDay(now).replace('Oggi, ', ''))}
    <div class="gates">${gateRow('table')}${gateRow('event')}</div>
    <div class="cols">
      <section class="panel">
        <header class="panel-head"><h2>Stasera in sala</h2>
          ${tonight.length ? `<p>${plural(tonight.length, 'tavolo', 'tavoli')}, ${plural(sum(tonight, b => b.people), 'persona', 'persone')}${missing ? ` · ${missing} senza tavolo assegnato` : ''}</p>` : ''}</header>
        ${tonight.length ? bySlot(tonight) : empty('Nessun tavolo prenotato per oggi', 'Le prenotazioni fatte dal sito compaiono qui da sole.')}
        ${tonightGuests.length ? `<a class="more-link" href="#prenotazioni/eventi">Stasera anche ${plural(sum(tonightGuests, g => g.partecipanti || 1), 'persona iscritta', 'persone iscritte')} a un evento ${icon('right')}</a>` : ''}
      </section>
      <div>
        <section class="panel">
          <header class="panel-head"><h2>Prossimi giorni</h2></header>
          ${next.length ? `<ul class="links">${next.map(([day, group]) => `<li><button type="button" data-act="goDay" data-day="${day}">
            <strong>${longDay(day)}</strong><span>${plural(group.length, 'tavolo', 'tavoli')}, ${plural(sum(group, b => b.people), 'persona', 'persone')}</span>${icon('right')}</button></li>`).join('')}</ul>`
    : empty('Ancora nessuna prenotazione')}
        </section>
        <section class="panel">
          <header class="panel-head"><h2>Prossimi eventi</h2></header>
          ${upcoming.length ? `<ul class="links">${upcoming.map(event => `<li><button type="button" data-act="eventGuests" data-id="${event.id}">
            <strong>${esc(event.titolo)}</strong><span>${eventWhen(event)} · ${eventSeats(event)}</span>${icon('right')}</button></li>`).join('')}</ul>`
    : empty('Nessun evento in programma')}
        </section>
      </div>
    </div>`;
};

actions.goDay = button => {
  booking.day = button.dataset.day;
  booking.query = '';
  go('prenotazioni');
};

/* ---------- Prenotazioni tavoli ---------- */

const bookingTabs = current => tabs([['prenotazioni', 'Tavoli'], ['prenotazioni/eventi', 'Eventi']], current);

views.prenotazioni = async options => {
  const [bookings] = await Promise.all([loadBookings(options), loadGates(options)]);
  const now = today();
  if (!booking.day || booking.day < now) booking.day = now;
  const counts = groupBy(bookings, entry => isoDay(entry.date));
  const chips = [...new Set([now, addDays(now, 1), ...counts.keys(), booking.day])].sort();
  const label = day => (day === now ? 'Oggi' : day === addDays(now, 1) ? 'Domani' : shortDay(day));
  const list = counts.get(booking.day) || [];

  return `
    ${pageHead('Prenotazioni', addButton('newBooking', 'Nuova prenotazione'))}
    ${bookingTabs('prenotazioni')}
    <div class="gates is-single">${gateRow('table')}</div>
    <div class="tools">${searchBox('bookingSearch', booking.query, 'Cerca per nome o telefono')}
      <label class="date-jump"><span>Vai al giorno</span><input type="date" id="bookingDay" min="${now}" value="${booking.day}"></label></div>
    <div id="bookingDays" class="chips" ${booking.query ? 'hidden' : ''}>${chips.map(day => `
      <button type="button" class="chip" data-act="goDay" data-day="${day}" aria-pressed="${day === booking.day}">${label(day)}
        ${counts.has(day) ? `<b>${counts.get(day).length}</b>` : ''}</button>`).join('')}</div>
    <section class="panel" id="bookingList">${booking.query ? foundBookings(bookings) : `
      <header class="panel-head"><h2>${longDay(booking.day)}</h2>
        ${list.length ? `<p>${plural(list.length, 'tavolo', 'tavoli')}, ${plural(sum(list, b => b.people), 'persona', 'persone')}</p>` : ''}</header>
      ${list.length ? bySlot(list) : empty('Nessuna prenotazione per questo giorno', '', `<button type="button" class="btn" data-act="newBooking">Aggiungi la prima</button>`)}`}
    </section>`;
};

const foundBookings = list => {
  const found = list.filter(entry => matches(booking.query, fullName(entry), entry.phone, entry.note));
  return `<header class="panel-head"><h2>${found.length ? plural(found.length, 'risultato', 'risultati') : 'Nessun risultato'}</h2></header>
    ${found.length ? `<ul class="rows">${found.map(entry => bookingRow(entry, true)).join('')}</ul>` : empty('Nessuna prenotazione trovata', 'La ricerca guarda le prenotazioni da oggi in poi.')}`;
};

/* Modulo unico per aggiungere e modificare */
async function bookingSheet(entry = {}, person = null) {
  const isNew = !entry.id;
  const users = await loadList('/admin/users').catch(() => []);
  const day = isoDay(entry.date) || (location.hash.startsWith('#prenotazioni') && booking.day) || today();
  const time = hhmm(entry.time) || (day === today() ? SLOTS.find(slot => slot > romeTime()) : '') || '20:30';
  const who = person || entry;
  const slots = SLOTS.includes(time) ? SLOTS : [...SLOTS, time].sort();
  sheet.open({
    title: isNew ? 'Nuova prenotazione' : 'Modifica prenotazione',
    submit: isNew ? 'Salva prenotazione' : 'Salva modifiche',
    body: `
      <div class="two">
        ${field('Giorno', input('date', day, `type="date" required ${isNew ? `min="${today()}"` : ''}`))}
        <div class="field"><span>Persone</span>${stepper('people', entry.people || 2, 1, 12)}</div>
      </div>
      <fieldset class="field"><legend>Orario</legend><div class="pills">${slots.map(slot => `
        <label class="pill"><input type="radio" name="time" value="${slot}" ${slot === time ? 'checked' : ''}><span>${slot}</span></label>`).join('')}</div></fieldset>
      ${field('Telefono', input('phone', who.phone, 'type="tel" inputmode="tel" autocomplete="off" required'), { hint: 'Se il cliente è già venuto, nome e cognome si compilano da soli.' })}
      <div class="two">
        ${field('Nome', input('name', who.name, 'autocomplete="off" required'))}
        ${field('Cognome', input('surname', who.surname, 'autocomplete="off" required'))}
      </div>
      ${field('Note (facoltativo)', input('note', entry.note, 'maxlength="250" placeholder="Es. seggiolone, compleanno, tavolo fuori"'))}
      ${allergyLine(entry)}`,
    danger: isNew ? null : { label: 'Elimina', run: () => deleteBooking(entry) },
    onReady: form => fillFromPhone(form, users),
    async onSubmit(form) {
      const data = Object.fromEntries(new FormData(form));
      const json = { ...data, phone: cleanPhone(data.phone), people: Number(data.people), note: data.note.trim() || null };
      const saved = await api(isNew ? RESERVATIONS : `${RESERVATIONS}/${entry.id}`, { method: isNew ? 'POST' : 'PUT', json });
      if (location.hash.startsWith('#prenotazioni')) booking.day = isoDay(saved.date);
      refresh();
      const lost = entry.tableNumber && !saved.tableNumber;
      toast(lost ? `Salvata. Il tavolo ${entry.tableNumber} è occupato in quell'orario: scegline un altro.`
        : `${isNew ? 'Prenotazione salvata' : 'Modifiche salvate'}: ${fullName(saved)}, ${shortDay(saved.date)} alle ${hhmm(saved.time)}.`);
    },
  });
}

function fillFromPhone(form, users) {
  const known = new Map(users.map(user => [cleanPhone(user.phone), user]));
  form.phone.addEventListener('input', () => {
    const digits = cleanPhone(form.phone.value);
    form.phone.setCustomValidity(digits.length < 6 ? 'Il telefono sembra incompleto.' : '');
    const user = known.get(digits);
    if (!user) return;
    if (!form.name.value.trim()) form.name.value = user.name || '';
    if (!form.surname.value.trim()) form.surname.value = user.surname || '';
  });
}

async function deleteBooking(entry) {
  const yes = await ask({
    title: 'Eliminare la prenotazione?',
    text: `${fullName(entry)}, ${shortDay(entry.date)} alle ${hhmm(entry.time)}, ${plural(entry.people, 'persona', 'persone')}. Il cliente non viene avvisato.`,
    ok: 'Elimina', danger: true,
  });
  if (!yes) return false;
  await api(`${RESERVATIONS}/${entry.id}`, { method: 'DELETE' });
  refresh();
  toast('Prenotazione eliminata.');
  return true;
}

const findBooking = async id => (await loadBookings()).find(entry => String(entry.id) === String(id));
actions.newBooking = () => bookingSheet();
actions.editBooking = async button => bookingSheet(await findBooking(button.dataset.id));

/* ---------- Scelta del tavolo ---------- */

function tableSheet({ title, current, taken, save }) {
  sheet.open({
    title,
    body: `<div class="table-grid" data-no-dirty>${TABLES.map(table => `
      <button type="button" data-table="${table}" ${taken.has(table) ? 'disabled' : ''} aria-pressed="${table === String(current ?? '')}">
        <b>${table}</b><small>${taken.has(table) ? esc(taken.get(table)) : table === String(current ?? '') ? 'Scelto' : 'Libero'}</small></button>`).join('')}</div>`,
    danger: current ? { label: 'Togli il tavolo', run: () => save('').then(() => true) } : null,
    onReady: form => $$('[data-table]', form).forEach(button => button.addEventListener('click', async () => {
      try {
        await save(button.dataset.table);
        sheet.close();
      } catch (err) {
        sheet.error(err.message);
      }
    })),
  });
}

actions.pickTable = async button => {
  const entry = await findBooking(button.dataset.id);
  const others = (await loadBookings()).filter(other => other.id !== entry.id && other.tableNumber
    && isoDay(other.date) === isoDay(entry.date) && hhmm(other.time) === hhmm(entry.time));
  tableSheet({
    title: `Tavolo per ${fullName(entry)}, ore ${hhmm(entry.time)}`,
    current: entry.tableNumber,
    taken: new Map(others.map(other => [String(other.tableNumber), fullName(other)])),
    async save(table) {
      await api(`${RESERVATIONS}/${entry.id}/table`, { method: 'PATCH', json: { tableNumber: table } });
      refresh();
      toast(table ? `Tavolo ${table} a ${fullName(entry)}.` : 'Tavolo tolto.');
    },
  });
};

/* ---------- Iscritti agli eventi ---------- */

const ATTENDING = { true: ['Viene', 'good'], false: ['Non viene', 'bad'] };
const attendingTag = guest => {
  const [text, tone] = ATTENDING[String(guest.attending)] || ['Non ha ancora confermato', ''];
  return `<span class="tag ${tone}">${text}</span>`;
};

const guestRow = guest => `
  <li class="row">
    <div class="row-main">
      <strong>${esc(fullName(guest))}</strong>
      <span>${plural(guest.partecipanti || 1, 'persona', 'persone')}${guest.occurrenceTime ? ` · ore ${hhmm(guest.occurrenceTime)}` : ''} ${attendingTag(guest)}</span>
      ${noteLine(guest)}${allergyLine(guest)}
    </div>
    <div class="row-side">
      ${contactLinks(guest)}
      <button type="button" class="table-btn ${guest.tableNumber ? 'is-set' : ''}" data-act="pickGuestTable" data-id="${guest.id}">
        ${guest.tableNumber ? `Tavolo ${esc(guest.tableNumber)}` : 'Assegna tavolo'}</button>
      <button type="button" class="icon-btn" data-act="removeGuest" data-id="${guest.id}" aria-label="Togli ${esc(fullName(guest))}">${icon('close')}</button>
    </div>
  </li>`;

views['prenotazioni/eventi'] = async options => {
  const [guests, events] = await Promise.all([loadGuests(options), loadList('/admin/events', options), loadGates(options)]);
  const choices = upcomingEvents(events);
  const chosen = events.find(event => String(event.id) === booking.eventId);
  if (!chosen) booking.eventId = '';
  const shown = guests.filter(guest => !chosen || guest.event.id === chosen.id || guest.event.parentEventId === chosen.id);
  const groups = [...groupBy(shown, guest => `${guestDay(guest)}|${guest.event.id}`)].sort(([a], [b]) => a.localeCompare(b));

  return `
    ${pageHead('Prenotazioni', addButton('newGuest', 'Nuova iscrizione'))}
    ${bookingTabs('prenotazioni/eventi')}
    <div class="gates is-single">${gateRow('event')}</div>
    ${choices.length > 1 || chosen ? `<div class="tools">${field('Evento', select('eventFilter', [['', 'Tutti gli eventi'], ...choices.map(event => [event.id, `${event.titolo} (${eventWhen(event, true)})`])], booking.eventId, 'id="eventFilter"'))}</div>` : ''}
    ${groups.map(([key, group]) => {
    const { event } = group[0];
    const people = sum(group, guest => guest.partecipanti || 1);
    return `<section class="panel">
        <header class="panel-head"><h2>${esc(event.titolo)}</h2>
          <p>${longDay(key.slice(0, 10))} · ${event.postiTotali ? `${people} di ${event.postiTotali} posti` : plural(people, 'persona', 'persone')}</p>
          <button type="button" class="btn btn-small" data-act="askAttendance" data-id="${event.id}" data-day="${key.slice(0, 10)}">${icon('chat')}Chiedi conferma</button></header>
        <ul class="rows">${group.sort((a, b) => hhmm(a.occurrenceTime).localeCompare(hhmm(b.occurrenceTime))).map(guestRow).join('')}</ul></section>`;
  }).join('') || `<section class="panel">${empty('Nessun iscritto', 'Le iscrizioni dal sito compaiono qui. Il giorno dopo l\'evento la lista si svuota da sola.')}</section>`}`;
};

actions.eventGuests = button => {
  booking.eventId = button.dataset.id;
  go('prenotazioni/eventi');
};

actions.newGuest = async () => {
  const [events, users, guests] = await Promise.all([loadList('/admin/events'), loadList('/admin/users').catch(() => []), loadGuests()]);
  const open = upcomingEvents(events).filter(event => !event.figliCount && eventDays(event).length);
  if (!open.length) {
    toast('Non ci sono eventi in programma. Creane uno dalla sezione Eventi.', { bad: true });
    return;
  }
  const start = open.some(event => String(event.id) === booking.eventId) ? booking.eventId : open[0].id;
  sheet.open({
    title: 'Nuova iscrizione a un evento',
    submit: 'Salva iscrizione',
    body: `
      ${field('Evento', select('eventId', open.map(event => [event.id, `${event.titolo} (${eventWhen(event, true)})`]), start))}
      <div class="two">
        ${field('Data', select('occurrenceDate', [], ''), { hint: ' ' })}
        <div class="field"><span>Persone</span>${stepper('partecipanti', 1, 1)}</div>
      </div>
      <fieldset class="field"><legend>Orario di arrivo</legend><div class="pills" id="guestSlots"></div></fieldset>
      ${field('Telefono', input('phone', '', 'type="tel" inputmode="tel" autocomplete="off" required'), { hint: 'Se il cliente è già venuto, nome e cognome si compilano da soli.' })}
      <div class="two">${field('Nome', input('name', '', 'autocomplete="off" required'))}${field('Cognome', input('surname', '', 'autocomplete="off" required'))}</div>
      ${field('Note (facoltativo)', input('note', '', 'maxlength="250"'))}`,
    onReady(form) {
      fillFromPhone(form, users);
      const syncDay = () => {
        const event = open.find(entry => String(entry.id) === form.eventId.value);
        const day = form.occurrenceDate.value;
        const used = sum(guests.filter(guest => guest.event.id === event.id && guestDay(guest) === day), guest => guest.partecipanti || 1);
        $('small', form.occurrenceDate.closest('.field')).textContent = event.postiTotali
          ? `Posti liberi: ${Math.max(0, event.postiTotali - used)} su ${event.postiTotali}` : 'Posti illimitati';
        const free = SLOTS.filter(slot => day !== today() || slot > romeTime());
        const wanted = $('[name=occurrenceTime]:checked', form)?.value || hhmm(event.data);
        const time = free.includes(wanted) ? wanted : free[0];
        $('#guestSlots').innerHTML = free.map(slot => `<label class="pill"><input type="radio" name="occurrenceTime" value="${slot}" ${slot === time ? 'checked' : ''}><span>${slot}</span></label>`).join('')
          || '<p>Per oggi gli orari sono finiti.</p>';
      };
      const syncEvent = () => {
        const event = open.find(entry => String(entry.id) === form.eventId.value);
        form.occurrenceDate.innerHTML = eventDays(event).map(day => `<option value="${day}">${shortDay(day)}</option>`).join('');
        syncDay();
      };
      form.eventId.addEventListener('change', syncEvent);
      form.occurrenceDate.addEventListener('change', syncDay);
      syncEvent();
    },
    async onSubmit(form) {
      const { eventId, ...data } = Object.fromEntries(new FormData(form));
      await api(`/admin/events/${eventId}/register`, {
        method: 'POST',
        json: { ...data, phone: cleanPhone(data.phone), partecipanti: Number(data.partecipanti), note: data.note.trim() || null, privacyAccepted: true },
      });
      refresh();
      toast(`${data.name} ${data.surname}: iscrizione salvata.`);
    },
  });
};

const findGuest = async id => (await loadGuests()).find(guest => String(guest.id) === String(id));

actions.pickGuestTable = async button => {
  const guest = await findGuest(button.dataset.id);
  const others = (await loadGuests()).filter(other => other.id !== guest.id && other.tableNumber
    && guestDay(other) === guestDay(guest) && hhmm(other.occurrenceTime) === hhmm(guest.occurrenceTime));
  tableSheet({
    title: `Tavolo per ${fullName(guest)}`,
    current: guest.tableNumber,
    taken: new Map(others.map(other => [String(other.tableNumber), fullName(other)])),
    async save(table) {
      await api(`${REGISTRATIONS}/${guest.id}/table`, { method: 'PATCH', json: { tableNumber: table || null } });
      refresh();
      toast(table ? `Tavolo ${table} a ${fullName(guest)}.` : 'Tavolo tolto.');
    },
  });
};

actions.removeGuest = async button => {
  const guest = await findGuest(button.dataset.id);
  if (!await ask({
    title: `Togliere ${fullName(guest)} dalla lista?`,
    text: `${guest.event.titolo}, ${shortDay(guestDay(guest))}. Il cliente non viene avvisato.`,
    ok: 'Togli', danger: true,
  })) return;
  await api(`${REGISTRATIONS}/${guest.id}`, { method: 'DELETE' });
  refresh();
  toast('Iscrizione tolta.');
};

/* Prepara i messaggi: li invia lo staff, uno per uno, da WhatsApp. */
actions.askAttendance = async button => {
  const group = (await loadGuests()).filter(guest => String(guest.event.id) === button.dataset.id && guestDay(guest) === button.dataset.day);
  const data = await api(`/admin/events/${button.dataset.id}/attendance-reminders`, { method: 'POST' });
  const byGuest = new Map((data?.messages || []).map(message => [message.registrationId, message]));
  sheet.open({
    title: 'Chiedi conferma su WhatsApp',
    body: `<p class="lead">Ogni pulsante apre la chat con il messaggio già scritto: devi solo premere Invia. La risposta del cliente compare nella lista.</p>
      <ul class="rows">${group.filter(guest => byGuest.has(guest.id)).map(guest => `<li class="row">
        <div class="row-main"><strong>${esc(fullName(guest))}</strong><span>${attendingTag(guest)}</span></div>
        <div class="row-side"><a class="btn btn-small" href="${esc(byGuest.get(guest.id).waLink)}" target="_blank" rel="noopener">${icon('chat')}Apri chat</a></div></li>`).join('')}</ul>`,
  });
};

/* ---------- Clienti ---------- */

const clients = { query: '', limit: 60 };

views.clienti = async options => {
  const users = (await loadList('/admin/users', options)).sort((a, b) => fullName(a).localeCompare(fullName(b), 'it'));
  const found = users.filter(user => matches(clients.query, fullName(user), user.phone));
  return `
    ${pageHead('Clienti', '', plural(users.length, 'persona in anagrafica', 'persone in anagrafica'))}
    <div class="tools">${searchBox('clientSearch', clients.query, 'Cerca per nome o telefono')}</div>
    <section class="panel">${found.length ? `<ul class="rows">${found.slice(0, clients.limit).map(user => `
      <li class="row"><div class="row-main"><strong>${esc(fullName(user))}</strong><span>${esc(user.phone || 'Senza telefono')}</span></div>
        <div class="row-side">${contactLinks(user)}
          <button type="button" class="btn btn-small" data-act="bookClient" data-id="${user.id}">Prenota</button>
          <button type="button" class="icon-btn" data-act="deleteClient" data-id="${user.id}" aria-label="Elimina ${esc(fullName(user))}">${icon('close')}</button></div></li>`).join('')}</ul>
      ${found.length > clients.limit ? `<button type="button" class="more-link" data-act="moreClients">Mostra altri ${Math.min(60, found.length - clients.limit)}</button>` : ''}`
    : empty(clients.query ? 'Nessun cliente trovato' : 'Ancora nessun cliente', clients.query ? '' : 'Chi prenota viene aggiunto da solo.')}</section>`;
};

const findClient = async id => (await loadList('/admin/users')).find(user => String(user.id) === id);
actions.moreClients = () => { clients.limit += 60; refresh(); };
actions.bookClient = async button => bookingSheet({}, await findClient(button.dataset.id));
actions.deleteClient = async button => {
  const user = await findClient(button.dataset.id);
  if (!await ask({
    title: `Eliminare ${fullName(user)}?`, text: 'Il cliente viene tolto dall\'anagrafica. Non si può annullare.', ok: 'Elimina', danger: true,
  })) return;
  try {
    await api(`/admin/users/${user.id}`, { method: 'DELETE' });
  } catch (err) {
    throw new Error('Non si può eliminare: ha ancora prenotazioni o iscrizioni collegate.');
  }
  refresh();
  toast('Cliente eliminato.');
};
