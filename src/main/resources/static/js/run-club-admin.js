const eventsEl = document.getElementById("events");
const form = document.getElementById("eventForm");
const formStatus = document.getElementById("formStatus");
const attendeesEl = document.getElementById("attendees");
const detailTitle = document.getElementById("detailTitle");
const checkinStatus = document.getElementById("checkinStatus");
const scanVideo = document.getElementById("scanVideo");
const scanCanvas = document.getElementById("scanCanvas");
const scanBox = document.getElementById("scanBox");
const attendeeEvent = document.getElementById("attendeeEvent");
const editDialog = document.getElementById("editDialog");
let events = [];
let selectedId = null;
let scanning = false;
let stream = null;
let scanTimer = null;
let barcodeDetector = null;
let editingRow = null;
let attendeeRows = [];

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch]));
}

function fmt(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso).replace("T", " ").slice(0, 16);
  return date.toLocaleString("it-IT", { weekday: "short", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

async function api(url, options = {}) {
  const res = await fetch(url, {
    credentials: "same-origin",
    headers: { "Accept": "application/json", ...(options.body ? { "Content-Type": "application/json" } : {}), ...(options.headers || {}) },
    ...options
  });
  if (res.redirected || (res.url && res.url.includes("login.html"))) {
    window.location.href = "run-club-login.html";
    throw new Error("Sessione scaduta");
  }
  if (res.status === 401) {
    window.location.href = "run-club-login.html";
    throw new Error("Sessione scaduta");
  }
  const text = await res.text();
  let body = {};
  if (text) {
    try { body = JSON.parse(text); } catch (e) { body = { error: text.slice(0, 180) }; }
  }
  if (!res.ok) throw new Error(body.error || "Operazione non riuscita");
  return body;
}

function selectedEvent() {
  return events.find((event) => event.id === selectedId);
}

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((el) => el.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((el) => el.classList.remove("active"));
    tab.classList.add("active");
    document.querySelector(`[data-panel="${tab.dataset.tab}"]`).classList.add("active");
  });
});

function openTab(name) {
  const tab = document.querySelector(`.tab[data-tab="${name}"]`);
  if (tab) tab.click();
}

const coverInput = document.getElementById("cover");
const coverPreviewWrap = document.getElementById("coverPreviewWrap");
const coverPreview = document.getElementById("coverPreview");
const coverHint = document.getElementById("coverHint");
let removeCover = false;

function syncCoverPreview(url) {
  if (url) {
    coverPreview.src = url;
    coverPreviewWrap.classList.remove("hidden");
  } else {
    coverPreview.removeAttribute("src");
    coverPreviewWrap.classList.add("hidden");
  }
}

function renderEvents() {
  if (!events.length) {
    eventsEl.innerHTML = "<p>Nessuna uscita. Creane una a sinistra.</p>";
    return;
  }
  eventsEl.innerHTML = events.map((event) => {
    const left = event.postiDisponibili == null ? "?" : event.postiDisponibili;
    const cover = event.posterUrl
      ? `<img class="event-thumb" src="${esc(event.posterUrl)}" alt="" />`
      : `<div class="event-thumb empty" aria-hidden="true"></div>`;
    return `<article class="event">
      <div class="event-head">${cover}<div>
      <strong>${esc(event.titolo)}</strong>
      <p>${esc(fmt(event.data))} · ${esc(event.luogo || "")}<br>${esc(event.distanza || "")}${event.ritmo ? " · " + esc(event.ritmo) : ""} · ${esc(moneyLabel(event))} · ${esc(event.postiOccupati || 0)}/${esc(event.postiTotali || "∞")} · liberi ${esc(left)}${hasNoShirt(event) ? `<br>Senza maglietta: ${esc(event.quotaSenzaMagliettaEuro)} € · ${esc(event.postiSenzaMagliettaOccupati || 0)}/${esc(event.postiSenzaMaglietta)} · liberi ${esc(event.postiSenzaMagliettaDisponibili)}` : ""}</p>
      <span class="badge">${event.annullata ? "Annullata" : "Aperta"}</span>
      </div></div>
      <div>
        <button class="btn small" type="button" data-open="${event.id}">Iscritti</button>
        <button class="btn small secondary" type="button" data-edit="${event.id}">Modifica</button>
        <button class="btn small secondary" type="button" data-toggle="${event.id}">${event.annullata ? "Riapri" : "Annulla"}</button>
        <button class="btn small secondary" type="button" data-delete="${event.id}">Elimina</button>
      </div>
    </article>`;
  }).join("");
}

