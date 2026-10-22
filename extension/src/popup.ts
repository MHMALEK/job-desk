import { loadSettings } from "./api";

const baseInput = document.querySelector("#apiBase") as HTMLInputElement;
const tokenInput = document.querySelector("#token") as HTMLInputElement;
const message = document.querySelector("#message") as HTMLParagraphElement;
const statusEl = document.querySelector("#status") as HTMLParagraphElement;
const form = document.querySelector("form") as HTMLFormElement;
const grantBtn = document.querySelector("#grantSites") as HTMLButtonElement;
const fillBtn = document.querySelector("#fillTab") as HTMLButtonElement;

function setMessage(text: string) {
  message.textContent = text;
}

async function refreshStatus() {
  const settings = await loadSettings();
  baseInput.value = settings.apiBase || "https://job-desk-ochre.vercel.app";
  tokenInput.value = settings.token;
  const ready = Boolean(settings.apiBase && settings.token);
  statusEl.textContent = ready
    ? "Configured. Open an apply page (or use Fill this tab now)."
    : "Not ready — paste address + token from Job desk Settings, then Save.";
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
    settings: { autoDetect: true, autoFill: true, includeCoverLetter: true },
  });
  setMessage(token ? "Saved. Go to an apply page — look for the green bar at the top." : "Saved address. Still need a token.");
  await refreshStatus();
});

grantBtn.addEventListener("click", async () => {
  const granted = await chrome.permissions.request({
    origins: ["https://*/*", "http://*/*"],
  });
  setMessage(
    granted
      ? "OK. Reload the apply tab, then look for the green banner."
      : "Permission denied. Try known ATS URLs (Greenhouse, Recruitee, …).",
  );
});

fillBtn.addEventListener("click", async () => {
  setMessage("Working…");
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url || tab.url.startsWith("chrome://") || tab.url.startsWith("chrome-extension://")) {
    setMessage("Open a normal job apply page in this window first, then try again.");
    return;
  }
  try {
    const info = await chrome.tabs.sendMessage(tab.id, { action: "get_page_info" });
    if (!info?.isApplicationPage && !(info?.fields?.length > 0)) {
      // Ask content script to open Application step (Ashby Overview → Apply).
      try {
        await chrome.tabs.sendMessage(tab.id, { action: "open_application_step" });
        await new Promise((r) => setTimeout(r, 1200));
        const again = await chrome.tabs.sendMessage(tab.id, { action: "get_page_info" });
        if (again?.fields?.length > 0) {
          await chrome.tabs.sendMessage(tab.id, { action: "trigger_fill" });
          setMessage("Opened the application step and started fill — check the page.");
          return;
        }
      } catch {
        /* fall through */
      }
      setMessage(
        `No apply form on this tab yet. On Ashby: click “Apply for this Job” (URL should end with /application), wait for name/email fields, then retry.`,
      );
      return;
    }
    await chrome.tabs.sendMessage(tab.id, { action: "trigger_fill" });
    setMessage("Fill started on this tab — check the page (fields should populate in a few seconds).");
  } catch {
    setMessage(
      "Extension script is not running on this tab. Reload the page (or click Allow on all websites), then try again.",
    );
  }
});
