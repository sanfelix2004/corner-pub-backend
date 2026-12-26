const state = { events: [], pass: null, account: null };
const TOKEN_KEY = "crc_runner_token";

const eventsEl = document.getElementById("events");
const formPanel = document.getElementById("formPanel");
const form = document.getElementById("joinForm");
const formTitle = document.getElementById("formTitle");
const formStatus = document.getElementById("formStatus");
const passPanel = document.getElementById("passPanel");
const loggedInBanner = document.getElementById("loggedInBanner");
const joinPersonalFields = document.getElementById("joinPersonalFields");
const joinPasswordWrap = document.getElementById("joinPasswordWrap");

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[ch]));
}

function fmt(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso).replace("T", " ");
  return date.toLocaleString("it-IT", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

async function readBody(res) {
  const text = await res.text();
  if (!text) return {};
  try { return JSON.parse(text); } catch (e) { return { error: text.slice(0, 180) }; }
}

function eventById(id) {
  return state.events.find((event) => String(event.id) === String(id));
}

function freeSeats(count) {
  return count === 1 ? "1 posto libero" : count + " posti liberi";
}

/** Uscita con posti extra a quota ridotta: due scelte distinte, con e senza maglietta. */
function seatOptions(event) {
  const options = [
    { shirt: true, title: "Con maglietta", note: "Maglietta inclusa", quota: event.quotaEuro, left: event.postiDisponibili },
    { shirt: false, title: "Senza maglietta", note: "La maglietta NON è inclusa", quota: event.quotaSenzaMagliettaEuro, left: event.postiSenzaMagliettaDisponibili }
  ];
  return `<div class="seat-options">${options.map((seat) => {
    const full = seat.left === 0;
    return `<div class="seat-option${full ? " is-full" : ""}">
      <p class="seat-title">${seat.title} <strong>${Number(seat.quota) > 0 ? esc(seat.quota) + " €" : "Gratis"}</strong></p>
      <p class="seat-note">${seat.note}</p>
      <span class="badge ${full ? "full" : "ok"}">${full ? "Posti esauriti" : seat.left == null ? "Posti disponibili" : esc(freeSeats(seat.left))}</span>
      ${full ? "" : `<button class="btn" type="button" data-join="${event.id}"${seat.shirt ? "" : " data-no-shirt"}>${seat.shirt ? "Prenotati con maglietta" : "Prenotati senza maglietta"}</button>`}
    </div>`;
  }).join("")}</div>`;
}

function renderEvents() {
  if (!state.events.length) {
    eventsEl.innerHTML = "<article class='card'><strong>Nessuna uscita in programma</strong><p class='meta'>Quando il Corner pubblica la prossima corsa, la trovi qui. Nel frattempo passa dal pub in Piazza Duomo 58.</p></article>";
    return;
  }
  eventsEl.innerHTML = state.events.map((event) => {
    const left = event.postiDisponibili;
    const full = left === 0;
    const quota = Number(event.quotaEuro || 0);
    const twoSeatTypes = Number(event.postiSenzaMaglietta || 0) > 0;
    const quotaLabel = twoSeatTypes ? "quota al ritrovo" : quota > 0 ? quota + " € al ritrovo" : "Gratis";
    const bits = [fmt(event.data), event.luogo, event.distanza, event.ritmo, quotaLabel].filter(Boolean);
    const cover = event.posterUrl
      ? `<img class="event-cover" src="${esc(event.posterUrl)}" alt="" loading="lazy" />`
      : `<div class="event-cover placeholder" aria-hidden="true"><img src="images/corner-run-club-logo.jpg?v=2" alt="" /></div>`;
    return `<article class="event-card">
      ${cover}
      <div class="event-body">
        <div>
          <h3>${esc(event.titolo)}</h3>
          <p class="meta">${esc(bits.join(" · "))}</p>
          ${event.descrizione ? `<p>${esc(event.descrizione)}</p>` : ""}
          ${twoSeatTypes ? "" : `<span class="badge ${full ? "full" : "ok"}">${full ? "Posti esauriti" : esc(left + " posti liberi")}</span>`}
        </div>
        ${twoSeatTypes ? seatOptions(event) : `<div class="row-actions">
          <button class="btn" type="button" data-join="${event.id}" ${full ? "disabled" : ""}>${full ? "Posti esauriti" : "Prenotati"}</button>
        </div>`}
      </div>
    </article>`;
  }).join("");
}

function applyAccountToForm() {
  const account = state.account;
  const loggedIn = Boolean(account);
  if (loggedInBanner) loggedInBanner.hidden = !loggedIn;
  if (joinPasswordWrap) joinPasswordWrap.hidden = loggedIn;
  const nameWrap = form.name.closest("div");
  const surnameWrap = form.surname.closest("div");
  const emailWrap = form.email.closest("div");
  const phoneWrap = form.phone.closest("div");
  if (loggedIn) {
    document.getElementById("loggedInName").textContent =
      ((account.name || "") + " " + (account.surname || "")).trim() || account.email || "il tuo account";
    form.name.value = account.name || "";
    form.surname.value = account.surname || "";
    form.email.value = account.email || "";
    form.phone.value = account.phone || "";
    form.password.value = "";
    const needPhone = !(account.phone && String(account.phone).replace(/\D/g, "").length >= 8);
    form.name.readOnly = true;
    form.surname.readOnly = true;
    form.email.readOnly = true;
    form.phone.readOnly = !needPhone;
    if (nameWrap) nameWrap.hidden = true;
    if (surnameWrap) surnameWrap.hidden = true;
    if (emailWrap) emailWrap.hidden = true;
    if (phoneWrap) phoneWrap.hidden = !needPhone;
  } else {
    ["name", "surname", "email", "phone"].forEach((field) => {
      form[field].readOnly = false;
      form[field].value = "";
    });
    if (nameWrap) nameWrap.hidden = false;
    if (surnameWrap) surnameWrap.hidden = false;
    if (emailWrap) emailWrap.hidden = false;
    if (phoneWrap) phoneWrap.hidden = false;
  }
}

function openForm(event, noShirt) {
  form.dataset.eventId = event.id;
  form.dataset.noShirt = noShirt ? "1" : "";
  const price = Number(event.quotaSenzaMagliettaEuro) > 0 ? event.quotaSenzaMagliettaEuro + " €" : "Gratis";
  document.getElementById("noShirtBox").hidden = !noShirt;
  document.getElementById("noShirtPrice").textContent = price;
  form.noShirtOk.required = noShirt;
  form.querySelector("button[type=submit]").textContent = noShirt
    ? "Conferma iscrizione senza maglietta · " + price
    : "Conferma iscrizione";
  formTitle.textContent = event.titolo;
  formStatus.textContent = fmt(event.data) + " · " + (event.luogo || "");
  formStatus.className = "status";
  form.hidden = false;
  passPanel.hidden = true;
  formPanel.hidden = false;
  form.querySelectorAll("input[type=checkbox]").forEach((box) => { box.checked = false; });
  form.paceCategory.value = "";
  form.note.value = "";
  applyAccountToForm();
  formPanel.scrollIntoView({ behavior: "smooth", block: "start" });
}

function showPass(pass) {
  state.pass = pass;
  sessionStorage.setItem("crc-pass", JSON.stringify(pass));
  document.getElementById("passName").textContent = pass.name + " " + pass.surname;
  document.getElementById("passEvent").textContent = pass.eventTitle || "";
  document.getElementById("passWhen").textContent = pass.when || "";
  const seat = document.getElementById("passSeat");
  seat.hidden = !pass.seat;
  seat.textContent = pass.seat || "";
  document.getElementById("passCode").textContent = pass.ticketCode;
  document.getElementById("passPdf").href = "/api/run-club/tickets/" + encodeURIComponent(pass.ticketCode) + "/pdf";
  const areaLink = document.getElementById("passArea");
  const regBtn = document.getElementById("passRegister");
  if (areaLink) {
    areaLink.hidden = !pass.hasAccount;
    areaLink.textContent = "La mia area";
  }
  if (regBtn) {
    regBtn.hidden = Boolean(pass.hasAccount);
  }
  form.hidden = true;
  passPanel.hidden = false;
  formPanel.hidden = false;
  passPanel.scrollIntoView({ behavior: "smooth", block: "start" });
}

eventsEl.addEventListener("click", (event) => {
  const button = event.target.closest("[data-join]");
  if (!button) return;
  const selected = eventById(button.dataset.join);
  if (selected) openForm(selected, button.hasAttribute("data-no-shirt"));
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = new FormData(form);
  const account = state.account;
  const phone = String((account && account.phone) || data.get("phone") || "").replace(/\D/g, "");
  const password = String(data.get("password") || "");
  const noShirt = form.dataset.noShirt === "1";
  const payload = {
    senzaMaglietta: noShirt,
    name: String((account && account.name) || data.get("name") || "").trim(),
    surname: String((account && account.surname) || data.get("surname") || "").trim(),
    phone,
    email: String((account && account.email) || data.get("email") || "").trim(),
    paceCategory: String(data.get("paceCategory") || ""),
    note: String(data.get("note") || "").trim(),
    password: account ? undefined : (password.length >= 8 ? password : undefined),
    partecipanti: 1,
    privacyAccepted: form.privacy.checked,
    rulesAccepted: form.rules.checked,
    fitnessDeclared: form.fitness.checked,
    photoConsent: form.photo.checked
  };
  if (!payload.privacyAccepted || !payload.rulesAccepted || !payload.fitnessDeclared) {
    formStatus.textContent = "Per prenotarti servono informativa privacy, regolamento e dichiarazione di idoneità.";
    formStatus.className = "status error";
    return;
  }
  if (noShirt && !form.noShirtOk.checked) {
    formStatus.textContent = "Conferma di aver capito che questo posto non include la maglietta.";
    formStatus.className = "status error";
    return;
  }
  const button = form.querySelector("button[type=submit]");
  button.disabled = true;
  formStatus.textContent = "Iscrizione in corso…";
  formStatus.className = "status";
  try {
    const res = await fetch("/api/run-club/events/" + form.dataset.eventId + "/register", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify(payload)
    });
    const body = await readBody(res);
    if (!res.ok) throw new Error(body.error || "Iscrizione non riuscita");
    const selected = eventById(form.dataset.eventId);
    if (body.accountToken) {
      localStorage.setItem("crc_runner_token", body.accountToken);
    }
    showPass({
      ticketCode: body.ticketCode,
      name: payload.name,
      surname: payload.surname,
      eventId: Number(form.dataset.eventId),
      eventTitle: selected ? selected.titolo : "",
      when: selected ? fmt(selected.data) : "",
      phone,
      seat: noShirt && selected
        ? "Posto senza maglietta · " + (Number(selected.quotaSenzaMagliettaEuro) > 0 ? selected.quotaSenzaMagliettaEuro + " € al ritrovo" : "Gratis")
        : "",
      hasAccount: Boolean(body.accountToken || state.account)
    });
    form.reset();
    applyAccountToForm();
    loadEvents();
  } catch (err) {
    formStatus.textContent = err.message;
    formStatus.className = "status error";
  } finally {
    button.disabled = false;
  }
});

