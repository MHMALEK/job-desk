export type PageJob = {
  company: string;
  role: string;
  adText: string;
};

function text(root: ParentNode, selector: string) {
  return root.querySelector(selector)?.textContent?.replace(/\s+/g, " ").trim() ?? "";
}

function block(root: ParentNode, selector: string) {
  const node = root.querySelector(selector);
  return (node?.textContent ?? "").replace(/\n{3,}/g, "\n\n").trim().slice(0, 12_000);
}

export function readJob(doc: Document, host: string): PageJob {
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
      adText: block(doc, ".posting-page, [data-qa='job-description']"),
    };
  }
  if (host.endsWith("ashbyhq.com")) {
    const role = text(doc, "h1");
    const company = title.split(" @ ").slice(1).join(" @ ").trim() || title.split(" at ").slice(1).join(" at ").trim();
    return { role, company, adText: block(doc, ".ashby-job-posting-brief-description, main") };
  }
  return { role: text(doc, "h1"), company: "", adText: "" };
}
