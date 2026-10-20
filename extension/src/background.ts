import { prepareApplication } from "./api";

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== "prepare") return;
  prepareApplication(message)
    .then((result) => sendResponse({ ok: true, ...result }))
    .catch((error: unknown) => sendResponse({ ok: false, error: error instanceof Error ? error.message : "Could not reach Job desk." }));
  return true;
});
