chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "fill-job",
    title: "Fill this application",
    contexts: ["page"],
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === "fill-job" && tab?.id) {
    chrome.tabs.sendMessage(tab.id, { action: "trigger_fill" }).catch(() => {});
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.action === "generate_content") {
    fill(message.payload, sender)
      .then(sendResponse)
      .catch((error) => sendResponse({ error: error instanceof Error ? error.message : "Could not reach Job desk." }));
    return true;
  }
  if (message?.action === "mark_applied") {
    markApplied(message.jobUrl)
      .then(sendResponse)
      .catch(() => sendResponse({ ok: false }));
    return true;
  }
});

async function loadSettings() {
  const stored = await chrome.storage.local.get(["apiBase", "token"]);
  return {
    apiBase: String(stored.apiBase || "http://localhost:3200").replace(/\/$/, ""),
    token: String(stored.token || ""),
  };
}

async function fill(payload, sender) {
  const { apiBase, token } = await loadSettings();
  if (!token) return { error: "Add a token in the Job desk extension popup." };
  const jobUrl = String(sender.tab?.url || "").split("#")[0];
  const response = await fetch(`${apiBase}/api/v1/fill`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      jobUrl,
      jobData: payload?.jobData || {},
      fieldsToFill: payload?.fieldsToFill || [],
    }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) return { error: body.error || `Job desk answered ${response.status}.` };
  if (body.applicationId) {
    await chrome.storage.session.set({
      [`jobdesk:${jobUrl}`]: { applicationId: body.applicationId, applicationUrl: body.applicationUrl },
    });
  }
  return {
    success: true,
    content: body.content || {},
    resume: body.resume || null,
    warning: body.warning || "",
    applicationId: body.applicationId || null,
    applicationUrl: body.applicationUrl || null,
  };
}

async function markApplied(jobUrl) {
  const { apiBase, token } = await loadSettings();
  if (!token || !jobUrl) return { ok: false };
  const cached = await chrome.storage.session.get(`jobdesk:${jobUrl}`);
  const hit = cached[`jobdesk:${jobUrl}`];
  const response = await fetch(`${apiBase}/api/v1/applications/applied`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      jobUrl,
      applicationId: hit?.applicationId || undefined,
    }),
  });
  return { ok: response.ok };
}
