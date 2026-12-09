(function () {
  const TOKEN_KEY = "crc_runner_token";
  const AREA_URL = "run-club-area.html";

  function splitFullName(value) {
    const parts = String(value || "").trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return { name: "", surname: "" };
    if (parts.length === 1) return { name: parts[0], surname: parts[0] };
    return { name: parts[0], surname: parts.slice(1).join(" ") };
  }

  async function readBody(res) {
    const text = await res.text();
    if (!text) return {};
    try { return JSON.parse(text); } catch (e) { return { error: text.slice(0, 180) }; }
  }

  async function api(url, options = {}) {
    const headers = {
      Accept: "application/json",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {})
    };
    const res = await fetch(url, { credentials: "same-origin", ...options, headers });
    const body = await readBody(res);
    if (!res.ok) throw new Error(body.error || "Operazione non riuscita");
    return body;
  }

  function ensurePanel() {
    let root = document.getElementById("authOverlay");
    if (root) return root;
    root = document.createElement("div");
    root.id = "authOverlay";
    root.className = "auth-overlay hidden";
    root.innerHTML = `
      <div class="auth-panel" role="dialog" aria-modal="true" aria-labelledby="authTitle">
        <button type="button" class="auth-close" id="authClose" aria-label="Chiudi">×</button>
        <p class="kicker">Corner Run Club</p>
        <h2 id="authTitle">Login</h2>
        <p class="meta">Accedi o registrati. Resta sulla home: l'area con storico, QR e PDF la apri quando vuoi.</p>
        <div class="auth-tabs">
          <button type="button" class="auth-tab active" data-mode="login">Accedi</button>
          <button type="button" class="auth-tab" data-mode="register">Registrati</button>
        </div>
        <label class="check auth-privacy" id="panelPrivacyWrap" hidden>
          <input type="checkbox" id="panelPrivacyAccepted" />
          <span>Ho letto e accetto l'<a href="privacy.html" target="_blank" rel="noopener">informativa privacy</a> e il <a href="regolamento-run-club.html" target="_blank" rel="noopener">regolamento</a> per creare l'account.</span>
        </label>
        <div id="panelGoogleBox" class="google-box google-top hidden">
          <div id="panelGoogleButton"></div>
          <p class="meta" id="panelGoogleLabel">Accedi con Google</p>
        </div>
        <p class="auth-or" id="panelOrLabel">oppure con email</p>
        <form id="panelLoginForm" class="simple-form">
          <label for="panelLoginEmail">Email</label>
          <input id="panelLoginEmail" type="email" required autocomplete="email" />
          <label for="panelLoginPassword">Password</label>
          <input id="panelLoginPassword" type="password" required minlength="8" autocomplete="current-password" />
          <p id="panelLoginStatus" class="status" role="status"></p>
          <button class="btn" type="submit">Accedi</button>
        </form>
        <form id="panelRegisterForm" class="simple-form hidden">
          <label for="panelRegFullName">Nome e cognome</label>
          <input id="panelRegFullName" required maxlength="160" autocomplete="name" placeholder="Mario Rossi" />
          <label for="panelRegPhone">Numero di telefono</label>
          <input id="panelRegPhone" required inputmode="numeric" autocomplete="tel" placeholder="3331234567" />
          <label for="panelRegEmail">Email</label>
          <input id="panelRegEmail" type="email" required maxlength="180" autocomplete="email" />
          <label for="panelRegPassword">Password</label>
          <input id="panelRegPassword" type="password" required minlength="8" autocomplete="new-password" />
          <p id="panelRegStatus" class="status" role="status"></p>
          <button class="btn" type="submit">Registrati</button>
        </form>
      </div>`;
    document.body.appendChild(root);
    wire(root);
    return root;
  }

  function currentMode() {
    const registerTab = document.querySelector("#authOverlay .auth-tab[data-mode='register']");
    return registerTab && registerTab.classList.contains("active") ? "register" : "login";
  }

  function setFormEnabled(form, enabled) {
    form.classList.toggle("hidden", !enabled);
    form.hidden = !enabled;
    form.querySelectorAll("input, button").forEach((el) => {
      el.disabled = !enabled;
    });
  }

  function privacyAccepted() {
    const box = document.getElementById("panelPrivacyAccepted");
    return Boolean(box && box.checked);
  }

  function syncGoogleGate() {
    const box = document.getElementById("panelGoogleBox");
    if (!box || box.classList.contains("hidden") || box.hidden) return;
    const register = currentMode() === "register";
    box.classList.toggle("google-blocked", register && !privacyAccepted());
  }

  function setMode(mode) {
    const login = mode !== "register";
    document.querySelectorAll("#authOverlay .auth-tab").forEach((tab) => {
      tab.classList.toggle("active", tab.dataset.mode === (login ? "login" : "register"));
    });
    setFormEnabled(document.getElementById("panelLoginForm"), login);
    setFormEnabled(document.getElementById("panelRegisterForm"), !login);
    const privacyWrap = document.getElementById("panelPrivacyWrap");
    if (privacyWrap) privacyWrap.hidden = login;
    document.getElementById("authTitle").textContent = login ? "Login · Accedi" : "Registrati";
    const label = document.getElementById("panelGoogleLabel");
    if (label) label.textContent = login ? "Accedi con Google" : "Registrati con Google";
    const orLabel = document.getElementById("panelOrLabel");
    if (orLabel) orLabel.textContent = login ? "oppure con email e password" : "oppure completa i tuoi dati";
    syncGoogleGate();
  }

  function openPanel(mode) {
    const root = ensurePanel();
    root.classList.remove("hidden");
    document.body.classList.add("auth-open");
    setMode(mode || "login");
    setupGoogle();
  }

  function closePanel() {
    const root = document.getElementById("authOverlay");
    if (!root) return;
    root.classList.add("hidden");
    document.body.classList.remove("auth-open");
  }

  function afterAuth(token) {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    closePanel();
    if (typeof window.CornerRunClubOnAuth === "function") {
      Promise.resolve(window.CornerRunClubOnAuth(token)).catch(() => {});
      return;
    }
    if (/run-club-area\.html(?:$|\?)/.test(location.pathname + location.search)) {
      window.location.href = AREA_URL;
    }
  }

  function showAuthError(message, preferRegister) {
    if (preferRegister) setMode("register");
    else setMode(currentMode());
    const status = document.getElementById(preferRegister || currentMode() === "register"
      ? "panelRegStatus"
      : "panelLoginStatus");
    if (status) {
      status.textContent = message;
      status.className = "status error";
    }
  }

  function wire(root) {
    root.addEventListener("click", (event) => {
      if (event.target === root) closePanel();
    });
    root.querySelector("#authClose").addEventListener("click", closePanel);
    root.querySelectorAll(".auth-tab").forEach((tab) => {
      tab.addEventListener("click", () => setMode(tab.dataset.mode));
    });
    const privacyBox = root.querySelector("#panelPrivacyAccepted");
    if (privacyBox) privacyBox.addEventListener("change", syncGoogleGate);

    root.querySelector("#panelLoginForm").addEventListener("submit", async (event) => {
      event.preventDefault();
      const status = document.getElementById("panelLoginStatus");
      status.textContent = "Accesso…";
      status.className = "status";
      try {
        const body = await api("/api/run-club/auth/login", {
          method: "POST",
          body: JSON.stringify({
            email: document.getElementById("panelLoginEmail").value.trim(),
            password: document.getElementById("panelLoginPassword").value
          })
        });
        afterAuth(body.token);
      } catch (err) {
        status.textContent = err.message;
        status.className = "status error";
      }
    });

    root.querySelector("#panelRegisterForm").addEventListener("submit", async (event) => {
      event.preventDefault();
      const status = document.getElementById("panelRegStatus");
      status.textContent = "Registrazione…";
      status.className = "status";
      if (!privacyAccepted()) {
        status.textContent = "Accetta informativa privacy e regolamento.";
        status.className = "status error";
        return;
      }
      const names = splitFullName(document.getElementById("panelRegFullName").value);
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
            email: document.getElementById("panelRegEmail").value.trim(),
            phone: document.getElementById("panelRegPhone").value.trim(),
            password: document.getElementById("panelRegPassword").value,
            privacyAccepted: true
          })
        });
        afterAuth(body.token);
      } catch (err) {
        status.textContent = err.message;
        status.className = "status error";
      }
    });
  }

  let googleReady = false;
  async function setupGoogle() {
    if (googleReady) {
      syncGoogleGate();
      return;
    }
    try {
      const providers = await api("/api/run-club/auth/providers");
      if (!providers.google || !providers.googleClientId) return;
      document.getElementById("panelGoogleBox").classList.remove("hidden");
      syncGoogleGate();
      const render = () => {
        if (!window.google || !google.accounts || !google.accounts.id) {
          setTimeout(render, 200);
          return;
        }
        google.accounts.id.initialize({
          client_id: providers.googleClientId,
          callback: async (response) => {
            const registerMode = currentMode() === "register";
            const accepted = privacyAccepted();
            try {
              if (registerMode && !accepted) {
                showAuthError("Spunta privacy e regolamento prima di continuare con Google.", true);
                syncGoogleGate();
                return;
              }
              const body = await api("/api/run-club/auth/google", {
                method: "POST",
                body: JSON.stringify({
                  credential: response.credential,
                  privacyAccepted: accepted || undefined
                })
              });
              afterAuth(body.token);
            } catch (err) {
              const msg = err.message || "Accesso Google non riuscito";
              if (/privacy/i.test(msg)) {
                showAuthError(msg + " Spunta la casella e riprova con Google.", true);
                syncGoogleGate();
                return;
              }
              showAuthError(msg, registerMode);
            }
          }
        });
        const host = document.getElementById("panelGoogleButton");
        host.innerHTML = "";
        google.accounts.id.renderButton(host, {
          theme: "outline",
          size: "large",
          text: "continue_with",
          shape: "pill",
          width: 280
        });
        googleReady = true;
        syncGoogleGate();
      };
      render();
    } catch (e) { /* ignore */ }
  }

  function bindTriggers() {
    document.querySelectorAll("[data-open-auth]").forEach((el) => {
      el.addEventListener("click", (event) => {
        event.preventDefault();
        openPanel(el.dataset.openAuth || "login");
      });
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    bindTriggers();
    const params = new URLSearchParams(location.search);
    if (params.get("login") === "1" || location.hash === "#login") {
      openPanel(params.get("mode") === "register" ? "register" : "login");
    }
  });

  window.CornerRunClubAuth = { open: openPanel, close: closePanel };
})();
