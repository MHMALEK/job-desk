self.ApplyAI = self.ApplyAI || {};

ApplyAI.recruitee = {
  extractJobData() {
    const getText = (sel) => document.querySelector(sel)?.textContent?.trim() || '';

    const title = getText('h1')
      || getText('[data-testid="offer-title"]')
      || getText('.offer-title')
      || document.title.split('|')[0].trim();

    const description = document.querySelector('[data-testid="offer-description"]')?.innerText?.trim()
      || document.querySelector('.offer-description')?.innerText?.trim()
      || document.querySelector('[class*="description"]')?.innerText?.trim()
      || '';

    const host = location.hostname.replace(/\.recruitee\.com$/i, '');
    const company = getText('[data-testid="company-name"]')
      || getText('.company-name')
      || (host && host !== 'www' ? host.replace(/[-_]+/g, ' ') : '');

    return {
      jobTitle: title,
      company,
      location: getText('[data-testid="offer-location"]') || getText('.offer-location') || '',
      employmentType: '',
      jobDescription: description.slice(0, 8000),
      requiredSkills: [],
      responsibilities: []
    };
  },

  extractFormFields() {
    const fields = [];
    const form = document.querySelector('#offer-application-form')
      || document.querySelector('form[id*="application"]')
      || document.querySelector('form[class*="application"]');

    if (!form) return fields;

    form.querySelectorAll('input:not([type="hidden"]):not([type="submit"]):not([type="radio"]):not([type="checkbox"]), textarea, select').forEach((el) => {
      const type = (el.getAttribute('type') || el.tagName.toLowerCase()).toLowerCase();
      const labelEl = el.id
        ? form.querySelector(`label[for="${CSS.escape(el.id)}"]`)
        : null;
      let label = labelEl?.textContent?.trim()
        || el.getAttribute('aria-label')
        || el.placeholder
        || el.name
        || '';
      if (type === 'file' && !label) label = 'Resume / CV';
      if (!label) return;

      // Prefer stable field keys from Recruitee name attributes when present.
      const rawName = el.name || '';
      let fieldName = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
      if (type === 'file' || /resume|curriculum|\bcv\b/i.test(label)) fieldName = 'resume';
      else if (/^candidate\.name$/i.test(rawName)) fieldName = 'full_name';
      else if (/^candidate\.email$/i.test(rawName)) fieldName = 'email';
      else if (/^candidate\.phone$/i.test(rawName)) fieldName = 'phone';
      else if (/cover.?letter|motivation/i.test(label) && el.tagName.toLowerCase() === 'textarea') {
        fieldName = 'cover_letter';
      } else if (/openQuestionAnswers\..*\.content$/i.test(rawName)) {
        fieldName = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'open_question';
      }

      const options = el.tagName === 'SELECT'
        ? [...el.options].map((opt) => (opt.textContent || opt.value || '').trim()).filter(Boolean).slice(0, 60)
        : undefined;

      fields.push({
        fieldName: `${fieldName}__${fields.length}`,
        fieldType: type === 'file' ? 'file'
          : el.tagName.toLowerCase() === 'textarea' ? 'textarea'
          : el.tagName.toLowerCase() === 'select' ? 'select'
          : el.type || 'text',
        selector: ApplyAI.utils.getUniqueSelector(el),
        isRequired: el.required || el.getAttribute('aria-required') === 'true',
        label,
        options: options?.length ? options : undefined,
      });
    });

    return fields;
  }
};
