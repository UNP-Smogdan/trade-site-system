/* Trade Site System — public site behavior. No dependencies. */
(function () {
  'use strict';
  var cfg = {};
  try { cfg = JSON.parse(document.getElementById('site-config').textContent); } catch (e) {}
  window.dataLayer = window.dataLayer || [];

  // ---------------- Analytics ----------------
  var CONSENT_KEY = 'site_consent_v1';
  var hasTracking = !!(cfg.ga4Id || cfg.gtmId || cfg.metaPixelId);
  var loaded = false;

  function loadScript(src) { var s = document.createElement('script'); s.async = true; s.src = src; document.head.appendChild(s); }
  function loadTracking() {
    if (loaded || !hasTracking) return; loaded = true;
    if (cfg.gtmId) {
      window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
      loadScript('https://www.googletagmanager.com/gtm.js?id=' + encodeURIComponent(cfg.gtmId));
    }
    if (cfg.ga4Id) {
      window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
      window.gtag('js', new Date());
      window.gtag('config', cfg.ga4Id);
      loadScript('https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(cfg.ga4Id));
    }
    if (cfg.metaPixelId) {
      /* Standard Meta Pixel bootstrap */
      (function (f, b, e, v, n, t, s) { if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); }; if (!f._fbq) f._fbq = n; n.push = n; n.loaded = true; n.version = '2.0'; n.queue = []; t = b.createElement(e); t.async = true; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s); })(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
      window.fbq('init', cfg.metaPixelId); window.fbq('track', 'PageView');
    }
    var conv = document.querySelector('[data-conversion="lead"]');
    if (conv) track('lead_thank_you_view', {});
  }

  /** One event API for the whole site. See docs/ANALYTICS.md for the event plan. */
  function track(name, params) {
    params = params || {};
    params.page_path = location.pathname;
    window.dataLayer.push(Object.assign({ event: name }, params));
    if (window.gtag && cfg.ga4Id) window.gtag('event', name, params);
    if (window.fbq) {
      if (name === 'generate_lead') window.fbq('track', 'Lead');
      if (name === 'phone_click') window.fbq('track', 'Contact');
    }
  }
  window.siteTrack = track;

  function initConsent() {
    if (!hasTracking) return;
    var choice = null;
    try { choice = localStorage.getItem(CONSENT_KEY); } catch (e) {}
    if (!cfg.requireConsent || choice === 'grant') return loadTracking();
    if (choice === 'deny') return;
    var banner = document.querySelector('[data-consent]');
    if (!banner) return;
    banner.hidden = false;
    banner.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-consent-choice]');
      if (!btn) return;
      var v = btn.getAttribute('data-consent-choice');
      try { localStorage.setItem(CONSENT_KEY, v); } catch (err) {}
      banner.hidden = true;
      if (v === 'grant') loadTracking();
    });
  }

  // ---------------- Attribution (UTM / click IDs) ----------------
  var ATTR_KEY = 'site_attr_v1';
  function attribution() {
    var stored = {};
    try { stored = JSON.parse(sessionStorage.getItem(ATTR_KEY) || '{}'); } catch (e) {}
    var q = new URLSearchParams(location.search), found = false, fresh = {};
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'gbraid', 'wbraid', 'fbclid', 'msclkid'].forEach(function (k) {
      if (q.get(k)) { fresh[k] = q.get(k).slice(0, 200); found = true; }
    });
    if (found || !stored.landing_page) {
      stored = Object.assign(found ? {} : stored, fresh);
      stored.landing_page = stored.landing_page && !found ? stored.landing_page : location.pathname + location.search;
      stored.referrer = stored.referrer || (document.referrer && document.referrer.indexOf(location.host) === -1 ? document.referrer : '');
      try { sessionStorage.setItem(ATTR_KEY, JSON.stringify(stored)); } catch (e) {}
    }
    return stored;
  }
  var attr = attribution();

  // ---------------- Navigation ----------------
  var toggle = document.querySelector('[data-nav-toggle]');
  if (toggle) toggle.addEventListener('click', function () {
    var open = document.body.classList.toggle('nav-open');
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && document.body.classList.contains('nav-open')) toggle.click();
  });
  var header = document.querySelector('[data-header]');
  var onScroll = function () { if (header) header.classList.toggle('is-scrolled', window.scrollY > 8); };
  window.addEventListener('scroll', onScroll, { passive: true }); onScroll();

  // ---------------- Click tracking ----------------
  document.addEventListener('click', function (e) {
    var a = e.target.closest('[data-track]');
    if (!a) return;
    if (document.body.classList.contains('nav-open') && a.closest('.site-nav')) toggle.click();
    track(a.getAttribute('data-track'), { location: a.getAttribute('data-loc') || '', link_url: a.getAttribute('href') || '' });
  });

  // ---------------- Lead forms ----------------
  var PHONE_RE = /\d/g;
  function validate(form) {
    var errors = {};
    var v = function (n) { return (form.elements[n] && form.elements[n].value || '').trim(); };
    if (!v('name')) errors.name = 'Please enter your name.';
    var us = form.getAttribute('data-area') !== 'area';
    if ((v('phone').match(PHONE_RE) || []).length < (us ? 10 : 7)) errors.phone = 'Please enter a valid phone number.';
    if (v('email') && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v('email'))) errors.email = 'Please check your email address.';
    if (us ? !/^[A-Za-z0-9 -]{3,10}$/.test(v('zip')) : v('zip').length < 2) errors.zip = us ? 'Please enter your ZIP code.' : 'Please enter your community or area.';
    if (!v('service')) errors.service = 'Please choose a service.';
    return errors;
  }
  function showErrors(form, errors) {
    form.querySelectorAll('.field-error').forEach(function (el) { el.remove(); });
    form.querySelectorAll('.has-error').forEach(function (el) { el.classList.remove('has-error'); });
    var first = null;
    Object.keys(errors).forEach(function (name) {
      var input = form.elements[name]; if (!input) return;
      var field = input.closest('.field'); field.classList.add('has-error');
      input.setAttribute('aria-invalid', 'true');
      var msg = document.createElement('span'); msg.className = 'field-error'; msg.id = input.id + '-err'; msg.textContent = errors[name];
      input.setAttribute('aria-describedby', msg.id); field.appendChild(msg);
      if (!first) first = input;
    });
    if (first) first.focus();
  }

  document.querySelectorAll('[data-lead-form]').forEach(function (form) {
    var started = false;
    form.elements.ts.value = String(Date.now());
    form.addEventListener('input', function (e) {
      if (!started) { started = true; track('form_start', { form_location: form.getAttribute('data-loc') }); }
      var f = e.target.closest('.field');
      if (f && f.classList.contains('has-error')) { f.classList.remove('has-error'); var m = f.querySelector('.field-error'); if (m) m.remove(); e.target.removeAttribute('aria-invalid'); }
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var status = form.querySelector('.form-status');
      status.className = 'form-status'; status.textContent = '';
      var errors = validate(form);
      if (Object.keys(errors).length) { showErrors(form, errors); track('form_error', { form_location: form.getAttribute('data-loc'), fields: Object.keys(errors).join(',') }); return; }
      var data = {};
      new FormData(form).forEach(function (val, key) { data[key] = val; });
      data.page = location.pathname;
      data.attribution = attr;
      form.classList.add('is-sending');
      fetch(form.getAttribute('action') || cfg.endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(data),
      }).then(function (r) { return r.json().catch(function () { return { ok: false }; }).then(function (j) { return { status: r.status, body: j }; }); })
        .then(function (res) {
          form.classList.remove('is-sending');
          if (res.body && res.body.ok) {
            track('generate_lead', { form_location: form.getAttribute('data-loc'), service: data.service, urgency: data.urgency });
            status.classList.add('is-ok'); status.textContent = 'Thanks! Your request was sent.';
            setTimeout(function () { location.href = res.body.redirect || cfg.successUrl; }, 400);
          } else if (res.body && res.body.errors) {
            showErrors(form, res.body.errors);
          } else {
            throw new Error('failed');
          }
        })
        .catch(function () {
          form.classList.remove('is-sending');
          status.classList.add('is-error');
          status.textContent = 'Sorry, your request could not be sent. Please try again' + (cfg.phone ? ' or call ' + cfg.phone : '') + '.';
          track('form_submit_failed', { form_location: form.getAttribute('data-loc') });
        });
    });
  });

  initConsent();
})();
