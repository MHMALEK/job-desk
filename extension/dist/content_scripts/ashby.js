self.ApplyAI = self.ApplyAI || {};

function ashbyFieldLabel(el) {
  const entry = el.closest('.ashby-application-form-field-entry, [class*="fieldEntry"]');
  if (entry) {
    // First meaningful line in the field entry (usually the question title).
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
  return (el.getAttribute('aria-label') || el.placeholder || el.name || el.id || '').trim();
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
    root.querySelectorAll('input:not([type="hidden"]):not([type="submit"]):not([type="file"]):not([type="checkbox"]):not([type="radio"]), textarea, select').forEach((el) => {
      if (processed.has(el)) return;
      processed.add(el);
      if ((el.name || '').includes('recaptcha') || (el.id || '').includes('recaptcha')) return;

      const label = ashbyFieldLabel(el);
      if (!label || /type here|start typing|hello@example/i.test(label)) {
        // Still keep system fields even if placeholder-like.
        if (!/_systemfield_/i.test(el.name || el.id || '')) return;
      }

      let fieldName = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
      if (/_systemfield_name/i.test(el.name || el.id || '') || /^name$/i.test(label) || /full.?name/i.test(label)) {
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

      // Keep selector unique even when fieldName is normalized.
      fields.push({
        fieldName,
        fieldType: el.tagName.toLowerCase() === 'textarea' ? 'textarea'
          : el.tagName.toLowerCase() === 'select' ? 'select'
            : el.type || 'text',
        selector: ApplyAI.utils.getUniqueSelector(el),
        isRequired: el.required || el.getAttribute('aria-required') === 'true',
        label: label.slice(0, 160),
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
