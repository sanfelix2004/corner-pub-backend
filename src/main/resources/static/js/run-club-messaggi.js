/* Messaggi personalizzati agli iscritti Run Club: email automatica, oppure WhatsApp una chat alla volta.
   Usa api, esc e events di run-club-admin.js. */
(() => {
  const ALL = "all";
  const el = (id) => document.getElementById(id);
  const eventSelect = el("waEvent");
  const channelSelect = el("waChannel");
  const filterSelect = el("waFilter");
  const subjectInput = el("waSubject");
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

  const RUN_SUBJECT = "{uscita}: ci vediamo {giorno}";
  const ALL_SUBJECT = "Corner Run Club";

  let people = [];
  let sending = false;
  let stopping = false;
  let loadId = 0;

  const isAll = () => eventSelect.value === ALL;
  const isEmail = () => channelSelect.value === "email";

  function read(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  function write(key, value) {
    try { localStorage.setItem(key, value); } catch (e) { /* memoria del browser non disponibile */ }
  }
  const textKey = () => "crc-msg-text-" + eventSelect.value;
  const subjectKey = () => "crc-msg-subject-" + eventSelect.value;
  const doneKey = () => `crc-msg-done-${channelSelect.value}-${eventSelect.value}`;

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

  function fill(template, row) {
    const data = values(row);
    return template
      .replace(/\{(\w+)\}/g, (raw, key) => (key in data ? data[key] : raw))
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }
  const message = (row) => fill(textArea.value, row);

  function textProblem() {
    if (!textArea.value.trim() || textArea.value.trim() === ALL_TEXT.trim()) return "Scrivi il messaggio.";
    if (isEmail() && !subjectInput.value.trim()) return "Scrivi l'oggetto dell'email.";
    const written = (isEmail() ? subjectInput.value + "\n" : "") + textArea.value;
    const allowed = isAll() ? PERSON_FIELDS : FIELDS;
    const wrong = [...written.matchAll(/\{([^{}]*)\}/g)].map((found) => found[1]).find((key) => !allowed.includes(key));
    if (wrong === undefined) return "";
    return FIELDS.includes(wrong)
      ? `{${wrong}} vale solo per una singola uscita: scegli l'uscita o toglilo.`
      : `{${wrong}} non esiste: usa i pulsanti sotto il messaggio.`;
  }

  const email = (row) => String(row.email || "").trim().toLowerCase();

  /* Nella singola uscita ogni iscrizione ha il suo pass, anche se due runner usano la stessa email.
     Scrivendo a tutte le uscite, invece, ogni persona riceve un solo messaggio. */
  function keyOf(row) {
    if (!isEmail()) return row.wa;
    return email(row) && (isAll() ? email(row) : "r" + row.id);
  }

  function visible() {
    const filter = filterSelect.value;
    const seen = new Set();
    return people.filter((row) => {
      if (filter === "unpaid" && (row.paymentStatus === "PAID" || row.paymentStatus === "FREE")) return false;
      if (filter === "paid" && row.paymentStatus !== "PAID") return false;
      if (filter === "shirt" && row.senzaMaglietta) return false;
      if (filter === "noshirt" && !row.senzaMaglietta) return false;
      const key = keyOf(row);
      if (key && seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
  const pending = () => visible().filter((row) => keyOf(row) && !done.has(keyOf(row)));

  const chatLink = (row) => `https://wa.me/${row.wa}?text=${encodeURIComponent(message(row))}`;

  function render() {
    const rows = visible();
    const problem = textProblem();
    const reachable = rows.filter(keyOf);
    const waiting = pending();
    const next = waiting[0];
    const sample = next || reachable[0];
    const missing = rows.length - reachable.length;
    const mail = isEmail();

    el("waSubjectWrap").classList.toggle("hidden", !mail);
    el("waSend").classList.toggle("hidden", !mail);
    el("waTest").classList.toggle("hidden", !mail);
    el("waNext").classList.toggle("hidden", mail);

    el("waTally").textContent = `${reachable.length} ${reachable.length === 1 ? "persona" : "persone"} · ${reachable.length - waiting.length} ${mail ? "inviate" : "aperte"} · ${waiting.length} da fare`
      + (missing ? ` · ${missing} ${mail ? "senza email" : "con numero non valido"}` : "");
    el("waPreview").textContent = problem || (!sample ? "Nessun iscritto da mostrare."
      : (mail ? "Oggetto: " + fill(subjectInput.value, sample) + "\n\n" : "") + message(sample));

    const finished = reachable.length && !waiting.length;
    const send = el("waSend");
    send.disabled = !sending && (Boolean(problem) || !next);
    send.textContent = sending ? "Ferma l'invio" : finished ? "Finito" : `Invia a ${waiting.length} ${waiting.length === 1 ? "persona" : "persone"}`;
    el("waTest").disabled = sending || Boolean(problem) || !sample;
    [channelSelect, eventSelect, textArea, subjectInput, el("waReset")].forEach((field) => { field.disabled = sending; });
    filterSelect.disabled = sending || isAll();

    const button = el("waNext");
    if (!mail && next && !problem) {
      button.href = chatLink(next);
      button.dataset.wa = next.wa;
      button.textContent = `Apri il prossimo: ${properName(next.name)} ${properName(next.surname)}`;
    } else {
      button.removeAttribute("href");
      button.textContent = finished ? "Finito" : "Apri il prossimo";
    }

    el("waList").innerHTML = rows.map((row) => {
      const key = keyOf(row);
      const sent = done.has(key);
      const contact = mail ? esc(row.email || "senza email")
        : row.wa ? "+" + esc(row.wa) : esc(row.phone || "") + " · numero non valido";
      const action = !key || sending ? (sent ? "Inviata" : "")
        : sent ? `<button class="btn small secondary" type="button" data-undo="${esc(key)}">Rimetti da fare</button>`
        : mail || problem ? ""
        : `<a class="btn small secondary" target="_blank" rel="noopener" data-wa="${esc(row.wa)}" href="${esc(chatLink(row))}">Apri chat</a>`;
      return `<div class="wa-row${sent ? " done" : ""}">
        <div><strong>${esc(properName(row.name))} ${esc(properName(row.surname))}</strong><br><span>${contact}</span></div>${action}</div>`;
    }).join("");
  }

  function say(text, kind = "") {
    el("waStatus").textContent = text;
    el("waStatus").className = "status " + kind;
  }

  const sendOne = (row, prova) => api(`/admin/run-club/registrations/${row.id}/email`, {
    method: "POST",
    body: JSON.stringify({ oggetto: fill(subjectInput.value, row), testo: message(row), prova })
  });

  /* Una email alla volta: se la pagina si chiude a metà, si riprende da chi manca. */
  async function sendAll() {
    const queue = pending();
    if (!window.confirm(`Inviare ora l'email a ${queue.length} ${queue.length === 1 ? "persona" : "persone"}? Una volta partita non si può ritirare.`)) return;
    let lock = null;
    try { lock = await navigator.wakeLock.request("screen"); } catch (e) { /* schermo non bloccabile */ }
    sending = true;
    stopping = false;
    let sent = 0;
    let failedInRow = 0;
    const failed = [];
    for (const row of queue) {
      if (stopping) break;
      say(`Invio ${sent + failed.length + 1} di ${queue.length}… tieni aperta questa pagina.`);
      try {
        await sendOne(row, false);
        sent += 1;
        failedInRow = 0;
        setDone(keyOf(row), true);
      } catch (err) {
        failed.push(properName(row.name) + " " + properName(row.surname));
        failedInRow += 1;
        if (failedInRow === 3) break;
      }
    }
    sending = false;
    if (lock) lock.release().catch(() => {});
    render();
    say(`Email inviate: ${sent}.` + (failedInRow === 3 ? " Mi sono fermato dopo 3 errori di fila: il server di posta non accetta gli invii." : "")
      + (failed.length ? " Non inviate: " + failed.join(", ") + "." : ""), failed.length ? "error" : "ok");
  }

  function setDone(wa, value) {
    done = doneSet();
    if (value) done.add(wa); else done.delete(wa);
    write(doneKey(), JSON.stringify([...done]));
    render();
  }

  async function load() {
    const current = ++loadId;
    const status = el("waStatus");
    people = [];
    done = doneSet();
    if (isAll()) filterSelect.value = "all";
    subjectInput.value = read(subjectKey()) ?? (isAll() ? ALL_SUBJECT : RUN_SUBJECT);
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
      people = lists.flat().map((row) => ({ ...row, wa: waNumber(row.phone) })).sort((a, b) => (a.name + a.surname).localeCompare(b.name + b.surname, "it"));
      status.textContent = "";
      render();
    } catch (err) {
      if (current !== loadId) return;
      status.textContent = err.message;
      status.className = "status error";
    }
  }

  function openPanel() {
    if (sending) return;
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

  document.querySelector('.tab[data-tab="messaggi"]').addEventListener("click", openPanel);
  eventSelect.addEventListener("change", load);
  filterSelect.addEventListener("change", render);
  window.addEventListener("beforeunload", (event) => {
    if (sending) event.preventDefault();
  });
  channelSelect.addEventListener("change", () => {
    done = doneSet();
    say("");
    render();
  });
  subjectInput.addEventListener("input", () => {
    write(subjectKey(), subjectInput.value);
    render();
  });
  el("waSend").addEventListener("click", () => {
    if (sending) {
      stopping = true;
      say("Mi fermo dopo questa email…");
    } else {
      sendAll();
    }
  });
  el("waTest").addEventListener("click", async () => {
    const row = pending()[0] || visible().filter(keyOf)[0];
    say("Invio la prova…");
    try {
      await sendOne(row, true);
      say("Prova inviata alla casella dello staff. Controlla anche lo spam.", "ok");
    } catch (err) {
      say(err.message, "error");
    }
  });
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
