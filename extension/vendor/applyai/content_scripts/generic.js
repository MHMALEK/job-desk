self.ApplyAI = self.ApplyAI || {};

const SKIP_TYPES = new Set(['hidden', 'submit', 'button', 'checkbox', 'radio', 'password', 'image', 'reset']);
const SKIP_LABEL = /password|search|subscribe|newsletter|captcha|csrf|otp|verification.?code|username.?to.?log/i;

function fieldLabel(el, root) {
  const byFor = el.id
    ? root.querySelector(`label[for="${CSS.escape(el.id)}"]`)
    : null;
  const near = el.closest(
    '.field, .form-group, .form-field, .field-wrapper, .input-wrapper, [class*="Field"], [class*="question"], [class*="ashby-application-form-field"]',
  )?.querySelector('label, .label, .field-label, legend, [class*="label"]');
  return (
    byFor?.textContent?.trim() ||
    near?.textContent?.trim() ||
    el.getAttribute('aria-label') ||
    el.placeholder ||
    el.name ||
    el.id ||
    ''
  ).replace(/\s+/g, ' ').trim();
}

function selectOptions(el) {
  if (el.tagName !== 'SELECT') return undefined;
  const options = [...el.options]
    .map((opt) => (opt.textContent || opt.value || '').trim())
    .filter((text) => text && !/^select(\s|$)/i.test(text) && text !== '—');
  return options.length ? options.slice(0, 60) : undefined;
}

function collectFields(root) {
  const fields = [];
  const processed = new Set();
  root.querySelectorAll('input, textarea, select').forEach((el) => {
    if (processed.has(el)) return;
    processed.add(el);
    const type = (el.getAttribute('type') || el.tagName.toLowerCase()).toLowerCase();
    if (SKIP_TYPES.has(type)) return;
    if (el.disabled || el.readOnly) return;
    if ((el.name || '').includes('recaptcha') || (el.id || '').includes('recaptcha')) return;
    if (el.offsetParent === null && el.type !== 'hidden' && el.type !== 'file') {
      if (el.tagName !== 'TEXTAREA') return;
    }

    let label = fieldLabel(el, root);
    if (type === 'file' && (!label || /choose|browse|upload file/i.test(label))) {
      label = 'Resume / CV';
    }
    if (!label || SKIP_LABEL.test(label)) return;

    let fieldName = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || `field_${fields.length}`;
    const rawName = (el.name || '').toLowerCase();
    const auto = (el.getAttribute('autocomplete') || '').toLowerCase();
    if (type === 'file' || /resume|curriculum|\bcv\b/i.test(label)) fieldName = 'resume';
    else if (auto === 'email' || type === 'email' || /e-?mail/.test(label)) fieldName = 'email';
    else if (auto === 'tel' || type === 'tel' || /phone|mobile/.test(label)) fieldName = 'phone';
    else if (auto === 'name' || /full.?name|your.?name|^name$/i.test(label)) fieldName = 'full_name';
    else if (auto === 'given-name' || /first.?name|given.?name/i.test(label)) fieldName = 'first_name';
    else if (auto === 'family-name' || /last.?name|family.?name|surname/i.test(label)) fieldName = 'last_name';
    else if (/linkedin/i.test(label) || /linkedin/.test(rawName)) fieldName = 'linkedin';
    else if (/cover.?letter|motivation|why.*(join|us|company)/i.test(label)) fieldName = 'cover_letter';
    else if (/^candidate\.name$/i.test(el.name || '')) fieldName = 'full_name';
    else if (/^candidate\.email$/i.test(el.name || '')) fieldName = 'email';
    else if (/^candidate\.phone$/i.test(el.name || '')) fieldName = 'phone';

    // Unique key so answers never collide when two fields normalize the same way.
    const uniqueName = `${fieldName}__${fields.length}`;

    fields.push({
      fieldName: uniqueName,
      fieldType: type === 'file' ? 'file'
        : el.tagName.toLowerCase() === 'textarea' ? 'textarea'
          : el.tagName.toLowerCase() === 'select' ? 'select'
            : el.type || 'text',
      selector: ApplyAI.utils.getUniqueSelector(el),
      isRequired: el.required || el.getAttribute('aria-required') === 'true',
      label: label.slice(0, 160),
      options: selectOptions(el),
    });
  });
  return fields;
}

ApplyAI.generic = {
  extractJobData() {
    const h1 = document.querySelector('h1');
    const title = h1?.textContent?.trim() || document.title.split(/[|\-–]/)[0].trim() || '';
    const main = document.querySelector('main, article, [role="main"]') || document.body;
    const description = (main?.innerText || '').trim().slice(0, 8000);
    const host = location.hostname.replace(/^www\./, '').split('.')[0];
    return {
      jobTitle: title,
      company: host || '',
      location: '',
      employmentType: '',
      jobDescription: description,
      requiredSkills: [],
      responsibilities: [],
    };
  },

  extractFormFields() {
    const forms = [...document.querySelectorAll('form')];
    let best = [];
    for (const form of forms) {
      const fields = collectFields(form);
      if (fields.length > best.length) best = fields;
    }
    if (best.length >= 2) return best;
    const loose = collectFields(document);
    return loose.length > best.length ? loose : best;
  },
};

/** Heuristic: page looks like a job application (not login/search/newsletter). */
ApplyAI.looksLikeApplyForm = function (fields) {
  if (!fields || fields.length < 2) return false;

  const url = location.href.toLowerCase();
  const body = (document.body?.innerText || '').slice(0, 6000).toLowerCase();
  const labels = fields.map((f) => `${f.label} ${f.fieldName}`).join(' ').toLowerCase();

  const urlHit = /apply|application|\/jobs?\/|\/careers?\/|\/o\/|job_app|candidate|recruitee|greenhouse|lever|ashby|workday|smartrecruiters/.test(url);
  const textHit = /(apply (now|for)|submit application|job application|cover letter|upload (your )?resume|upload (your )?cv|motivation letter)/.test(body);
  const hasEmail = fields.some((f) => f.fieldType === 'email' || /e-?mail/.test(f.fieldName) || /e-?mail/.test(f.label));
  const hasName = /full_?name|first_?name|last_?name|(^| )name( |$)/.test(labels);
  const hasPhone = /phone|mobile|tel/.test(labels);
  const hasResume = fields.some((f) => f.fieldType === 'file') || !!document.querySelector('input[type="file"]');
  const hasEssay = fields.some((f) => f.fieldType === 'textarea' || /cover|motivation|why|experience|about/.test(f.fieldName));
  const loginLike = /sign in|log in|password/.test(body) && fields.length <= 3 && !hasResume;

  if (loginLike) return false;

  let score = 0;
  if (hasEmail) score += 2;
  if (hasName) score += 2;
  if (hasPhone) score += 1;
  if (hasResume) score += 2;
  if (hasEssay) score += 1;
  if (urlHit) score += 2;
  if (textHit) score += 2;

  return score >= 4;
};