function hasNoShirt(event) {
  return Boolean(event) && Number(event.postiSenzaMaglietta || 0) > 0;
}

function fillWalkSeats() {
  const event = events.find((item) => String(item.id) === document.getElementById("walkEvent").value);
  document.getElementById("walkSeatWrap").classList.toggle("hidden", !hasNoShirt(event));
  document.getElementById("walkSeat").innerHTML = hasNoShirt(event)
    ? `<option value="">Scegli</option>
       <option value="con"${event.postiDisponibili === 0 ? " disabled" : ""}>Con maglietta · ${esc(event.quotaEuro)} € · liberi ${esc(event.postiDisponibili)}</option>
       <option value="senza"${event.postiSenzaMagliettaDisponibili === 0 ? " disabled" : ""}>Senza maglietta · ${esc(event.quotaSenzaMagliettaEuro)} € · liberi ${esc(event.postiSenzaMagliettaDisponibili)}</option>`
    : "";
  document.getElementById("walkSeat").required = hasNoShirt(event);
}

function fillForm(event) {
  form.dataset.id = event ? event.id : "";
  form.titolo.value = event ? event.titolo : "";
  form.descrizione.value = event ? (event.descrizione || "") : "";
  form.data.value = event && event.data ? event.data.slice(0, 16) : "";
  form.postiTotali.value = event ? (event.postiTotali || "") : "20";
  form.luogo.value = event ? (event.luogo || "") : "Corner Pub, Piazza Duomo 58, Giovinazzo";
  form.distanza.value = event ? (event.distanza || "") : "";
  form.ritmo.value = event ? (event.ritmo || "") : "";
  form.quotaEuro.value = event ? (event.quotaEuro == null ? 0 : event.quotaEuro) : 5;
  form.postiSenzaMaglietta.value = event ? (event.postiSenzaMaglietta || 0) : 0;
  form.quotaSenzaMagliettaEuro.value = event ? (event.quotaSenzaMagliettaEuro || 0) : 0;
  coverInput.value = "";
  removeCover = false;
  syncCoverPreview(event && event.posterUrl ? event.posterUrl : null);
  coverHint.textContent = event && event.posterUrl
    ? "Hai già una copertina. Caricane un'altra per sostituirla, o toglila."
    : "Opzionale. Comparirà sulla card dell'uscita nel sito.";
  document.getElementById("saveEvent").textContent = event ? "Salva" : "Pubblica";
  document.getElementById("formHeading").textContent = event ? "Modifica uscita" : "Nuova uscita";
}

function payloadFromForm() {
  const data = new FormData(form);
  return {
    titolo: String(data.get("titolo") || "").trim(),
    descrizione: String(data.get("descrizione") || "").trim(),
    data: data.get("data") ? String(data.get("data")) + ":00" : null,
    postiTotali: Number(data.get("postiTotali")),
    luogo: String(data.get("luogo") || "").trim(),
    distanza: String(data.get("distanza") || "").trim(),
    ritmo: String(data.get("ritmo") || "").trim(),
    quotaEuro: Number(data.get("quotaEuro") || 0),
    postiSenzaMaglietta: Number(data.get("postiSenzaMaglietta") || 0),
    quotaSenzaMagliettaEuro: Number(data.get("quotaSenzaMagliettaEuro") || 0),
    ricorrente: false
  };
}

function fillEventSelects() {
  const open = events.filter((event) => !event.annullata);
  const options = events.map((event) =>
    `<option value="${event.id}">${esc(event.titolo)} · ${esc(fmt(event.data))}${event.annullata ? " (annullata)" : ""}</option>`
  ).join("");
  attendeeEvent.innerHTML = options || "<option value=''>Nessuna uscita</option>";
  document.getElementById("walkEvent").innerHTML = open.map((event) =>
    `<option value="${event.id}">${esc(event.titolo)} · ${esc(fmt(event.data))}</option>`
  ).join("");
  if (selectedId) attendeeEvent.value = String(selectedId);
  fillWalkSeats();
}

