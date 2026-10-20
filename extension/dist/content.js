"use strict";
(() => {
  // src/fill.ts
  var ORDER = [
    { kind: "firstName", label: "First name", test: /first[\s_-]*name|given[\s_-]*name|autocomplete:\s*given-name/ },
    { kind: "lastName", label: "Last name", test: /last[\s_-]*name|family[\s_-]*name|surname|autocomplete:\s*family-name/ },
    { kind: "fullName", label: "Name", test: /(^|[^a-z])name([^a-z]|$)|full[\s_-]*name|your name|autocomplete:\s*name/ },
    { kind: "email", label: "Email", test: /e-?mail|autocomplete:\s*email/ },
    { kind: "phone", label: "Phone", test: /phone|mobile|autocomplete:\s*tel/ },
    { kind: "linkedin", label: "LinkedIn", test: /linkedin/ },
    { kind: "github", label: "GitHub", test: /github/ },
    { kind: "website", label: "Website", test: /website|portfolio|personal site|autocomplete:\s*url/ },
    { kind: "location", label: "Location", test: /location|city|autocomplete:\s*address-level2/ },
    { kind: "coverLetter", label: "Cover letter", test: /cover[\s_-]*letter|motivation|additional information|comments/ }
  ];
  function cssEscape(value) {
    if (typeof CSS !== "undefined" && typeof CSS.escape === "function") return CSS.escape(value);
    return value.replace(/[^a-zA-Z0-9_-]/g, (char) => `\\${char}`);
  }
  function describe(el) {
    const id = el.id;
    let label = "";
    if (id) label = el.ownerDocument.querySelector(`label[for="${cssEscape(id)}"]`)?.textContent ?? "";
    if (!label) label = el.closest("label")?.textContent ?? "";
    const bits = [label, el.getAttribute("aria-label") ?? "", el.getAttribute("placeholder") ?? "", el.id, el.getAttribute("name") ?? ""];
    const auto = el.getAttribute("autocomplete");
    if (auto) bits.push(`autocomplete: ${auto}`);
    return bits.join(" ").replace(/\s+/g, " ").trim().toLowerCase();
  }
  function exclude(kind, text2) {
    if (kind === "fullName" && /company|employer|username|file name/.test(text2)) return true;
    if (kind === "website" && /linkedin|github/.test(text2)) return true;
    return false;
  }
  function visible(el) {
    if (el.tagName === "INPUT") {
      const type = (el.getAttribute("type") || "text").toLowerCase();
      if (["hidden", "submit", "button", "checkbox", "radio", "file", "password"].includes(type)) return false;
    }
    return !el.disabled;
  }
  function setControlValue(el, value) {
    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")?.set;
    if (setter) setter.call(el, value);
    else el.value = value;
    const ViewEvent = el.ownerDocument.defaultView?.Event;
    if (!ViewEvent) return;
    el.dispatchEvent(new ViewEvent("input", { bubbles: true }));
    el.dispatchEvent(new ViewEvent("change", { bubbles: true }));
  }
  function fillApplication(root, data) {
    const filled = [];
    const skipped = [];
    const used = /* @__PURE__ */ new Set();
    const controls = [...root.querySelectorAll("input, textarea")].filter((node) => visible(node));
    let usedFirstName = false;
    for (const rule of ORDER) {
      const value = data[rule.kind].trim();
      if (!value) continue;
      if (rule.kind === "fullName" && usedFirstName) continue;
      const field = rule.kind === "coverLetter" ? controls.find((el) => !used.has(el) && /cover[\s_-]*letter|motivation/.test(describe(el))) ?? controls.find((el) => !used.has(el) && /\badditional information\b|\bcomments\b/.test(describe(el))) : controls.find((el) => !used.has(el) && rule.test.test(describe(el)) && !exclude(rule.kind, describe(el)));
      if (!field) continue;
      setControlValue(field, value);
      used.add(field);
      if (rule.kind === "firstName") usedFirstName = true;
      filled.push(rule.label);
    }
    const files = [...root.querySelectorAll('input[type="file"]')];
    if (files.some((file) => /resume|cv|curriculum/i.test(describe(file)))) {
      skipped.push("Resume file: attach it yourself");
    }
    for (const el of controls) {
      if (used.has(el)) continue;
      const required = el.required || el.hasAttribute("required") || el.getAttribute("aria-required") === "true";
      if (!required || el.value.trim()) continue;
      const name = describe(el).slice(0, 80) || "Required question";
      skipped.push(name);
    }
    if (!data.coverLetter.trim()) skipped.push("Cover letter: draft one in Job desk, or add the model key");
    return { filled, skipped };
  }
  function splitName(name) {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return { firstName: "", lastName: "", fullName: "" };
    if (parts.length === 1) return { firstName: parts[0], lastName: "", fullName: parts[0] };
    return { firstName: parts[0], lastName: parts.slice(1).join(" "), fullName: parts.join(" ") };
  }

  // src/readJob.ts
  function text(root, selector) {
    return root.querySelector(selector)?.textContent?.replace(/\s+/g, " ").trim() ?? "";
  }
  function block(root, selector) {
    const node = root.querySelector(selector);
    return (node?.textContent ?? "").replace(/\n{3,}/g, "\n\n").trim().slice(0, 12e3);
  }
  function readJob(doc, host) {
    const title = doc.title.replace(/\s+/g, " ").trim();
    if (host.endsWith("greenhouse.io")) {
      const role = text(doc, "h1") || title.split(" at ")[0] || "";
      const company = title.split(" at ").slice(1).join(" at ").replace(/\s*\|.*$/, "").trim();
      return { role, company, adText: block(doc, "#content, .job__description, #job-post") };
    }
    if (host.endsWith("lever.co")) {
      return {
        role: text(doc, ".posting-headline h2, h2"),
        company: title.split(" - ").slice(1).join(" - ").trim() || text(doc, ".posting-headline .company"),
        adText: block(doc, ".posting-page, [data-qa='job-description']")
      };
    }
    if (host.endsWith("ashbyhq.com")) {
      const role = text(doc, "h1");
      const company = title.split(" @ ").slice(1).join(" @ ").trim() || title.split(" at ").slice(1).join(" at ").trim();
      return { role, company, adText: block(doc, ".ashby-job-posting-brief-description, main") };
    }
    return { role: text(doc, "h1"), company: "", adText: "" };
  }

  // src/content.ts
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
  async function fill(shadow) {
    const button = shadow.getElementById("fill");
    const status = shadow.getElementById("status");
    if (!button || !status) return;
    button.disabled = true;
    status.textContent = "Reading the posting\u2026";
    const job = readJob(document, location.hostname);
    const response = await chrome.runtime.sendMessage({
      type: "prepare",
      jobUrl: location.href.split("#")[0],
      company: job.company,
      role: job.role,
      adText: job.adText
    });
    button.disabled = false;
    if (!response?.ok) {
      status.textContent = response?.error || "Could not reach Job desk.";
      return;
    }
    const name = splitName(response.profile.name);
    const data = {
      ...name,
      email: response.profile.email,
      phone: response.profile.phone,
      linkedin: response.profile.linkedin,
      github: response.profile.github,
      website: response.profile.website,
      location: response.profile.location,
      coverLetter: response.letter ?? ""
    };
    const result = fillApplication(document, data);
    const items = [
      ...result.filled.map((item) => `Filled ${item}`),
      ...result.skipped,
      response.draftError && !response.letter ? response.draftError : ""
    ].filter(Boolean);
    status.innerHTML = `<ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul><p><a href="${escapeHtml(response.applicationUrl)}" target="_blank" rel="noreferrer">Open in Job desk</a></p><p>Review the form, then use the site\u2019s own submit button.</p>`;
  }
  function escapeHtml(value) {
    return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);
  }
  panel();
})();
