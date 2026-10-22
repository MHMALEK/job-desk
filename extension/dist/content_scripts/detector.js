self.ApplyAI = self.ApplyAI || {};

ApplyAI.utils = ApplyAI.utils || {};

ApplyAI.utils.getUniqueSelector = function (el) {
  if (el.id) return `#${CSS.escape(el.id)}`;

  const attrs = ['data-automation-id', 'data-testid', 'name', 'aria-label'];
  for (const attr of attrs) {
    const val = el.getAttribute(attr);
    if (val) return `[${attr}="${val.replace(/"/g, '\\"')}"]`;
  }

  const path = [];
  let current = el;
  while (current && current !== document.body && current !== document.documentElement) {
    let selector = current.tagName.toLowerCase();

    if (current.id) {
      path.unshift(`#${CSS.escape(current.id)}`);
      break;
    }

    if (current.className && typeof current.className === 'string') {
      const classes = current.className.trim().split(/\s+/).filter(c => c && !c.startsWith('applyai') && !c.startsWith('_'));
      if (classes.length > 0) {
        selector += '.' + classes.map(c => CSS.escape(c)).join('.');
      }
    }

    const parent = current.parentElement;
    if (parent) {
      const siblings = Array.from(parent.children).filter(c => c.tagName === current.tagName);
      if (siblings.length > 1 || (current.className && !current.id)) {
        const allSiblings = Array.from(parent.children);
        const index = allSiblings.indexOf(current);
        if (index >= 0) {
          selector += `:nth-child(${index + 1})`;
        }
      }
    }

    path.unshift(selector);
    current = current.parentElement;
  }

  return path.join(' > ');
};

ApplyAI.detectPortal = function () {
  const host = window.location.hostname;
  if (host.includes('ashbyhq.com')) return 'ashby';
  if (host.includes('lever.co')) return 'lever';
  if (host.includes('greenhouse.io')) return 'greenhouse';
  if (host.includes('myworkdayjobs.com')) return 'workday';
  if (host.includes('smartrecruiters.com')) return 'smartrecruiters';
  if (host.includes('recruitee.com')) return 'recruitee';
  return 'generic';
};

ApplyAI.getExtractor = function () {
  return ApplyAI[ApplyAI.portal] || ApplyAI.generic;
};

ApplyAI.isKnownPortal = function () {
  return ApplyAI.portal && ApplyAI.portal !== 'generic' && ApplyAI.portal !== 'smartrecruiters';
};

let _bannerEl = null;

ApplyAI.showBanner = function () {
  if (_bannerEl) return;

  const banner = document.createElement('div');
  banner.id = 'applyai-banner';
  Object.assign(banner.style, {
    position: 'fixed', top: '0', left: '0', right: '0', height: '48px',
    zIndex: '2147483645',     background: 'rgba(31,77,58,0.96)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '12px',
    padding: '0 16px', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    fontSize: '14px', color: '#fff', boxShadow: 'none',
    transform: 'translateY(-100%)', transition: 'transform 200ms ease'
  });

  banner.innerHTML = `
    <span style="font-weight:500;">Job desk: application form detected.</span>
    <button id="applyai-banner-fill" style="padding:6px 16px;background:#fff;color:#1f4d3a;border:none;border-radius:6px;font-size:13px;font-weight:600;cursor:pointer;transition:opacity 150ms;">Fill from profile</button>
    <button id="applyai-banner-close" style="background:rgba(255,255,255,0.2);border:none;color:#fff;font-size:18px;cursor:pointer;border-radius:50%;width:28px;height:28px;display:flex;align-items:center;justify-content:center;transition:background 150ms;">×</button>
  `;

  document.body.prepend(banner);

  requestAnimationFrame(() => {
    banner.style.transform = 'translateY(0)';
  });

  document.getElementById('applyai-banner-fill').onclick = () => {
    ApplyAI.startFillFlow();
  };

  document.getElementById('applyai-banner-close').onclick = () => {
    banner.style.transform = 'translateY(-100%)';
    setTimeout(() => banner.remove(), 200);
    _bannerEl = null;
  };

  _bannerEl = banner;
};

ApplyAI.removeBanner = function () {
  if (_bannerEl) {
    _bannerEl.remove();
    _bannerEl = null;
  }
};

ApplyAI.ensureUniqueFields = function (fields) {
  return (fields || []).map((field, index) => ({
    ...field,
    fieldName: /__\d+$/.test(field.fieldName || '')
      ? field.fieldName
      : `${field.fieldName || 'field'}__${index}`,
  }));
};