async function loadEvents() {
  events = await api("/admin/run-club/events");
  renderEvents();
  fillEventSelects();
}

async function loadAttendees(id) {
  selectedId = id;
  attendeeEvent.value = String(id);
  const event = selectedEvent();
  detailTitle.textContent = event ? event.titolo + " · " + fmt(event.data) : "Iscritti";
  const rows = await api("/admin/run-club/events/" + id + "/attendees");
  attendeeRows = rows;
  const quota = rows.some((row) => row.quotaDovuta > 0) || Number((event && event.quotaEuro) || 0) > 0;
  const total = (status) => rows.filter((row) => row.paymentStatus === status)
    .reduce((sum, row) => sum + Number(row.quotaDovuta || 0), 0);
  const noShirtCount = rows.filter((row) => row.senzaMaglietta).length;
  const presentCount = rows.filter((row) => row.checkedInAt).length;
  const tally = `<p class="tally">${rows.length} iscritti · ${presentCount} presenti`
    + (hasNoShirt(event) || noShirtCount ? ` · ${rows.length - noShirtCount} con maglietta, ${noShirtCount} senza` : "")
    + (quota ? ` · incassati ${total("PAID")} € · da incassare ${total("PENDING_PAYMENT")} €` : " · gratuita")
    + "</p>";
  if (!rows.length) {
    attendeesEl.innerHTML = tally + "<p>Nessun iscritto.</p>";
    return;
  }
  attendeesEl.innerHTML = tally + `<div class="table-wrap"><table>
    <thead><tr><th>Runner</th><th>Contatti</th><th>Passo / quota</th><th>Ingresso</th><th></th></tr></thead>
    <tbody>${rows.map((row) => `<tr>
      <td><strong>${esc(row.name)} ${esc(row.surname)}</strong><br><code>${esc(row.ticketCode || "")}</code></td>
      <td>${esc(row.phone)}<br>${esc(row.email || "")}</td>
      <td>${esc(row.paceCategory || "-")}<br>${esc(paymentLabel(row.paymentStatus))}${row.quotaDovuta > 0 ? " · " + esc(row.quotaDovuta) + " €" : ""}${row.senzaMaglietta ? "<br><strong>Senza maglietta</strong>" : hasNoShirt(event) ? "<br>Con maglietta" : ""}</td>
      <td>${row.checkedInAt ? "Dentro " + esc(fmt(row.checkedInAt)) : "Non ancora"}</td>
      <td class="actions">
        ${row.ticketCode ? `<a class="btn small secondary" href="/api/run-club/tickets/${encodeURIComponent(row.ticketCode)}/pdf">PDF</a>` : ""}
        <button class="btn small secondary" type="button" data-edit-id="${row.id}">Modifica</button>
        <button class="btn small" type="button" data-code="${esc(row.ticketCode || "")}" data-action="presente-incassa">Presente + pagato</button>
        <button class="btn small secondary" type="button" data-code="${esc(row.ticketCode || "")}" data-action="presente">Presente</button>
        <button class="btn small secondary" type="button" data-code="${esc(row.ticketCode || "")}" data-action="incassa">Pagato</button>
        <button class="btn small secondary" type="button" data-remove="${row.user && row.user.id}">Rimuovi</button>
      </td>
    </tr>`).join("")}</tbody></table></div>`;
}

function moneyLabel(event) {
  const quota = Number(event.quotaEuro || 0);
  return quota > 0 ? quota + " € al ritrovo" : "Gratis";
}

function paymentLabel(status) {
  if (status === "PAID") return "Pagato";
  if (status === "FREE") return "Gratis";
  return "Da pagare";
}

eventsEl.addEventListener("click", async (event) => {
  const open = event.target.closest("[data-open]");
  const edit = event.target.closest("[data-edit]");
  const toggle = event.target.closest("[data-toggle]");
  const remove = event.target.closest("[data-delete]");
  try {
    if (open) {
      await loadAttendees(Number(open.dataset.open));
      openTab("iscritti");
    }
    if (edit) {
      const found = events.find((item) => item.id === Number(edit.dataset.edit));
      if (found) {
        fillForm(found);
        openTab("uscite");
      }
    }
    if (toggle) {
      const found = events.find((item) => item.id === Number(toggle.dataset.toggle));
      const path = found && found.annullata ? "riapri" : "annulla";
      await api("/admin/run-club/events/" + toggle.dataset.toggle + "/" + path, { method: "POST" });
      await loadEvents();
    }
    if (remove) {
      if (!window.confirm("Eliminare questa uscita? Solo se non ci sono iscritti.")) return;
      await api("/admin/run-club/events/" + remove.dataset.delete, { method: "DELETE" });
      await loadEvents();
    }
  } catch (err) {
    formStatus.textContent = err.message;
    formStatus.className = "status error";
  }
});

