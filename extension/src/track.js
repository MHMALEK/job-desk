function jobUrl() {
  return location.href.split("#")[0];
}

function reportSubmit() {
  chrome.runtime.sendMessage({ action: "mark_applied", jobUrl: jobUrl() }, (response) => {
    if (chrome.runtime.lastError || !response?.ok) return;
    const note = document.createElement("div");
    note.textContent = "Job desk marked this application as Applied.";
    Object.assign(note.style, {
      position: "fixed",
      right: "16px",
      bottom: "16px",
      zIndex: "2147483647",
      background: "#1f4d3a",
      color: "#fff",
      padding: "10px 12px",
      borderRadius: "8px",
      font: "13px/1.4 system-ui, sans-serif",
    });
    document.documentElement.appendChild(note);
    setTimeout(() => note.remove(), 4000);
  });
}

document.addEventListener(
  "submit",
  (event) => {
    if (event.target && event.target.tagName === "FORM") reportSubmit();
  },
  true,
);

document.addEventListener(
  "click",
  (event) => {
    const target = event.target instanceof Element ? event.target.closest("button, input[type='submit'], a") : null;
    if (!target) return;
    const text = (target.textContent || target.getAttribute("value") || target.getAttribute("aria-label") || "")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
    if (!/(submit|apply now|send application|submit application)/.test(text)) return;
    if (target.closest("form") || /submit|apply/.test(text)) reportSubmit();
  },
  true,
);
