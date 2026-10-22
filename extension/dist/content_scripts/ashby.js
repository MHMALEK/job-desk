self.ApplyAI = self.ApplyAI || {};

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

  /** Ashby often has no <form>; fields live in a SPA root after /application. */
  extractFormFields() {
    const fields = [];
    const root = document.querySelector('.ashby-application-form')
      || document.querySelector('[data-testid="application-form"]')
      || document.querySelector('form[class*="application"]')
      || document.querySelector('[class*="ApplicationForm"]')
      || document.body;

    const processed = new Set();
    root.querySelectorAll('input:not([type="hidden"]):not([type="submit"]):not([type="file"]):not([type="checkbox"]):not([type="radio"]), textarea, select').forEach((el) => {
      if (processed.has(el)) return;
      processed.add(el);
      if (el.id === 'g-recaptcha-response' || (el.name || '').includes('recaptcha')) return;

      const labelEl = el.id
        ? document.querySelector(`label[for="${CSS.escape(el.id)}"]`)
        : null;
      const near = el.closest('[class*="field"], [class*="Field"], [class*="question"], [class*="Question"]')
        ?.querySelector('label, legend, p, span, div');
      let label = (labelEl?.textContent || near?.textContent || el.placeholder || el.name || el.id || '')
        .replace(/\s+/g, ' ')
        .trim();
      if (!label || label === 'Type here...' || label === 'Start typing...') {
        // Prefer system field names Ashby uses.
        if (/_systemfield_name/i.test(el.name || el.id || '')) label = 'Full name';
        else if (/_systemfield_email/i.test(el.name || el.id || '')) label = 'Email';
        else if (/_systemfield_phone|_systemfield_location/i.test(el.name || el.id || '')) {
          label = /phone/i.test(el.name || el.id || '') ? 'Phone' : 'Location';
        } else if (!label) return;
      }

      let fieldName = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
      if (/_systemfield_name/i.test(el.name || el.id || '') || /full.?name|^name$/i.test(label)) fieldName = 'full_name';
      if (/_systemfield_email/i.test(el.name || el.id || '') || el.type === 'email') fieldName = 'email';
      if (/_systemfield_phone/i.test(el.name || el.id || '') || el.type === 'tel') fieldName = 'phone';
      if (/linkedin/i.test(label)) fieldName = 'linkedin';
      if (/cover|motivation|why.*(join|us)/i.test(label)) fieldName = 'cover_letter';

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

  /** Overview tab: click through to the application form when possible. */
  openApplicationStep() {
    if (/\/application\/?$/i.test(location.pathname)) return false;
    const btn = [...document.querySelectorAll('button, a, [role="tab"], [role="button"]')]
      .find((el) => {
        const t = (el.textContent || '').trim();
        return /^apply for this job$/i.test(t)
          || /^apply$/i.test(t)
          || /^application$/i.test(t);
      });
    if (btn) {
      btn.click();
      return true;
    }
    return false;
  },
};