attendeeEvent.addEventListener("change", async () => {
  const id = Number(attendeeEvent.value);
  if (id) await loadAttendees(id);
});

coverInput.addEventListener("change", () => {
  const file = coverInput.files && coverInput.files[0];
  removeCover = false;
  if (!file) return;
  syncCoverPreview(URL.createObjectURL(file));
});

document.getElementById("clearCover").addEventListener("click", () => {
  coverInput.value = "";
  removeCover = Boolean(form.dataset.id);
  syncCoverPreview(null);
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  formStatus.textContent = "Salvataggio…";
  formStatus.className = "status";
  try {
    const id = form.dataset.id;
    const saved = await api(id ? "/admin/run-club/events/" + id : "/admin/run-club/events", {
      method: id ? "PUT" : "POST",
      body: JSON.stringify(payloadFromForm())
    });
    const eventId = (saved && saved.id) || id;
    const file = coverInput.files && coverInput.files[0];
    if (file && eventId) {
      const data = new FormData();
      data.append("cover", file);
      await sendForm("/admin/run-club/events/" + eventId + "/cover", "POST", data);
    } else if (removeCover && eventId) {
      await api("/admin/run-club/events/" + eventId + "/cover", { method: "DELETE" });
    }
    formStatus.textContent = id ? "Uscita aggiornata." : "Uscita pubblicata.";
    formStatus.className = "status ok";
    fillForm(null);
    await loadEvents();
  } catch (err) {
    formStatus.textContent = err.message;
    formStatus.className = "status error";
  }
});

document.getElementById("newEvent").addEventListener("click", () => {
  fillForm(null);
  formStatus.textContent = "";
});

document.getElementById("walkEvent").addEventListener("change", fillWalkSeats);

document.getElementById("walkForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const status = document.getElementById("walkStatus");
  if (!document.getElementById("walkConsent").checked) {
    status.textContent = "Conferma privacy, regolamento e idoneità.";
    status.className = "status error";
    return;
  }
  const data = new FormData(event.target);
  status.textContent = "Iscrizione…";
  status.className = "status";
  try {
    const body = await api("/admin/run-club/events/" + data.get("eventId") + "/register", {
      method: "POST",
      body: JSON.stringify({
        name: data.get("name"),
        surname: data.get("surname"),
        phone: data.get("phone"),
        email: data.get("email"),
        paceCategory: data.get("paceCategory"),
        note: data.get("note"),
        senzaMaglietta: data.get("posto") === "senza",
        partecipanti: 1,
        privacyAccepted: true,
        rulesAccepted: true,
        fitnessDeclared: true,
        photoConsent: document.getElementById("walkPhoto").checked
      })
    });
    status.textContent = "Iscritto. Pass " + (body.ticketCode || "");
    status.className = "status ok";
    event.target.reset();
    document.getElementById("walkConsent").checked = false;
    await loadEvents();
    if (selectedId) await loadAttendees(selectedId);
  } catch (err) {
    status.textContent = err.message;
    status.className = "status error";
  }
});

async function submitCheckin(action) {
  const code = document.getElementById("checkinCode").value;
  checkinStatus.textContent = "Controllo…";
  checkinStatus.className = "status";
  const path = action === "undo"
    ? "/admin/run-club/checkin/undo"
    : action === "undo-payment"
      ? "/admin/run-club/checkin/undo-payment"
      : "/admin/run-club/checkin";
  try {
    const body = await api(path, {
      method: "POST",
      body: JSON.stringify(action === "undo" || action === "undo-payment" ? { code } : { code, action })
    });
    const reg = body.registration || {};
    const event = reg.event || {};
    const paid = reg.paymentStatus === "PAID" ? "pagato" : reg.paymentStatus === "FREE" ? "gratis" : "da pagare";
    const presence = reg.checkedInAt ? "presente" : "non presente";
    checkinStatus.textContent = (reg.name || "") + " " + (reg.surname || "") + " · " + (event.titolo || "")
      + " · " + presence + " · " + paid + (reg.quotaDovuta > 0 ? " " + reg.quotaDovuta + " €" : "")
      + (reg.senzaMaglietta ? " · SENZA maglietta" : hasNoShirt(event) ? " · con maglietta" : "");
    checkinStatus.className = "status ok";
    if (event.id) {
      await loadAttendees(event.id);
    }
  } catch (err) {
    checkinStatus.textContent = err.message;
    checkinStatus.className = "status error";
  }
}

