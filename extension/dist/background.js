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
  async function api(path, init) {
    const { apiBase, token } = await loadSettings();
    if (!token) throw new Error("Add a token in the Job desk extension popup.");
    const response = await fetch(`${apiBase}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        ...init?.headers ?? {}
      }
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || `Job desk answered ${response.status}.`);
    return body;
  }
  async function prepareApplication(input) {
    const cached = await chrome.storage.session.get(input.jobUrl);
    const hit = cached[input.jobUrl];
    if (hit?.letter) {
      const profile2 = (await api("/api/v1/profile")).profile;
      return { ...hit, profile: profile2, draftError: null };
    }
    const { apiBase } = await loadSettings();
    let created;
    try {
      created = await api("/api/v1/applications", {
        method: "POST",
        body: JSON.stringify({
          jobUrl: input.jobUrl,
          company: input.company,
          role: input.role,
          source: "extension",
          draft: true
        })
      });
    } catch (error) {
      if (input.adText.trim().length < 40) throw error;
      created = await api("/api/v1/applications", {
        method: "POST",
        body: JSON.stringify({
          jobUrl: input.jobUrl,
          company: input.company,
          role: input.role,
          adText: input.adText,
          source: "extension",
          draft: true
        })
      });
    }
    const applicationId = String(created.id ?? "");
    let draftError = created.draftError ?? null;
    let detail = await api(`/api/v1/applications/${applicationId}`);
    if (!detail.letter?.body && created.duplicate) {
      try {
        await api(`/api/v1/applications/${applicationId}/materials`, { method: "POST" });
        draftError = null;
        detail = await api(`/api/v1/applications/${applicationId}`);
      } catch (error) {
        draftError = error instanceof Error ? error.message : "The letter was not drafted.";
      }
    }
    const letter = detail.letter?.body ?? null;
    if (letter) await chrome.storage.session.set({ [input.jobUrl]: { applicationId, letter } });
    const profile = (await api("/api/v1/profile")).profile;
    return { applicationId, letter, draftError, profile, applicationUrl: `${apiBase}/applications/${applicationId}` };
  }

  // src/background.ts
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type !== "prepare") return;
    prepareApplication(message).then((result) => sendResponse({ ok: true, ...result })).catch((error) => sendResponse({ ok: false, error: error instanceof Error ? error.message : "Could not reach Job desk." }));
    return true;
  });
})();
