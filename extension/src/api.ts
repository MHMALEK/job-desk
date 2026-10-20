export type Profile = {
  name: string;
  email: string;
  phone: string;
  linkedin: string;
  github: string;
  website: string;
  location: string;
};

export type Settings = {
  apiBase: string;
  token: string;
};

export async function loadSettings(): Promise<Settings> {
  const stored = await chrome.storage.local.get(["apiBase", "token"]);
  return {
    apiBase: String(stored.apiBase ?? "http://localhost:3200").replace(/\/$/, ""),
    token: String(stored.token ?? ""),
  };
}

async function api(path: string, init?: RequestInit) {
  const { apiBase, token } = await loadSettings();
  if (!token) throw new Error("Add a token in the Job desk extension popup.");
  const response = await fetch(`${apiBase}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const body = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) throw new Error(body.error || `Job desk answered ${response.status}.`);
  return body as Record<string, unknown>;
}

export async function prepareApplication(input: { jobUrl: string; company: string; role: string; adText: string }) {
  const cached = await chrome.storage.session.get(input.jobUrl);
  const hit = cached[input.jobUrl] as { applicationId: string; letter: string | null } | undefined;
  if (hit?.letter) {
    const profile = (await api("/api/v1/profile")).profile as Profile;
    return { ...hit, profile, draftError: null as string | null };
  }

  const { apiBase } = await loadSettings();
  let created: Record<string, unknown>;
  try {
    created = await api("/api/v1/applications", {
      method: "POST",
      body: JSON.stringify({
        jobUrl: input.jobUrl,
        company: input.company,
        role: input.role,
        source: "extension",
        draft: true,
      }),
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
        draft: true,
      }),
    });
  }

  const applicationId = String(created.id ?? "");
  let draftError = (created.draftError as string | null) ?? null;
  let detail = (await api(`/api/v1/applications/${applicationId}`)) as { letter?: { body?: string } | null };
  if (!detail.letter?.body && created.duplicate) {
    try {
      await api(`/api/v1/applications/${applicationId}/materials`, { method: "POST" });
      draftError = null;
      detail = (await api(`/api/v1/applications/${applicationId}`)) as typeof detail;
    } catch (error) {
      draftError = error instanceof Error ? error.message : "The letter was not drafted.";
    }
  }
  const letter = detail.letter?.body ?? null;
  if (letter) await chrome.storage.session.set({ [input.jobUrl]: { applicationId, letter } });
  const profile = (await api("/api/v1/profile")).profile as Profile;
  return { applicationId, letter, draftError, profile, applicationUrl: `${apiBase}/applications/${applicationId}` };
}
