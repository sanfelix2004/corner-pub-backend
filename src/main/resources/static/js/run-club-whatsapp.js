/* Comunicazioni WhatsApp agli iscritti di una corsa. Il server conserva lo storico e lo stato di ogni
   destinatario; il messaggio lo invia lo staff da WhatsApp, una chat alla volta.
   Usa api, sendForm, esc, fmt, events e hasNoShirt di run-club-admin.js. */
(() => {
  const BASE = "/admin/run-club/whatsapp";
  const el = (id) => document.getElementById(id);
  const eventSelect = el("waEvent");
  const textArea = el("waText");
  const posterInput = el("waPoster");

  const FIELDS = ["nome", "cognome", "corsa", "giorno", "ora", "luogo", "quota", "maglietta", "pass"];
  const DEFAULT_TEXT = `Ciao {{nome}}! Ti ricordiamo che {{giorno}} alle {{ora}} ci sarà {{corsa}}.
Ritrovo: {{luogo}}

{{quota}}
Il tuo pass: {{pass}}

Ti aspettiamo!

Se non vuoi ricevere questi messaggi rispondi STOP.`;
  const STATUS = { DA_INVIARE: "Da inviare", APERTO: "Chat aperta", INVIATO: "Inviato", NON_INVIATO: "Non inviato" };
  const STATE = { IN_CORSO: "In corso", COMPLETATA: "Completata", INTERROTTA: "Interrotta" };

  /* Sul computer WhatsApp Web, su telefono e tablet l'app. */
  const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)
    || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));

  let people = [];
  let optOuts = new Set();
  let chosen = new Set();
  let history = [];
  let running = null;
  let runPeople = new Map();
  let loadId = 0;
  let busy = false;
  let saving = Promise.resolve();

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
  const fullName = (row) => `${properName(row.name)} ${properName(row.surname)}`.trim();

  function quotaText(row) {
    if (row.paymentStatus === "PAID") return "La tua quota risulta già pagata.";
    if (row.paymentStatus === "FREE" || !(row.quotaDovuta > 0)) return "La corsa è gratuita.";
    return `La quota di ${row.quotaDovuta} € si paga al ritrovo.`;
  }

  function fill(template, row, run, posterUrl) {
    const when = new Date(run.data);
    const data = {
      nome: properName(row.name),
      cognome: properName(row.surname),
      corsa: run.titolo || "",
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
    const text = template.replace(/\{\{\s*(\w+)\s*\}\}/g, (raw, key) => (key in data ? data[key] : raw))
      .replace(/\n{3,}/g, "\n\n").trim();
    return posterUrl ? `${text}\n\nLocandina: ${posterUrl}` : text;
  }

  function textProblem() {
    if (!textArea.value.trim()) return "Scrivi il messaggio.";
    const unknown = [...textArea.value.matchAll(/\{+\s*([^{}]*?)\s*\}+/g)]
      .find((found) => !FIELDS.includes(found[1]) || !/^\{\{[^{}]+\}\}$/.test(found[0]));
    return unknown ? `${unknown[0]} non è un dato valido: usa i pulsanti sotto il messaggio.` : "";
  }

  function say(text, kind = "") {
    el("waStatus").textContent = text;
    el("waStatus").className = "status " + kind;
  }

  /* ---------- Preparazione ---------- */

  const currentRun = () => events.find((event) => String(event.id) === eventSelect.value);
  const canReceive = (row) => Boolean(row.wa) && !optOuts.has(row.user && row.user.id);

  function renderCompose() {
    const problem = textProblem();
    const selected = people.filter((row) => chosen.has(row.id));
    const sample = selected[0] || people.find(canReceive);
    const unreachable = people.filter((row) => !canReceive(row)).length;
    el("waTally").textContent = `${people.length} iscritti · ${selected.length} destinatari`
      + (unreachable ? ` · ${unreachable} non contattabili` : "");
    el("waPreview").textContent = problem || (sample
      ? fill(textArea.value, sample, currentRun(), posterInput.files[0] ? "(link alla locandina)" : "")
      : "Nessun partecipante da mostrare.");
    el("waCreate").disabled = busy || Boolean(problem) || !selected.length;
    el("waCreate").textContent = `Invia comunicazione WhatsApp (${selected.length})`;
  }

  function renderPeople() {
    el("waPeople").innerHTML = people.length ? people.map((row) => {
      const userId = row.user && row.user.id;
      const out = optOuts.has(userId);
      const note = out ? "Non vuole messaggi" : row.wa ? "+" + row.wa : `${row.phone || ""} · numero non valido`;
      return `<div class="wa-row${canReceive(row) ? "" : " off"}">
        <label class="check"><input type="checkbox" data-person="${row.id}"${chosen.has(row.id) ? " checked" : ""}${canReceive(row) ? "" : " disabled"} />
          <span>${esc(fullName(row))}<small>${esc(note)}</small></span></label>
        <button class="btn small secondary" type="button" data-opt="${esc(userId)}">${out ? "Riammetti" : "Escludi sempre"}</button>
      </div>`;
    }).join("") : "<p>Nessun iscritto.</p>";
    renderCompose();
  }

  const loadPeople = async (eventId) => (await api(`/admin/run-club/events/${eventId}/attendees`))
    .map((row) => ({ ...row, wa: waNumber(row.phone) }))
    .sort((a, b) => fullName(a).localeCompare(fullName(b), "it"));

  async function selectRun() {
    const current = ++loadId;
    people = [];
    chosen = new Set();
    renderPeople();
    if (!eventSelect.value) return;
    el("waPeople").innerHTML = "<p>Carico…</p>";
    try {
      const [rows, excluded] = await Promise.all([loadPeople(eventSelect.value), api(BASE + "/opt-outs")]);
      if (current !== loadId) return;
      people = rows;
      optOuts = new Set(excluded);
      chosen = new Set(people.filter(canReceive).map((row) => row.id));
      renderPeople();
    } catch (err) {
      if (current === loadId) say(err.message, "error");
    }
  }

  async function create() {
    const open = history.find((item) => String(item.eventId) === eventSelect.value && item.stato === "IN_CORSO");
    if (open && !window.confirm("Per questa corsa c'è già una comunicazione in corso: puoi riprenderla dallo storico. Ne crei comunque una nuova?")) return;
    const data = new FormData();
    data.append("eventId", eventSelect.value);
    data.append("message", textArea.value);
    data.append("registrationIds", [...chosen].join(","));
    if (posterInput.files[0]) data.append("poster", posterInput.files[0]);
    busy = true;
    renderCompose();
    say("Preparo i messaggi…");
    try {
      const created = await sendForm(BASE + "/communications", "POST", data);
      posterInput.value = "";
      say("");
      runPeople = new Map(people.map((row) => [row.id, row]));
      showRun(created);
      loadHistory();
    } catch (err) {
      say(err.message, "error");
    } finally {
      busy = false;
      renderCompose();
    }
  }

  /* ---------- Invio guidato ---------- */

  const posterLink = () => (running.posterUrl ? new URL(running.posterUrl, location.origin).href : "");

  function chatLink(registrationId) {
    const row = runPeople.get(registrationId);
    const run = events.find((event) => event.id === running.eventId);
    const text = encodeURIComponent(fill(running.message, row, run, posterLink()));
    return mobile ? `https://wa.me/${row.wa}?text=${text}` : `https://web.whatsapp.com/send?phone=${row.wa}&text=${text}`;
  }

  /* Stesso nome di finestra: dove il browser lo permette WhatsApp Web resta in una sola scheda. */
  const openButton = (registrationId, label, confirmId, style = "") =>
    `<a class="btn ${style}" target="corner-whatsapp" href="${esc(chatLink(registrationId))}" data-open-chat="${registrationId}"${confirmId ? ` data-confirm="${confirmId}"` : ""}>${label}</a>`;

  const nameOf = (registrationId) => (runPeople.has(registrationId) ? fullName(runPeople.get(registrationId)) : "Iscrizione rimossa");

  function showRun(communication) {
    running = communication;
    el("waCompose").classList.add("hidden");
    el("waRun").classList.remove("hidden");
    renderRun();
    el("waStep").scrollIntoView({ block: "center" });
  }

  function renderRun() {
    const rows = running.recipients;
    const opened = rows.find((row) => row.status === "APERTO");
    const next = rows.find((row) => row.status === "DA_INVIARE");
    el("waRunTitle").textContent = `${running.eventTitle} · ${running.inviati} inviati su ${running.destinatari}`
      + (running.nonInviati ? ` · ${running.nonInviati} non inviati` : "");

    let step;
    if (opened) {
      const id = opened.registrationId;
      step = `<p><strong>Hai premuto Invia nella chat di ${esc(nameOf(id))}?</strong></p><div class="row">`
        + (next
          ? openButton(next.registrationId, `Sì, apri il prossimo: ${esc(nameOf(next.registrationId))}`, id)
          : `<button class="btn" type="button" data-mark="${id}" data-status="INVIATO">Sì, ho finito</button>`)
        + `<button class="btn secondary" type="button" data-mark="${id}" data-status="NON_INVIATO">No, salta</button>`
        + openButton(id, "Riapri la chat", "", "secondary") + "</div>";
    } else if (next) {
      step = `<p>${running.inviati || running.nonInviati ? "Riprendi da qui." : "Messaggi pronti. Apri la prima chat e premi Invia."}</p>
        <div class="row">${openButton(next.registrationId, `Apri la chat di ${esc(nameOf(next.registrationId))}`)}</div>`;
    } else {
      step = "<p><strong>Comunicazione completata.</strong></p>";
    }
    el("waStep").innerHTML = step;
    el("waClose").classList.toggle("hidden", !opened && !next);

    el("waRunPoster").innerHTML = running.posterUrl ? `<div class="wa-poster">
      <img src="${esc(running.posterUrl)}" alt="Locandina" />
      ${!mobile && window.ClipboardItem ? '<button id="waCopyPoster" class="btn small secondary" type="button">Copia locandina</button>' : ""}
      <a href="${esc(running.posterUrl)}" target="_blank" rel="noopener">Apri</a></div>` : "";

    el("waRunList").innerHTML = rows.map((row) => `<div class="wa-row">
      <span>${esc(nameOf(row.registrationId))}<small>${esc(STATUS[row.status])}${row.updatedAt && row.status !== "DA_INVIARE" ? " · " + esc(fmt(row.updatedAt)) : ""}</small></span>
      ${(row.status === "INVIATO" || row.status === "NON_INVIATO") && runPeople.has(row.registrationId)
        ? `<button class="btn small secondary" type="button" data-mark="${row.registrationId}" data-status="DA_INVIARE">Rimetti da inviare</button>` : ""}
    </div>`).join("");
  }

  /* keepalive: su telefono la pagina va in secondo piano appena si apre WhatsApp. */
  const putStatus = (registrationId, status) =>
    api(`${BASE}/communications/${running.id}/recipients/${registrationId}?status=${status}`, { method: "PUT", keepalive: true });

  /* Una modifica alla volta, così con tocchi veloci vale sempre lo stato più recente. */
  function mark(changes) {
    saving = saving.then(() => saveStatus(changes));
  }

  async function saveStatus(changes) {
    if (!running) return;
    const id = running.id;
    try {
      let latest;
      for (const [registrationId, status] of changes) latest = await putStatus(registrationId, status);
      if (!running || running.id !== id) return;
      running = latest;
      say("");
      renderRun();
      loadHistory();
    } catch (err) {
      say("Stato non salvato: " + err.message, "error");
    }
  }

  async function resume(id) {
    say("Carico…");
    try {
      const communication = await api(`${BASE}/communications/${id}`);
      const exists = events.some((event) => event.id === communication.eventId);
      runPeople = new Map((exists ? await loadPeople(communication.eventId) : []).map((row) => [row.id, row]));
      say("");
      showRun(communication);
    } catch (err) {
      say(err.message, "error");
    }
  }

  function backToCompose() {
    running = null;
    el("waRun").classList.add("hidden");
    el("waCompose").classList.remove("hidden");
    say("");
  }

  async function copyPoster() {
    try {
      const png = (async () => {
        const image = new Image();
        image.src = running.posterUrl;
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        canvas.getContext("2d").drawImage(image, 0, 0);
        return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
      })();
      await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
      say("Locandina copiata: incollala nella chat prima di premere Invia.", "ok");
    } catch (err) {
      say("Il browser non permette la copia: usa il link nel messaggio.", "error");
    }
  }

  /* ---------- Storico ---------- */

  async function loadHistory() {
    try {
      history = await api(BASE + "/communications");
      el("waHistory").innerHTML = history.length ? history.map((item) => `<article class="wa-history">
        <p><strong>${esc(item.eventTitle)}</strong> · corsa di ${esc(fmt(item.eventDate))}</p>
        <p>Comunicazione del ${esc(fmt(item.createdAt))} · ${item.destinatari} destinatari · ${item.inviati} inviati${item.nonInviati ? ` · ${item.nonInviati} non inviati` : ""}</p>
        <span class="badge">${esc(STATE[item.stato])}</span>
        <details><summary>Messaggio</summary><div class="wa-preview">${esc(item.message)}${item.posterUrl ? `\n\n<a href="${esc(item.posterUrl)}" target="_blank" rel="noopener">Locandina</a>` : ""}</div></details>
        <button class="btn small secondary" type="button" data-resume="${item.id}">${item.stato === "COMPLETATA" ? "Vedi destinatari" : "Riprendi invio"}</button>
      </article>`).join("") : "<p>Nessuna comunicazione inviata.</p>";
    } catch (err) {
      say(err.message, "error");
    }
  }

  /* ---------- Eventi ---------- */

  document.querySelector('.tab[data-tab="whatsapp"]').addEventListener("click", () => {
    loadHistory();
    if (running) return;
    const before = eventSelect.value;
    const upcoming = events.filter((event) => !event.annullata && new Date(event.data).getTime() > Date.now())
      .sort((a, b) => a.data.localeCompare(b.data))[0];
    eventSelect.innerHTML = events.map((event) =>
      `<option value="${event.id}">${esc(event.titolo)} · ${esc(fmt(event.data))}${event.annullata ? " (annullata)" : ""}</option>`).join("");
    if (events.some((event) => String(event.id) === before)) eventSelect.value = before;
    else if (upcoming) eventSelect.value = String(upcoming.id);
    selectRun();
  });

  textArea.value = DEFAULT_TEXT;
  el("waFields").innerHTML = FIELDS.map((field) =>
    `<button class="btn small secondary" type="button" data-field="${field}">${field}</button>`).join("");
  eventSelect.addEventListener("change", selectRun);
  textArea.addEventListener("input", renderCompose);
  posterInput.addEventListener("change", renderCompose);
  el("waCreate").addEventListener("click", create);
  el("waBack").addEventListener("click", () => { backToCompose(); selectRun(); });

  el("waFields").addEventListener("click", (event) => {
    const button = event.target.closest("[data-field]");
    if (!button) return;
    textArea.setRangeText(`{{${button.dataset.field}}}`, textArea.selectionStart, textArea.selectionEnd, "end");
    textArea.focus();
    renderCompose();
  });

  document.querySelector(".wa-pick").addEventListener("click", (event) => {
    const pick = event.target.closest("[data-pick]");
    if (!pick) return;
    const wanted = {
      all: () => true,
      none: () => false,
      unpaid: (row) => row.paymentStatus !== "PAID" && row.paymentStatus !== "FREE"
    }[pick.dataset.pick];
    chosen = new Set(people.filter((row) => canReceive(row) && wanted(row)).map((row) => row.id));
    renderPeople();
  });

  el("waPeople").addEventListener("change", (event) => {
    const id = Number(event.target.dataset.person);
    if (event.target.checked) chosen.add(id); else chosen.delete(id);
    renderCompose();
  });

  el("waPeople").addEventListener("click", async (event) => {
    const button = event.target.closest("[data-opt]");
    if (!button) return;
    const userId = Number(button.dataset.opt);
    const out = !optOuts.has(userId);
    try {
      await api(`${BASE}/opt-outs/${userId}`, { method: out ? "PUT" : "DELETE" });
      if (out) optOuts.add(userId); else optOuts.delete(userId);
      people.filter((row) => row.user && row.user.id === userId).forEach((row) => chosen.delete(row.id));
      renderPeople();
    } catch (err) {
      say(err.message, "error");
    }
  });

  el("waRun").addEventListener("click", (event) => {
    const chat = event.target.closest("[data-open-chat]");
    const button = event.target.closest("[data-mark]");
    if (chat) {
      const changes = [[Number(chat.dataset.openChat), "APERTO"]];
      if (chat.dataset.confirm) changes.unshift([Number(chat.dataset.confirm), "INVIATO"]);
      mark(changes);
    } else if (button) {
      mark([[Number(button.dataset.mark), button.dataset.status]]);
    } else if (event.target.id === "waCopyPoster") {
      copyPoster();
    }
  });

  el("waClose").addEventListener("click", async () => {
    if (!window.confirm("Chiudere senza scrivere agli altri? Potrai riprendere dallo storico.")) return;
    try {
      await api(`${BASE}/communications/${running.id}/close`, { method: "POST" });
      backToCompose();
      selectRun();
      loadHistory();
    } catch (err) {
      say(err.message, "error");
    }
  });

  el("waHistory").addEventListener("click", (event) => {
    const button = event.target.closest("[data-resume]");
    if (button) resume(button.dataset.resume);
  });
})();
