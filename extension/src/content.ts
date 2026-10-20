import { fillApplication, splitName, type FillData } from "./fill";
import { readJob } from "./readJob";

type PrepareResult =
  | { ok: true; profile: { name: string; email: string; phone: string; linkedin: string; github: string; website: string; location: string }; letter: string | null; draftError: string | null; applicationUrl: string }
  | { ok: false; error: string };

function panel() {
  const existing = document.getElementById("job-desk-panel");
  if (existing) return existing;
  const host = document.createElement("div");
  host.id = "job-desk-panel";
  host.style.position = "fixed";
  host.style.right = "16px";
  host.style.bottom = "16px";
  host.style.zIndex = "2147483646";
  host.style.width = "280px";
  const shadow = host.attachShadow({ mode: "open" });
  shadow.innerHTML = `
    <style>
      .card { font: 13px/1.4 system-ui, sans-serif; color: #1c1917; background: #f6f4ef; border: 1px solid #d6d3d1; border-radius: 12px; padding: 12px; box-shadow: none; }
      button { width: 100%; border: 0; border-radius: 8px; background: #1f4d3a; color: white; padding: 8px 10px; font: inherit; cursor: pointer; }
      button:disabled { opacity: 0.6; }
      h2 { margin: 0 0 8px; font-size: 13px; }
      p, li { margin: 6px 0 0; color: #44403c; }
      a { color: #1f4d3a; }
      ul { margin: 6px 0 0; padding-left: 16px; }
    </style>
    <div class="card">
      <h2>Job desk</h2>
      <button type="button" id="fill">Fill this application</button>
      <div id="status"></div>
    </div>
  `;
  document.documentElement.appendChild(host);
  shadow.getElementById("fill")?.addEventListener("click", () => void fill(shadow));
  return host;
}

async function fill(shadow: ShadowRoot) {
  const button = shadow.getElementById("fill") as HTMLButtonElement | null;
  const status = shadow.getElementById("status");
  if (!button || !status) return;
  button.disabled = true;
  status.textContent = "Reading the posting…";
  const job = readJob(document, location.hostname);
  const response = (await chrome.runtime.sendMessage({
    type: "prepare",
    jobUrl: location.href.split("#")[0],
    company: job.company,
    role: job.role,
    adText: job.adText,
  })) as PrepareResult;
  button.disabled = false;
  if (!response?.ok) {
    status.textContent = response?.error || "Could not reach Job desk.";
    return;
  }
  const name = splitName(response.profile.name);
  const data: FillData = {
    ...name,
    email: response.profile.email,
    phone: response.profile.phone,
    linkedin: response.profile.linkedin,
    github: response.profile.github,
    website: response.profile.website,
    location: response.profile.location,
    coverLetter: response.letter ?? "",
  };
  const result = fillApplication(document, data);
  const items = [
    ...result.filled.map((item) => `Filled ${item}`),
    ...result.skipped,
    response.draftError && !response.letter ? response.draftError : "",
  ].filter(Boolean);
  status.innerHTML = `<ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul><p><a href="${escapeHtml(response.applicationUrl)}" target="_blank" rel="noreferrer">Open in Job desk</a></p><p>Review the form, then use the site’s own submit button.</p>`;
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);
}

panel();