document.getElementById("cancelPass").addEventListener("click", async () => {
  if (!state.pass) return;
  const yes = window.confirm("Annullare l'iscrizione di " + state.pass.name + "? Il pass non sarà più valido.");
  if (!yes) return;
  const res = await fetch("/api/events/" + state.pass.eventId + "/unregister/" + encodeURIComponent(state.pass.phone), {
    method: "DELETE",
    headers: { "Accept": "application/json" }
  });
  const body = await readBody(res);
  if (!res.ok) {
    formStatus.textContent = body.error || "Annullamento non riuscito";
    formStatus.className = "status error";
    form.hidden = false;
    return;
  }
  sessionStorage.removeItem("crc-pass");
  state.pass = null;
  passPanel.hidden = true;
  formPanel.hidden = true;
  loadEvents();
});

async function loadEvents() {
  eventsEl.innerHTML = "<p class='meta'>Carico le uscite…</p>";
  try {
    const res = await fetch("/api/run-club/events", { headers: { "Accept": "application/json" } });
    if (!res.ok) throw new Error("Impossibile caricare le uscite");
    state.events = await res.json();
    renderEvents();
  } catch (err) {
    eventsEl.innerHTML = "<article class='card'><strong>Le uscite non sono disponibili</strong><p class='meta'>Ricarica la pagina tra poco. Se il problema resta, scrivi a cornersnc@gmail.com.</p></article>";
  }
}

