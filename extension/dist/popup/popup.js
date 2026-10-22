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
  var statusEl = document.querySelector("#status");
  var form = document.querySelector("form");
  var grantBtn = document.querySelector("#grantSites");
  var fillBtn = document.querySelector("#fillTab");
  function setMessage(text) {
    message.textContent = text;
  }
  async function refreshStatus() {
    const settings = await loadSettings();
    baseInput.value = settings.apiBase || "https://job-desk-ochre.vercel.app";
    tokenInput.value = settings.token;
    const ready = Boolean(settings.apiBase && settings.token);
    statusEl.textContent = ready ? "Configured. Open an apply page (or use Fill this tab now)." : "Not ready \u2014 paste address + token from Job desk Settings, then Save.";
    fillBtn.disabled = !ready;
  }
  refreshStatus();
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const apiBase = baseInput.value.trim().replace(/\/$/, "");
    const token = tokenInput.value.trim();
    let origin = "";
    try {
      origin = new URL(apiBase).origin;
    } catch {
      setMessage("Enter the Job desk address, including https://.");
      return;
    }
    const granted = await chrome.permissions.request({ origins: [`${origin}/*`] });
    if (!granted) {
      setMessage("Job desk needs permission to call that address.");
      return;
    }
    await chrome.storage.local.set({
      apiBase,
      token,
      settings: { autoDetect: true, autoFill: true, includeCoverLetter: true }
    });
    setMessage(token ? "Saved. Go to an apply page \u2014 look for the green bar at the top." : "Saved address. Still need a token.");
    await refreshStatus();
  });
  grantBtn.addEventListener("click", async () => {
    const granted = await chrome.permissions.request({
      origins: ["https://*/*", "http://*/*"]
    });
    setMessage(
      granted ? "OK. Reload the apply tab, then look for the green banner." : "Permission denied. Try known ATS URLs (Greenhouse, Recruitee, \u2026)."
    );
  });
  fillBtn.addEventListener("click", async () => {
    setMessage("Working\u2026");
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !tab.url || tab.url.startsWith("chrome://") || tab.url.startsWith("chrome-extension://")) {
      setMessage("Open a normal job apply page in this window first, then try again.");
      return;
    }
    try {
      const info = await chrome.tabs.sendMessage(tab.id, { action: "get_page_info" });
      if (!info?.isApplicationPage && !(info?.fields?.length > 0)) {
        try {
          await chrome.tabs.sendMessage(tab.id, { action: "open_application_step" });
          await new Promise((r) => setTimeout(r, 1200));
          const again = await chrome.tabs.sendMessage(tab.id, { action: "get_page_info" });
          if (again?.fields?.length > 0) {
            await chrome.tabs.sendMessage(tab.id, { action: "trigger_fill" });
            setMessage("Opened the application step and started fill \u2014 check the page.");
            return;
          }
        } catch {
        }
        setMessage(
          `No apply form on this tab yet. On Ashby: click \u201CApply for this Job\u201D (URL should end with /application), wait for name/email fields, then retry.`
        );
        return;
      }
      await chrome.tabs.sendMessage(tab.id, { action: "trigger_fill" });
      setMessage("Fill started on this tab \u2014 check the page (fields should populate in a few seconds).");
    } catch {
      setMessage(
        "Extension script is not running on this tab. Reload the page (or click Allow on all websites), then try again."
      );
    }
  });
})();
