export type FillData = {
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  phone: string;
  linkedin: string;
  github: string;
  website: string;
  location: string;
  coverLetter: string;
};

export type FillResult = {
  filled: string[];
  skipped: string[];
};

type FieldKind = keyof FillData;

type Candidate = HTMLInputElement | HTMLTextAreaElement;

const ORDER: { kind: FieldKind; label: string; test: RegExp }[] = [
  { kind: "firstName", label: "First name", test: /first[\s_-]*name|given[\s_-]*name|autocomplete:\s*given-name/ },
  { kind: "lastName", label: "Last name", test: /last[\s_-]*name|family[\s_-]*name|surname|autocomplete:\s*family-name/ },
  { kind: "fullName", label: "Name", test: /(^|[^a-z])name([^a-z]|$)|full[\s_-]*name|your name|autocomplete:\s*name/ },
  { kind: "email", label: "Email", test: /e-?mail|autocomplete:\s*email/ },
  { kind: "phone", label: "Phone", test: /phone|mobile|autocomplete:\s*tel/ },
  { kind: "linkedin", label: "LinkedIn", test: /linkedin/ },
  { kind: "github", label: "GitHub", test: /github/ },
  { kind: "website", label: "Website", test: /website|portfolio|personal site|autocomplete:\s*url/ },
  { kind: "location", label: "Location", test: /location|city|autocomplete:\s*address-level2/ },
  { kind: "coverLetter", label: "Cover letter", test: /cover[\s_-]*letter|motivation|additional information|comments/ },
];

function cssEscape(value: string) {
  if (typeof CSS !== "undefined" && typeof CSS.escape === "function") return CSS.escape(value);
  return value.replace(/[^a-zA-Z0-9_-]/g, (char) => `\\${char}`);
}
function describe(el: Candidate) {
  const id = el.id;
  let label = "";
  if (id) label = el.ownerDocument.querySelector(`label[for="${cssEscape(id)}"]`)?.textContent ?? "";
  if (!label) label = el.closest("label")?.textContent ?? "";
  const bits = [label, el.getAttribute("aria-label") ?? "", el.getAttribute("placeholder") ?? "", el.id, el.getAttribute("name") ?? ""];
  const auto = el.getAttribute("autocomplete");
  if (auto) bits.push(`autocomplete: ${auto}`);
  return bits.join(" ").replace(/\s+/g, " ").trim().toLowerCase();
}

function exclude(kind: FieldKind, text: string) {
  if (kind === "fullName" && /company|employer|username|file name/.test(text)) return true;
  if (kind === "website" && /linkedin|github/.test(text)) return true;
  return false;
}

function visible(el: Candidate) {
  if (el.tagName === "INPUT") {
    const type = (el.getAttribute("type") || "text").toLowerCase();
    if (["hidden", "submit", "button", "checkbox", "radio", "file", "password"].includes(type)) return false;
  }
  return !el.disabled;
}

export function setControlValue(el: Candidate, value: string) {
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")?.set;
  if (setter) setter.call(el, value);
  else el.value = value;
  const ViewEvent = el.ownerDocument.defaultView?.Event;
  if (!ViewEvent) return;
  el.dispatchEvent(new ViewEvent("input", { bubbles: true }));
  el.dispatchEvent(new ViewEvent("change", { bubbles: true }));
}

export function fillApplication(root: ParentNode, data: FillData): FillResult {
  const filled: string[] = [];
  const skipped: string[] = [];
  const used = new Set<Candidate>();
  const controls = [...root.querySelectorAll("input, textarea")].filter((node): node is Candidate => visible(node as Candidate));

  let usedFirstName = false;
  for (const rule of ORDER) {
    const value = data[rule.kind].trim();
    if (!value) continue;
    if (rule.kind === "fullName" && usedFirstName) continue;
    const field =
      rule.kind === "coverLetter"
        ? controls.find((el) => !used.has(el) && /cover[\s_-]*letter|motivation/.test(describe(el))) ??
          controls.find((el) => !used.has(el) && /\badditional information\b|\bcomments\b/.test(describe(el)))
        : controls.find((el) => !used.has(el) && rule.test.test(describe(el)) && !exclude(rule.kind, describe(el)));
    if (!field) continue;
    setControlValue(field, value);
    used.add(field);
    if (rule.kind === "firstName") usedFirstName = true;
    filled.push(rule.label);
  }

  const files = [...root.querySelectorAll('input[type="file"]')] as HTMLInputElement[];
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

export function splitName(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: "", lastName: "", fullName: "" };
  if (parts.length === 1) return { firstName: parts[0], lastName: "", fullName: parts[0] };
  return { firstName: parts[0], lastName: parts.slice(1).join(" "), fullName: parts.join(" ") };
}