function syncAuthUi() {
  const loggedIn = Boolean(state.account);
  document.querySelectorAll("[data-open-auth]").forEach((el) => {
    el.hidden = loggedIn;
  });
  document.querySelectorAll("[data-auth-guest]").forEach((el) => {
    el.hidden = loggedIn;
  });
  document.querySelectorAll("[data-auth-user]").forEach((el) => {
    el.hidden = !loggedIn;
  });
  const navLogin = document.getElementById("navLoginBtn");
  const navArea = document.getElementById("navAreaBtn");
  const heroLogin = document.getElementById("heroLoginBtn");
  const heroArea = document.getElementById("heroAreaBtn");
  const footerLogin = document.getElementById("footerLoginBtn");
  const passRegister = document.getElementById("passRegister");
  if (navLogin) navLogin.hidden = loggedIn;
  if (navArea) navArea.hidden = !loggedIn;
  if (heroLogin) heroLogin.hidden = loggedIn;
  if (heroArea) heroArea.hidden = !loggedIn;
  if (footerLogin) footerLogin.hidden = loggedIn;
  const footerArea = document.getElementById("footerAreaBtn");
  if (footerArea) footerArea.hidden = !loggedIn;
  if (passRegister) passRegister.hidden = loggedIn;
  applyAccountToForm();
}