document.getElementById("checkinForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const action = event.submitter && event.submitter.dataset.action ? event.submitter.dataset.action : "presente-incassa";
  submitCheckin(action);
});
document.getElementById("undoCheckin").addEventListener("click", () => submitCheckin("undo"));
document.getElementById("undoPayment").addEventListener("click", () => submitCheckin("undo-payment"));

attendeesEl.addEventListener("click", async (event) => {
  const edit = event.target.closest("[data-edit-id]");
  if (edit) {
    editingRow = attendeeRows.find((row) => String(row.id) === String(edit.dataset.editId));
    if (!editingRow) return;
    document.getElementById("editId").value = editingRow.id;
    document.getElementById("editName").value = editingRow.name || "";
    document.getElementById("editSurname").value = editingRow.surname || "";
    document.getElementById("editPhone").value = editingRow.phone || "";
    document.getElementById("editEmail").value = editingRow.email || "";
    document.getElementById("editPace").value = editingRow.paceCategory || "Facile 6:00/km";
    const payment = editingRow.paymentStatus === "PAID" || editingRow.paymentStatus === "FREE"
      ? editingRow.paymentStatus
      : "PENDING_PAYMENT";
    document.getElementById("editPayment").value = payment;
    document.getElementById("editNote").value = editingRow.note || "";
    document.getElementById("editPhoto").checked = !!editingRow.photoConsent;
    document.getElementById("editStatus").textContent = "";
    editDialog.showModal();
    return;
  }
  const check = event.target.closest("[data-code][data-action]");
  if (check && check.dataset.code) {
    document.getElementById("checkinCode").value = check.dataset.code;
    await submitCheckin(check.dataset.action);
    openTab("checkin");
    return;
  }
  const button = event.target.closest("[data-remove]");
  if (!button || !selectedId) return;
  if (!window.confirm("Rimuovere questa iscrizione? Il pass non sarà più valido.")) return;
  try {
    await api("/admin/run-club/events/" + selectedId + "/registrations/" + button.dataset.remove, { method: "DELETE" });
    await loadAttendees(selectedId);
    await loadEvents();
  } catch (err) {
    checkinStatus.textContent = err.message;
    checkinStatus.className = "status error";
  }
});

document.getElementById("editCancel").addEventListener("click", () => editDialog.close());
document.getElementById("editForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const status = document.getElementById("editStatus");
  status.textContent = "Salvataggio…";
  status.className = "status";
  try {
    await api("/admin/run-club/registrations/" + document.getElementById("editId").value, {
      method: "PUT",
      body: JSON.stringify({
        name: document.getElementById("editName").value.trim(),
        surname: document.getElementById("editSurname").value.trim(),
        phone: document.getElementById("editPhone").value.trim(),
        email: document.getElementById("editEmail").value.trim(),
        paceCategory: document.getElementById("editPace").value,
        paymentStatus: document.getElementById("editPayment").value,
        note: document.getElementById("editNote").value.trim(),
        photoConsent: document.getElementById("editPhoto").checked
      })
    });
    editDialog.close();
    if (selectedId) await loadAttendees(selectedId);
  } catch (err) {
    status.textContent = err.message;
    status.className = "status error";
  }
});

