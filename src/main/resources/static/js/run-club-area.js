const TOKEN_KEY = "crc_runner_token";
const authPanel = document.getElementById("authPanel");
const homePanel = document.getElementById("homePanel");
const logoutBtn = document.getElementById("logoutBtn");
const loginForm = document.getElementById("loginForm");
const registerForm = document.getElementById("registerForm");
const runsEl = document.getElementById("runs");
let token = localStorage.getItem(TOKEN_KEY) || "";
let account = null;
let googleClientId = null;

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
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

function saveToken(value) {
  token = value || "";
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function api(url, options = {}) {
  const headers = {
    Accept: "application/json",
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...(options.headers || {})
  };
  if (token) headers["X-Runner-Token"] = token;
  const res = await fetch(url, {
    credentials: "same-origin",
    ...options,
    headers
  });
  const body = await readBody(res);
  if (!res.ok) throw new Error(body.error || "Operazione non riuscita");
  return body;
}

function showAuth() {
  authPanel.hidden = false;
  homePanel.hidden = true;
  logoutBtn.hidden = true;
  const nav = document.getElementById("navAreaLink");
  if (nav) nav.hidden = false;
}

function splitFullName(value) {
  const parts = String(value || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return { name: "", surname: "" };
  if (parts.length === 1) return { name: parts[0], surname: parts[0] };
  return { name: parts[0], surname: parts.slice(1).join(" ") };
}

function showHome() {
  authPanel.hidden = true;
  homePanel.hidden = false;
  logoutBtn.hidden = false;
  const nav = document.getElementById("navAreaLink");
  if (nav) nav.hidden = true;
  const fullName = ((account.name || "") + " " + (account.surname || "")).trim();
  document.getElementById("helloName").textContent = fullName || "Runner";
  document.getElementById("helloEmail").textContent = account.email || "";
  document.getElementById("profFullName").value = fullName;
  document.getElementById("profPhone").value = account.phone || "";
  document.getElementById("profEmail").value = account.email || "";
  document.getElementById("profPassword").value = "";
}

document.querySelectorAll(".auth-tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".auth-tab").forEach((el) => el.classList.remove("active"));
    tab.classList.add("active");
    const register = tab.dataset.mode === "register";
    loginForm.hidden = register;
    registerForm.hidden = !register;
  });
});

function paymentLabel(status) {
  if (status === "PAID") return "Pagato";
  if (status === "FREE") return "Gratis";
  return "Da pagare al ritrovo";
}

function renderRuns(rows) {
  if (!rows.length) {
    runsEl.innerHTML = "<p class='meta'>Non hai ancora iscrizioni. Prenota un'uscita dal sito Run Club.</p>";
    return;
  }
  runsEl.innerHTML = rows.map((row) => {
    const event = row.event || {};
    const bits = [
      fmt(event.data),
      event.luogo,
      event.distanza,
      event.ritmo,
      row.paceCategory,
      paymentLabel(row.paymentStatus)
    ].filter(Boolean);
    const cancelled = event.annullata ? "<span class='badge full'>Annullata</span>" : "";
    const checked = row.checkedInAt ? "<span class='badge ok'>Presente</span>" : "";
    return `<article class="run-card">
      <div>
        <h3>${esc(event.titolo || "Uscita")}</h3>
        <p class="meta">${esc(bits.join(" · "))}</p>
        ${event.descrizione ? `<p>${esc(event.descrizione)}</p>` : ""}
        ${cancelled}${checked}
        <div class="row-actions" style="margin-top:10px;">
          <a class="btn" href="/api/run-club/me/runs/${row.id}/pdf" data-pdf="${row.id}">Scarica PDF</a>
        </div>
      </div>
      <div class="qr-box">
        ${row.ticketCode
          ? `<img alt="QR del pass" data-qr-id="${row.id}" /><code>${esc(row.ticketCode)}</code>`
          : "<p class='meta'>Pass non disponibile</p>"}
      </div>
    </article>`;
  }).join("");
  runsEl.querySelectorAll("[data-qr-id]").forEach(async (img) => {
    try {
      const res = await fetch("/api/run-club/me/runs/" + img.dataset.qrId + "/qr.png", {
        credentials: "same-origin",
        headers: token ? { "X-Runner-Token": token } : {}
      });
      if (!res.ok) return;
      const blob = await res.blob();
      img.src = URL.createObjectURL(blob);
    } catch (e) { /* ignore */ }
  });
}