async function loadAccount() {
  const token = localStorage.getItem(TOKEN_KEY) || "";
  if (!token) {
    state.account = null;
    syncAuthUi();
    return;
  }
  try {
    const res = await fetch("/api/run-club/me", {
      credentials: "same-origin",
      headers: { Accept: "application/json", "X-Runner-Token": token }
    });
    if (!res.ok) throw new Error("no session");
    state.account = await res.json();
    syncAuthUi();
  } catch (err) {
    localStorage.removeItem(TOKEN_KEY);
    state.account = null;
    syncAuthUi();
  }
}

window.CornerRunClubOnAuth = async function () {
  await loadAccount();
};

const saved = sessionStorage.getItem("crc-pass");
if (saved) {
  try { showPass(JSON.parse(saved)); } catch (e) { sessionStorage.removeItem("crc-pass"); }
}
loadAccount().then(() => {
  loadEvents();
  loadSponsors();
});

async function loadSponsors() {
  const section = document.getElementById("sponsors");
  const list = document.getElementById("sponsorList");
  try {
    const res = await fetch("/api/run-club/sponsors", { headers: { "Accept": "application/json" } });
    if (!res.ok) throw new Error("sponsor");
    const rows = await res.json();
    if (!rows.length) {
      section.hidden = true;
      return;
    }
    list.innerHTML = rows.map((row) => `<a class="partner" href="${esc(row.socialUrl)}" target="_blank" rel="noopener">
      <img src="${esc(row.imageUrl)}" alt="" />
      <strong>${esc(row.name)}</strong>
      <p class="meta">Profilo social</p>
    </a>`).join("");
    section.hidden = false;
  } catch (err) {
    section.hidden = true;
  }
}
