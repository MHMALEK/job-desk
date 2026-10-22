import { loadSettings } from "./api";

const baseInput = document.querySelector("#apiBase") as HTMLInputElement;
const tokenInput = document.querySelector("#token") as HTMLInputElement;
const message = document.querySelector("#message") as HTMLParagraphElement;
const form = document.querySelector("form") as HTMLFormElement;
const grantBtn = document.querySelector("#grantSites") as HTMLButtonElement;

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
    settings: { autoDetect: true, autoFill: true, includeCoverLetter: true },
  });
  message.textContent = token ? "Saved." : "Saved the address. Add a token from Job desk Settings.";
});

grantBtn.addEventListener("click", async () => {
  const granted = await chrome.permissions.request({
    origins: ["https://*/*", "http://*/*"],
  });
  message.textContent = granted
    ? "OK — reload any open apply tab. Job desk will show a banner when it finds an application form."
    : "Permission denied. Known ATS sites still work.";
});