async function loadMe() {
  account = await api("/api/run-club/me");
  showHome();
  const rows = await api("/api/run-club/me/runs");
  renderRuns(rows);
}

async function afterAuth(body) {
  if (body.token) saveToken(body.token);
  account = body.account;
  await loadMe();
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const status = document.getElementById("loginStatus");
  status.textContent = "Accesso…";
  status.className = "status";
  try {
    const body = await api("/api/run-club/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email: document.getElementById("loginEmail").value.trim(),
        password: document.getElementById("loginPassword").value
      })
    });
    await afterAuth(body);
  } catch (err) {
    status.textContent = err.message;
    status.className = "status error";
  }
});

registerForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const status = document.getElementById("regStatus");
  status.textContent = "Creazione account…";
  status.className = "status";
  const names = splitFullName(document.getElementById("regFullName").value);
  if (!names.name || !names.surname) {
    status.textContent = "Inserisci nome e cognome.";
    status.className = "status error";
    return;
  }
  try {
    const body = await api("/api/run-club/auth/register", {
      method: "POST",
      body: JSON.stringify({
        name: names.name,
        surname: names.surname,
        email: document.getElementById("regEmail").value.trim(),
        phone: document.getElementById("regPhone").value.trim(),
        password: document.getElementById("regPassword").value
      })
    });
    await afterAuth(body);
  } catch (err) {
    status.textContent = err.message;
    status.className = "status error";
  }
});

document.getElementById("profileForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const status = document.getElementById("profStatus");
  status.textContent = "Salvataggio…";
  status.className = "status";
  const names = splitFullName(document.getElementById("profFullName").value);
  if (!names.name || !names.surname) {
    status.textContent = "Inserisci nome e cognome.";
    status.className = "status error";
    return;
  }
  try {
    account = await api("/api/run-club/me", {
      method: "PUT",
      body: JSON.stringify({
        name: names.name,
        surname: names.surname,
        phone: document.getElementById("profPhone").value.trim(),
        password: document.getElementById("profPassword").value
      })
    });
    status.textContent = "Profilo aggiornato.";
    status.className = "status ok";
    showHome();
  } catch (err) {
    status.textContent = err.message;
    status.className = "status error";
  }
});

logoutBtn.addEventListener("click", async () => {
  try { await api("/api/run-club/auth/logout", { method: "POST", body: "{}" }); } catch (e) { /* ignore */ }
  saveToken("");
  account = null;
  showAuth();
});

runsEl.addEventListener("click", async (event) => {
  const link = event.target.closest("[data-pdf]");
  if (!link) return;
  event.preventDefault();
  try {
    const res = await fetch("/api/run-club/me/runs/" + link.dataset.pdf + "/pdf", {
      credentials: "same-origin",
      headers: token ? { "X-Runner-Token": token } : {}
    });
    if (!res.ok) {
      const body = await readBody(res);
      throw new Error(body.error || "PDF non disponibile");
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "corner-run-club-" + link.dataset.pdf + ".pdf";
    a.click();
    URL.revokeObjectURL(url);
  } catch (err) {
    alert(err.message);
  }
});

async function setupGoogle() {
  const providers = await api("/api/run-club/auth/providers");
  googleClientId = providers.googleClientId;
  if (!providers.google || !googleClientId) return;
  document.getElementById("googleBox").hidden = false;
  const render = () => {
    if (!window.google || !google.accounts || !google.accounts.id) {
      setTimeout(render, 200);
      return;
    }
    google.accounts.id.initialize({
      client_id: googleClientId,
      callback: async (response) => {
        try {
          const body = await api("/api/run-club/auth/google", {
            method: "POST",
            body: JSON.stringify({ credential: response.credential })
          });
          await afterAuth(body);
        } catch (err) {
          document.getElementById("loginStatus").textContent = err.message;
          document.getElementById("loginStatus").className = "status error";
        }
      }
    });
    google.accounts.id.renderButton(document.getElementById("googleButton"), {
      theme: "outline",
      size: "large",
      text: "continue_with",
      shape: "pill",
      width: 280
    });
  };
  render();
}

(async function boot() {
  try {
    await setupGoogle();
  } catch (e) { /* ignore */ }
  if (!token) {
    showAuth();
    return;
  }
  try {
    await loadMe();
  } catch (err) {
    saveToken("");
    showAuth();
  }
})();