ApplyAI.startFillFlow = async function () {
  let ext = ApplyAI.getExtractor();
  ApplyAI.jobData = ext.extractJobData();
  ApplyAI.fields = ApplyAI.ensureUniqueFields(ext.extractFormFields());

  if ((!ApplyAI.fields || ApplyAI.fields.length === 0) && ApplyAI.generic) {
    ext = ApplyAI.generic;
    ApplyAI.fields = ApplyAI.ensureUniqueFields(ext.extractFormFields());
    ApplyAI.jobData = ext.extractJobData();
  }

  // Merge any file inputs the ATS scraper skipped.
  if (ApplyAI.generic && ApplyAI.fields?.length) {
    const seen = new Set(ApplyAI.fields.map((f) => f.selector));
    const extras = ApplyAI.generic.extractFormFields().filter((f) => f.fieldType === 'file' && !seen.has(f.selector));
    if (extras.length) {
      ApplyAI.fields = ApplyAI.ensureUniqueFields([...ApplyAI.fields, ...extras]);
    }
  }

  if (!ApplyAI.fields || ApplyAI.fields.length === 0) {
    ApplyAI.showError('Could not detect form fields on this page.');
    return;
  }

  const { settings } = await chrome.storage.local.get('settings');
  // Always auto-fill from profile; modal is optional review only when autoFill is explicitly false.
  ApplyAI.settings = { autoDetect: true, autoFill: true, includeCoverLetter: true, ...(settings || {}) };
  if (ApplyAI.settings.autoFill !== false) ApplyAI.settings.autoFill = true;

  ApplyAI.showToast('Mapping form fields to your profile…', 8000);

  chrome.runtime.sendMessage({
    action: 'generate_content',
    payload: {
      jobData: ApplyAI.jobData,
      fieldsToFill: ApplyAI.fields
    }
  }, (response) => {
    if (chrome.runtime.lastError) {
      ApplyAI.showError('Connection error. Please try again.');
      return;
    }
    if (!response) {
      ApplyAI.showError('No response from background service.');
      return;
    }
    if (response.error) {
      ApplyAI.showError(response.error);
      return;
    }
    if (response.warning) ApplyAI.showToast(response.warning, 6000);
    if (response.applicationUrl) {
      try {
        chrome.storage.session.set({
          [`jobdesk:${location.href.split('#')[0]}`]: {
            applicationId: response.applicationId || null,
            applicationUrl: response.applicationUrl,
          },
        });
      } catch (_) {}
    }

    if (ApplyAI.settings.autoFill !== false) {
      const filledCount = ApplyAI.applyFillResponse
        ? ApplyAI.applyFillResponse(response, ApplyAI.fields)
        : 0;
      ApplyAI.showToast(
        filledCount
          ? `Job desk filled ${filledCount} fields${response.resume ? ' (including CV)' : ''}. Review, then submit.`
          : 'Job desk got answers but could not write them into the page. Try reloading the tab.',
        5000,
      );
    } else {
      ApplyAI.showModal(response.content, ApplyAI.fields, {
        onRegenerate() {
          ApplyAI.startFillFlow();
        }
      });
    }
  });
};

async function init() {
  ApplyAI.portal = ApplyAI.detectPortal();
  let ext = ApplyAI.getExtractor();

  // Ashby (and similar) show Overview first — open the Application step.
  if (ext && typeof ext.openApplicationStep === 'function') {
    const clicked = ext.openApplicationStep();
    if (clicked) {
      scheduleInit(800);
      return;
    }
  }

  let fields = ext.extractFormFields();

  // Known ATS with empty extract → try generic field scrape.
  if ((!fields || fields.length === 0) && ApplyAI.generic) {
    fields = ApplyAI.generic.extractFormFields();
    if (fields.length) ext = ApplyAI.generic;
  }
  if (!fields || fields.length === 0) return;

  // Unknown sites: only surface when the page looks like a job application.
  if (!ApplyAI.isKnownPortal() && typeof ApplyAI.looksLikeApplyForm === 'function') {
    if (!ApplyAI.looksLikeApplyForm(fields)) return;
  }

  ApplyAI.fields = fields;
  ApplyAI.jobData = ext.extractJobData();

  try {
    const { settings } = await chrome.storage.local.get('settings');
    ApplyAI.settings = settings || {};

    if (ApplyAI.settings.autoDetect !== false) {
      ApplyAI.showBanner();
    }
  } catch {
    ApplyAI.settings = { autoDetect: true, autoFill: false, includeCoverLetter: true };
    ApplyAI.showBanner();
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  switch (message.action) {
    case 'trigger_fill':
      ApplyAI.startFillFlow();
      sendResponse({ success: true });
      break;
    case 'open_application_step': {
      const ext = ApplyAI.getExtractor();
      const clicked = !!(ext && typeof ext.openApplicationStep === 'function' && ext.openApplicationStep());
      if (clicked) scheduleInit(900);
      else scheduleInit(200);
      sendResponse({ clicked });
      break;
    }
    case 'get_page_info': {
      // Re-scan so popup sees fields after SPA navigation.
      ApplyAI.portal = ApplyAI.detectPortal();
      const ext = ApplyAI.getExtractor();
      let fields = ext.extractFormFields();
      if ((!fields || !fields.length) && ApplyAI.generic) fields = ApplyAI.generic.extractFormFields();
      ApplyAI.fields = fields;
      ApplyAI.jobData = ext.extractJobData();
      sendResponse({
        portal: ApplyAI.portal,
        jobData: ApplyAI.jobData || null,
        fields: ApplyAI.fields || [],
        isApplicationPage: !!(ApplyAI.fields && ApplyAI.fields.length > 0),
        url: location.href,
      });
      break;
    }
  }
});

let _lastUrl = location.href;
let _initTimer = null;
function scheduleInit(delay = 500) {
  clearTimeout(_initTimer);
  _initTimer = setTimeout(init, delay);
}

function ensureBanner() {
  if (!ApplyAI.fields?.length) return;
  if (document.querySelector('#applyai-banner')) return;
  // SPA boards often re-render <body> and wipe our node; allow showBanner again.
  _bannerEl = null;
  if (ApplyAI.settings?.autoDetect !== false) ApplyAI.showBanner();
}

const _urlObserver = new MutationObserver(() => {
  const url = location.href;
  if (url !== _lastUrl) {
    _lastUrl = url;
    ApplyAI.removeBanner();
    ApplyAI.fields = null;
    scheduleInit(500);
    return;
  }
  // New Greenhouse / SPA boards paint the form after first paint, or wipe the banner.
  if (!ApplyAI.fields?.length) scheduleInit(400);
  else ensureBanner();
});
_urlObserver.observe(document.documentElement, { subtree: true, childList: true });

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
