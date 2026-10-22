"use strict";
(() => {
  // src/api.ts
  async function loadSettings() {
    const stored = await chrome.storage.local.get(["apiBase", "token"]);
    return {
      apiBase: String(stored.apiBase ?? "http://localhost:3200").replace(/\/$/, ""),
      token: String(stored.token ?? "")
    };
  }

  // src/popup.ts
  var baseInput = document.querySelector("#apiBase");
  var tokenInput = document.querySelector("#token");
  var message = document.querySelector("#message");
  var form = document.querySelector("form");
  var grantBtn = document.querySelector("#grantSites");
  loadSettings().then((settings) => {
    baseInput.value = settings.apiBase || "https://job-desk-ochre.vercel.app";
    tokenInput.value = settings.token;
  });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const apiBase = baseInput.value.trim().replace(/\/$/, "");
    const token = tokenInput.value.trim();
    let origin = "";
    try {
      origin = new URL(apiBase).origin;
    } catch {
      message.textContent = "Enter the Job desk address, including http://.";
      return;
    }
    const granted = await chrome.permissions.request({ origins: [`${origin}/*`] });
    if (!granted) {
      message.textContent = "Job desk needs permission to call that address.";
      return;
    }
    await chrome.storage.local.set({
      apiBase,
      token,
      settings: { autoDetect: true, autoFill: true, includeCoverLetter: true }
    });
    message.textContent = token ? "Saved." : "Saved the address. Add a token from Job desk Settings.";
  });
  grantBtn.addEventListener("click", async () => {
    const granted = await chrome.permissions.request({
      origins: ["https://*/*", "http://*/*"]
    });
    message.textContent = granted ? "OK \u2014 reload any open apply tab. Job desk will show a banner when it finds an application form." : "Permission denied. Known ATS sites still work.";
  });
})();