async function openCamera() {
  if (!window.isSecureContext) {
    throw new Error("La fotocamera richiede HTTPS. Apri il sito da https://cornerpubgiovinazzo.com");
  }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error("Questo browser non espone la fotocamera. Digita il codice CRC a mano.");
  }
  const attempts = [
    { audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } } },
    { audio: false, video: { facingMode: "environment" } },
    { audio: false, video: { facingMode: "user" } },
    { audio: false, video: true }
  ];
  let lastError = null;
  for (const constraints of attempts) {
    try {
      return await navigator.mediaDevices.getUserMedia(constraints);
    } catch (err) {
      lastError = err;
    }
  }
  const name = lastError && lastError.name ? lastError.name : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    throw new Error("Permesso fotocamera negato. Abilitalo nelle impostazioni del browser.");
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    throw new Error("Nessuna fotocamera trovata su questo dispositivo.");
  }
  throw new Error((lastError && lastError.message) || "Fotocamera non disponibile");
}

function onQrFound(raw) {
  const code = String(raw || "").trim();
  if (!code) return;
  document.getElementById("checkinCode").value = code;
  stopScan();
  checkinStatus.textContent = "QR letto: " + code;
  checkinStatus.className = "status ok";
  submitCheckin("presente-incassa");
}

async function detectWithBarcode() {
  if (!barcodeDetector || !scanning) return false;
  try {
    const codes = await barcodeDetector.detect(scanVideo);
    if (codes && codes.length && codes[0].rawValue) {
      onQrFound(codes[0].rawValue);
      return true;
    }
  } catch (e) { /* frame non pronto */ }
  return false;
}

function detectWithJsQr() {
  if (!scanning || typeof jsQR !== "function") return false;
  const width = scanVideo.videoWidth;
  const height = scanVideo.videoHeight;
  if (!width || !height) return false;
  const ctx = scanCanvas.getContext("2d", { willReadFrequently: true });
  scanCanvas.width = width;
  scanCanvas.height = height;
  ctx.drawImage(scanVideo, 0, 0, width, height);
  const image = ctx.getImageData(0, 0, width, height);
  const result = jsQR(image.data, width, height, { inversionAttempts: "attemptBoth" });
  if (result && result.data) {
    onQrFound(result.data);
    return true;
  }
  return false;
}

async function scanLoop() {
  if (!scanning) return;
  if (await detectWithBarcode()) return;
  if (detectWithJsQr()) return;
  scanTimer = window.setTimeout(() => {
    scanLoop().catch(() => {});
  }, 180);
}

async function startScan() {
  stopScan();
  checkinStatus.textContent = "Apro la fotocamera…";
  checkinStatus.className = "status";
  if ("BarcodeDetector" in window) {
    try {
      const formats = await BarcodeDetector.getSupportedFormats();
      if (!formats || formats.includes("qr_code")) {
        barcodeDetector = new BarcodeDetector({ formats: ["qr_code"] });
      }
    } catch (e) {
      barcodeDetector = null;
    }
  }
  if (!barcodeDetector && typeof jsQR !== "function") {
    throw new Error("Lettore QR non caricato. Ricarica la pagina o digita il codice a mano.");
  }
  stream = await openCamera();
  scanVideo.srcObject = stream;
  scanVideo.setAttribute("playsinline", "true");
  scanVideo.muted = true;
  scanBox.classList.remove("hidden");
  await scanVideo.play();
  scanning = true;
  checkinStatus.textContent = "Inquadra il QR del pass…";
  checkinStatus.className = "status";
  scanLoop();
}

function stopScan() {
  scanning = false;
  if (scanTimer) {
    clearTimeout(scanTimer);
    scanTimer = null;
  }
  if (stream) {
    stream.getTracks().forEach((track) => track.stop());
    stream = null;
  }
  if (scanVideo) {
    scanVideo.srcObject = null;
  }
  if (scanBox) scanBox.classList.add("hidden");
  barcodeDetector = null;
}

document.getElementById("startScan").addEventListener("click", () => {
  startScan().catch((err) => {
    stopScan();
    checkinStatus.textContent = err.message || "Fotocamera non disponibile";
    checkinStatus.className = "status error";
  });
});
document.getElementById("stopScan").addEventListener("click", () => {
  stopScan();
  checkinStatus.textContent = "Fotocamera chiusa.";
  checkinStatus.className = "status";
});

fillForm(null);
loadEvents().catch((err) => {
  eventsEl.innerHTML = "<p>" + esc(err.message) + "</p>";
});

const incoming = new URLSearchParams(location.search).get("code");
if (incoming) {
  document.getElementById("checkinCode").value = incoming;
  openTab("checkin");
  submitCheckin("presente-incassa");
}

