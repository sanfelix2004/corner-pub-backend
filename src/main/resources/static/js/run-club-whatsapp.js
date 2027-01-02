/* Messaggi WhatsApp agli iscritti Run Club: testo personalizzato, invio dallo staff una chat alla volta.
   Usa api, esc e events di run-club-admin.js. */
(() => {
  const ALL = "all";
  const el = (id) => document.getElementById(id);
  const eventSelect = el("waEvent");
  const filterSelect = el("waFilter");
  const textArea = el("waText");

  const FIELDS = ["nome", "cognome", "uscita", "giorno", "ora", "luogo", "quota", "maglietta", "pass"];
  const PERSON_FIELDS = ["nome", "cognome"];

  const RUN_TEXT = `Ciao {nome}, siamo il Corner Run Club!

Ti aspettiamo {giorno} alle {ora} per {uscita}.
Ritrovo: {luogo}

{maglietta}
{quota}

Mostra il pass all'arrivo: {pass}

A presto!`;
  const ALL_TEXT = `Ciao {nome}, siamo il Corner Run Club!

`;

  let people = [];
  let loadId = 0;

  const isAll = () => eventSelect.value === ALL;

  function read(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  function write(key, value) {
    try { localStorage.setItem(key, value); } catch (e) { /* memoria del browser non disponibile */ }
  }
  const textKey = () => "crc-wa-text-" + eventSelect.value;
  const doneKey = () => "crc-wa-done-" + eventSelect.value;

  function doneSet() {
    try { return new Set(JSON.parse(read(doneKey()) || "[]")); } catch (e) { return new Set(); }
  }
  let done = new Set();

  /* I numeri sono salvati come sole cifre, quasi sempre senza prefisso.
     Un cellulare italiano come 392 1234567 inizia per 39 ma il prefisso gli manca. */
  function waNumber(phone) {
    let digits = String(phone || "").replace(/\D/g, "").replace(/^00/, "");
    if (/^3\d{8,9}$/.test(digits)) digits = "39" + digits;
    return digits.length >= 11 && digits.length <= 15 ? digits : "";
  }

  function properName(value) {
    const name = String(value || "").trim().replace(/\s+/g, " ");
    return name === name.toUpperCase() || name === name.toLowerCase()
      ? name.toLowerCase().replace(/(^|[\s'’-])\p{L}/gu, (part) => part.toUpperCase())
      : name;
  }

  function quotaText(row) {
    if (row.paymentStatus === "PAID") return "La tua quota risulta già pagata.";
    if (row.paymentStatus === "FREE" || !(row.quotaDovuta > 0)) return "L'uscita è gratuita.";
    return `La quota di ${row.quotaDovuta} € si paga al ritrovo.`;
  }

  function values(row) {
    const person = { nome: properName(row.name), cognome: properName(row.surname) };
    if (isAll()) return person;
    const run = events.find((item) => String(item.id) === eventSelect.value) || {};
    const when = new Date(run.data);
    return {
      ...person,
      uscita: run.titolo || "",
      giorno: when.toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" }),
      ora: when.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" }),
      luogo: run.luogo || "",
      quota: quotaText(row),
      maglietta: !hasNoShirt(run) ? "" : row.senzaMaglietta
        ? "Il tuo posto è senza maglietta."
        : "Il tuo posto include la maglietta.",
      pass: row.ticketCode
        ? `${location.origin}/api/run-club/tickets/${encodeURIComponent(row.ticketCode)}/pdf`
        : ""
    };
  }

  function message(row) {
    const data = values(row);
    return textArea.value
      .replace(/\{(\w+)\}/g, (raw, key) => (key in data ? data[key] : raw))
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  function textProblem() {
    if (!textArea.value.trim() || textArea.value.trim() === ALL_TEXT.trim()) return "Scrivi il messaggio.";
    const allowed = isAll() ? PERSON_FIELDS : FIELDS;
    const wrong = [...textArea.value.matchAll(/\{([^{}]*)\}/g)].map((found) => found[1]).find((key) => !allowed.includes(key));
    if (wrong === undefined) return "";
    return FIELDS.includes(wrong)
      ? `{${wrong}} vale solo per una singola uscita: scegli l'uscita o toglilo.`
      : `{${wrong}} non esiste: usa i pulsanti sotto il messaggio.`;
  }

  function visible() {
    const filter = filterSelect.value;
    return people.filter((row) => {
      if (filter === "unpaid") return row.paymentStatus !== "PAID" && row.paymentStatus !== "FREE";
      if (filter === "paid") return row.paymentStatus === "PAID";
      if (filter === "shirt") return !row.senzaMaglietta;
      if (filter === "noshirt") return row.senzaMaglietta;
      return true;
    });
  }

  const chatLink = (row) => `https://wa.me/${row.wa}?text=${encodeURIComponent(message(row))}`;

  function render() {
    const rows = visible();
    const problem = textProblem();
    const reachable = rows.filter((row) => row.wa);
    const waiting = reachable.filter((row) => !done.has(row.wa));
    const next = waiting[0];
    const sample = next || reachable[0];
    const missing = rows.length - reachable.length;

    el("waTally").textContent = `${reachable.length} ${reachable.length === 1 ? "persona" : "persone"} · ${reachable.length - waiting.length} aperte · ${waiting.length} da fare`
      + (missing ? ` · ${missing} con numero non valido` : "");
    el("waPreview").textContent = problem || (sample ? message(sample) : "Nessun iscritto da mostrare.");

    const button = el("waNext");
    if (next && !problem) {
      button.href = chatLink(next);
      button.dataset.wa = next.wa;
      button.textContent = `Apri il prossimo: ${properName(next.name)} ${properName(next.surname)}`;
    } else {
      button.removeAttribute("href");
      button.textContent = reachable.length && !waiting.length ? "Finito" : "Apri il prossimo";
    }

    el("waList").innerHTML = rows.map((row) => `<div class="wa-row${done.has(row.wa) ? " done" : ""}">
      <div><strong>${esc(properName(row.name))} ${esc(properName(row.surname))}</strong><br><span>${row.wa ? "+" + esc(row.wa) : esc(row.phone || "") + " · numero non valido"}</span></div>
      ${!row.wa ? "" : done.has(row.wa)
        ? `<button class="btn small secondary" type="button" data-undo="${esc(row.wa)}">Rimetti da fare</button>`
        : problem ? "" : `<a class="btn small secondary" target="_blank" rel="noopener" data-wa="${esc(row.wa)}" href="${esc(chatLink(row))}">Apri chat</a>`}
    </div>`).join("");
  }

  function setDone(wa, value) {
    done = doneSet();
    if (value) done.add(wa); else done.delete(wa);
    write(doneKey(), JSON.stringify([...done]));
    render();
  }

  /* Una persona riceve un solo messaggio anche se compare in più uscite. */
  function unique(rows) {
    const seen = new Set();
    return rows.map((row) => ({ ...row, wa: waNumber(row.phone) })).filter((row) => {
      if (!row.wa) return true;
      if (seen.has(row.wa)) return false;
      seen.add(row.wa);
      return true;
    });
  }

  async function load() {
    const current = ++loadId;
    const status = el("waStatus");
    people = [];
    done = doneSet();
    filterSelect.disabled = isAll();
    if (isAll()) filterSelect.value = "all";
    textArea.value = read(textKey()) ?? (isAll() ? ALL_TEXT : RUN_TEXT);
    el("waFields").innerHTML = (isAll() ? PERSON_FIELDS : FIELDS)
      .map((field) => `<button class="btn small secondary" type="button" data-field="${field}">${field}</button>`).join("");
    render();
    if (!eventSelect.value) return;
    status.textContent = "Carico gli iscritti…";
    status.className = "status";
    try {
      const ids = isAll() ? events.map((event) => event.id) : [eventSelect.value];
      const lists = await Promise.all(ids.map((id) => api("/admin/run-club/events/" + id + "/attendees")));
      if (current !== loadId) return;
      people = unique(lists.flat()).sort((a, b) => (a.name + a.surname).localeCompare(b.name + b.surname, "it"));
      status.textContent = "";
      render();
    } catch (err) {
      if (current !== loadId) return;
      status.textContent = err.message;
      status.className = "status error";
    }
  }

  function openPanel() {
    const before = eventSelect.value;
    const now = Date.now();
    const upcoming = events.filter((event) => !event.annullata && new Date(event.data).getTime() > now)
      .sort((a, b) => a.data.localeCompare(b.data))[0];
    eventSelect.innerHTML = events.map((event) =>
      `<option value="${event.id}">${esc(event.titolo)} · ${esc(fmt(event.data))}${event.annullata ? " (annullata)" : ""}</option>`
    ).join("") + `<option value="${ALL}">Tutti gli iscritti, di tutte le uscite</option>`;
    const wanted = before || (upcoming ? String(upcoming.id) : "");
    if (wanted && [...eventSelect.options].some((option) => option.value === wanted)) eventSelect.value = wanted;
    load();
  }

  document.querySelector('.tab[data-tab="whatsapp"]').addEventListener("click", openPanel);
  eventSelect.addEventListener("change", load);
  filterSelect.addEventListener("change", render);
  textArea.addEventListener("input", () => {
    write(textKey(), textArea.value);
    render();
  });

  el("waFields").addEventListener("click", (event) => {
    const button = event.target.closest("[data-field]");
    if (!button) return;
    textArea.setRangeText(`{${button.dataset.field}}`, textArea.selectionStart, textArea.selectionEnd, "end");
    textArea.focus();
    textArea.dispatchEvent(new Event("input"));
  });

  /* Il link deve aprirsi prima che la lista venga ridisegnata. */
  function opened(event) {
    const link = event.target.closest("a[data-wa][href]");
    if (link) setTimeout(() => setDone(link.dataset.wa, true), 0);
  }
  el("waNext").addEventListener("click", opened);
  el("waList").addEventListener("click", (event) => {
    const undo = event.target.closest("[data-undo]");
    if (undo) setDone(undo.dataset.undo, false);
    else opened(event);
  });

  el("waReset").addEventListener("click", () => {
    if (!window.confirm("Ricominciare da capo? Tutti tornano da fare.")) return;
    done = new Set();
    write(doneKey(), "[]");
    render();
  });
})();
