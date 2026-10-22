self.ApplyAI = self.ApplyAI || {};

function ashbyFieldLabel(el) {
  const entry = el.closest('.ashby-application-form-field-entry, [class*="fieldEntry"]');
  if (entry) {
    const clone = entry.cloneNode(true);
    clone.querySelectorAll('input, textarea, select, button, [class*="input"]').forEach((n) => n.remove());
    const text = (clone.textContent || '').replace(/\s+/g, ' ').trim();
    if (text && text.length < 200) return text;
  }
  const byFor = el.id ? document.querySelector(`label[for="${CSS.escape(el.id)}"]`) : null;
  if (byFor?.textContent?.trim()) return byFor.textContent.trim();
  if (/_systemfield_name/i.test(el.name || el.id || '')) return 'Name';
  if (/_systemfield_email/i.test(el.name || el.id || '')) return 'Email';
  if (/_systemfield_phone/i.test(el.name || el.id || '')) return 'Phone';
  if ((el.type || '') === 'file') return 'Resume / CV';
  return (el.getAttribute('aria-label') || el.placeholder || el.name || el.id || '').trim();
}

function ashbySelectOptions(el) {
  if (el.tagName !== 'SELECT') return undefined;
  const options = [...el.options]
    .map((opt) => (opt.textContent || opt.value || '').trim())
    .filter((text) => text && !/^select(\s|$)/i.test(text));
  return options.length ? options.slice(0, 60) : undefined;
}

ApplyAI.ashby = {
  extractJobData() {
    const getText = (sel) => document.querySelector(sel)?.textContent?.trim() || '';

    const title = getText('h1.ashby-job-posting-heading')
      || getText('[data-testid="job-title"]')
      || getText('h1')
      || document.title.split('@')[0].trim();

    const description = document.querySelector('div.ashby-job-posting-description')?.innerText?.trim()
      || document.querySelector('[data-testid="job-description"]')?.innerText?.trim()
      || document.querySelector('[class*="description"]')?.innerText?.trim()
      || '';

    const jobLocation = getText('.ashby-job-posting-location')
      || getText('[data-testid="job-location"]');

    const type = getText('.ashby-job-posting-type')
      || getText('[data-testid="job-type"]');

    const host = window.location.hostname.replace(/^jobs\./, '').replace(/\.ashbyhq\.com$/i, '');

    return {
      jobTitle: title,
      company: getText('.ashby-company-name') || getText('[data-testid="company-name"]') || host,
      location: jobLocation,
      employmentType: type,
      jobDescription: description.slice(0, 8000),
      requiredSkills: [],
      responsibilities: []
    };
  },

  extractFormFields() {
    const fields = [];
    const root = document.querySelector('.ashby-application-form-container, .ashby-application-form, [class*="ApplicationForm"], [class*="jobPostingForm"]')
      || document.body;

    const processed = new Set();
    root.querySelectorAll('input:not([type="hidden"]):not([type="submit"]):not([type="checkbox"]):not([type="radio"]), textarea, select').forEach((el) => {
      if (processed.has(el)) return;
      processed.add(el);
      if ((el.name || '').includes('recaptcha') || (el.id || '').includes('recaptcha')) return;

      const type = (el.getAttribute('type') || el.tagName.toLowerCase()).toLowerCase();
      let label = ashbyFieldLabel(el);
      if (type === 'file' && (!label || /type here|start typing|hello@example|choose|browse/i.test(label))) {
        label = 'Resume / CV';
      }
      if (!label || /type here|start typing|hello@example/i.test(label)) {
        if (!/_systemfield_/i.test(el.name || el.id || '') && type !== 'file') return;
      }

      let fieldName = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || `field_${fields.length}`;
      if (type === 'file' || /resume|curriculum|\bcv\b/i.test(label)) {
        fieldName = 'resume';
      } else if (/_systemfield_name/i.test(el.name || el.id || '') || /^name$/i.test(label) || /full.?name/i.test(label)) {
        fieldName = 'full_name';
      } else if (/_systemfield_email/i.test(el.name || el.id || '') || el.type === 'email' || /^email$/i.test(label)) {
        fieldName = 'email';
      } else if (/_systemfield_phone/i.test(el.name || el.id || '') || el.type === 'tel' || /phone/i.test(label)) {
        fieldName = 'phone';
      } else if (/linkedin/i.test(label)) {
        fieldName = 'linkedin';
      } else if (/location|city/i.test(label)) {
        fieldName = 'location';
      } else if (/cover|motivation|why.*(join|us)/i.test(label)) {
        fieldName = 'cover_letter';
      }

      fields.push({
        fieldName: `${fieldName}__${fields.length}`,
        fieldType: type === 'file' ? 'file'
          : el.tagName.toLowerCase() === 'textarea' ? 'textarea'
            : el.tagName.toLowerCase() === 'select' ? 'select'
              : el.type || 'text',
        selector: ApplyAI.utils.getUniqueSelector(el),
        isRequired: el.required || el.getAttribute('aria-required') === 'true',
        label: label.slice(0, 160),
        options: ashbySelectOptions(el),
      });
    });

    return fields;
  },

  openApplicationStep() {
    if (/\/application\/?$/i.test(location.pathname)) return false;
    const btn = [...document.querySelectorAll('button, a, [role="tab"], [role="button"]')]
      .find((el) => {
        const t = (el.textContent || '').trim();
        return /^apply for this job$/i.test(t) || /^apply$/i.test(t) || /^application$/i.test(t);
      });
    if (btn) {
      btn.click();
      return true;
    }
    return false;
  },
};