const sponsorForm = document.getElementById("sponsorForm");
const sponsorStatus = document.getElementById("sponsorStatus");
const sponsorList = document.getElementById("sponsorList");
let sponsors = [];

function resetSponsorForm() {
  sponsorForm.reset();
  document.getElementById("sponsorId").value = "";
  document.getElementById("sponsorSave").textContent = "Aggiungi";
  document.getElementById("sponsorImage").required = true;
}

async function loadSponsors() {
  sponsors = await api("/admin/run-club/sponsors");
  if (!sponsors.length) {
    sponsorList.innerHTML = "<p>Nessuno sponsor sul sito.</p>";
    return;
  }
  sponsorList.innerHTML = sponsors.map((row) => `<article class="sponsor-row">
    <img src="${esc(row.imageUrl)}" alt="" />
    <div><strong>${esc(row.name)}</strong><br><a href="${esc(row.socialUrl)}" target="_blank" rel="noopener">${esc(row.socialUrl)}</a></div>
    <div>
      <button class="btn small secondary" type="button" data-sponsor-edit="${row.id}">Modifica</button>
      <button class="btn small secondary" type="button" data-sponsor-delete="${row.id}">Togli</button>
    </div>
  </article>`).join("");
}

async function sendForm(url, method, formData) {
  const res = await fetch(url, { method, body: formData, credentials: "same-origin" });
  if (res.redirected || (res.url && res.url.includes("login.html"))) {
    window.location.href = "run-club-login.html";
    throw new Error("Sessione scaduta");
  }
  const text = await res.text();
  let body = {};
  if (text) {
    try { body = JSON.parse(text); } catch (e) { body = { error: text.slice(0, 180) }; }
  }
  if (!res.ok) throw new Error(body.error || "Operazione non riuscita");
  return body;
}

sponsorForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const id = document.getElementById("sponsorId").value;
  const file = document.getElementById("sponsorImage").files[0];
  if (!id && !file) {
    sponsorStatus.textContent = "Carica l'immagine dello sponsor.";
    sponsorStatus.className = "status error";
    return;
  }
  const data = new FormData();
  data.append("name", document.getElementById("sponsorName").value.trim());
  data.append("socialUrl", document.getElementById("sponsorSocial").value.trim());
  if (file) data.append("image", file);
  sponsorStatus.textContent = "Salvataggio…";
  sponsorStatus.className = "status";
  try {
    await sendForm(id ? "/admin/run-club/sponsors/" + id : "/admin/run-club/sponsors", id ? "PUT" : "POST", data);
    sponsorStatus.textContent = id ? "Sponsor aggiornato." : "Sponsor pubblicato.";
    sponsorStatus.className = "status ok";
    resetSponsorForm();
    await loadSponsors();
  } catch (err) {
    sponsorStatus.textContent = err.message;
    sponsorStatus.className = "status error";
  }
});

document.getElementById("sponsorReset").addEventListener("click", () => {
  resetSponsorForm();
  sponsorStatus.textContent = "";
});

sponsorList.addEventListener("click", async (event) => {
  const edit = event.target.closest("[data-sponsor-edit]");
  const remove = event.target.closest("[data-sponsor-delete]");
  if (edit) {
    const found = sponsors.find((row) => String(row.id) === edit.dataset.sponsorEdit);
    if (!found) return;
    document.getElementById("sponsorId").value = found.id;
    document.getElementById("sponsorName").value = found.name;
    document.getElementById("sponsorSocial").value = found.socialUrl;
    document.getElementById("sponsorImage").required = false;
    document.getElementById("sponsorSave").textContent = "Salva";
    sponsorStatus.textContent = "Immagine attuale tenuta se non ne carichi un'altra.";
    sponsorStatus.className = "status";
  }
  if (remove) {
    if (!window.confirm("Togliere questo sponsor dal sito?")) return;
    try {
      await api("/admin/run-club/sponsors/" + remove.dataset.sponsorDelete, { method: "DELETE" });
      await loadSponsors();
    } catch (err) {
      sponsorStatus.textContent = err.message;
      sponsorStatus.className = "status error";
    }
  }
});

resetSponsorForm();
loadSponsors().catch((err) => {
  sponsorList.innerHTML = "<p>" + esc(err.message) + "</p>";
});
