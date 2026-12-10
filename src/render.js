'use strict';
/**
 * Renders every public page from a client's content.json.
 * Used both by the live server (server.js) and the static exporter (build.js).
 * All content is escaped; content never contains raw HTML.
 */
const { esc, telHref, paragraphs, jsonScript, fill, daysLabel, time12 } = require('./util');
const { icon } = require('./icons');
const seo = require('./seo');
const { slotOf, slotInfo } = require('./photo-slots');

const FONT_STACKS = {
  system: ['ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'],
  humanist: ['Seravek, "Gill Sans Nova", Ubuntu, Calibri, "DejaVu Sans", source-sans-pro, sans-serif'],
  geometric: ['Avenir, "Avenir Next", Montserrat, Corbel, "URW Gothic", source-sans-pro, sans-serif'],
  classic: ['ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif', '"Iowan Old Style", "Palatino Linotype", "URW Palladio L", P052, Georgia, serif'],
};
const isUS = (c) => !c.business.address.country || c.business.address.country === 'US';
const CATEGORY_LABEL = { renovation: 'Construction & Renovation', plumbing: 'Plumbing', hvac: 'Heating & Cooling', other: 'Other services' };

/** Only allow our own uploads or plain https URLs in src/href/style contexts. */
function safeUrl(u) {
  const s = String(u || '').trim();
  if (/^\/uploads\/[a-z0-9-]+\.(png|jpe?g|webp)$/i.test(s)) return s;
  if (/^\/assets\/photos\/[a-z0-9-]+\.(png|jpe?g|webp)$/i.test(s)) return s;
  if (/^https:\/\/[^\s"'()<>\\]+$/i.test(s)) return s;
  if (/^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?\/[^\s"'()<>\\]*$/i.test(s)) return s; // local Supabase (supabase start) / dev
  return '';
}
const safeLink = (u) => (/^https:\/\/[^\s"'<>\\]+$/i.test(String(u || '').trim()) ? String(u).trim() : '');

function createRenderer(content, opts = {}) {
  const c = content;
  const b = c.business;
  const demo = !!c.site.demoMode;
  const t = (s) => fill(s, c);
  const tel = telHref(b.phone);
  const v = opts.assetVersion || '1';
  const usAddr = isUS(c);
  const formEndpoint = opts.formEndpoint || '/api/leads';
  const base = c.site.baseUrl.replace(/\/+$/, '');
  const abs = (p) => (/^https?:\/\//.test(p) ? p : base + (p.startsWith('/') ? p : '/' + p));

  // Photo slots ("/assets/photos/<slot>.jpg") resolve to an uploaded photo (local folder or Supabase Storage).
  // Not uploaded yet: demo mode shows a labeled placeholder, live sites fall back to the icon design.
  const resolvePhoto = opts.resolvePhoto || ((u) => u);
  const photo = (u) => { const x = safeUrl(u); if (!x || !slotOf(x)) return x; return safeUrl(resolvePhoto(x)); };
  const placeholder = (u, cls) => {
    const slot = slotOf(u); if (!demo || !slot || photo(u)) return '';
    const info = slotInfo(slot);
    return `<span class="${cls} photo-ph" role="img" aria-label="Photo placeholder">${icon('camera')}<strong>Photo: ${esc(slot)}</strong>${info ? `<small>Search: “${esc(info.search)}”</small>` : ''}</span>`;
  };
  const live = (arr) => (arr || []).filter((i) => i && i.published !== false && (demo || !i.sample));
  const services = live(c.services);
  const products = live(c.products);
  const faqs = live(c.faqs).map((f) => ({ q: t(f.q), a: t(f.a) }));
  const reviews = (c.reviews || []).filter((r) => r.published !== false && r.verified === true && r.text && r.author);
  const whyUs = live(c.home.whyUs);
  const steps = live(c.home.processSteps);
  const showAbout = demo || !c.home.aboutSample;
  const areas = b.serviceAreas;
  const city = b.address.city;

  // ---------- small parts ----------
  const phoneBtn = (loc, cls = 'btn btn-outline') =>
    tel ? `<a class="${cls}" href="${tel}" data-track="phone_click" data-loc="${loc}">${icon('phone')}<span>Call ${esc(b.phone)}</span></a>` : '';
  const ctaBtn = (loc, label = t(c.home.primaryCta) || 'Request Service', cls = 'btn btn-accent') =>
    `<a class="${cls}" href="/contact/#quote" data-track="cta_click" data-loc="${loc}">${esc(label)}${icon('arrow')}</a>`;

  function trustPoints() {
    const pts = [];
    for (const l of b.licenses) pts.push({ i: 'award', t: l });
    if (b.insured || b.bonded) pts.push({ i: 'shield', t: b.insured && b.bonded ? 'Bonded & insured' : b.insured ? 'Insured' : 'Bonded' });
    if (/^\d{4}$/.test(b.yearFounded)) pts.push({ i: 'calendar', t: `Serving ${city || 'our community'} since ${b.yearFounded}` });
    if (b.emergencyService) pts.push({ i: 'zap', t: 'Emergency service available' });
    if (b.open247) pts.push({ i: 'clock', t: 'Open 24/7' });
    if (b.financing.enabled) pts.push({ i: 'dollar', t: b.financing.text || 'Financing available' });
    for (const h of b.highlights) pts.push({ i: 'check', t: h });
    return pts;
  }

  function hoursList() {
    if (b.open247) return '<li><span>Every day</span><span>Open 24 hours</span></li>';
    const list = b.hours.filter((h) => h.days.length);
    if (!list.length) return '<li><span>Hours</span><span>Call to confirm</span></li>';
    return list.map((h) => `<li><span>${esc(daysLabel(h.days))}</span><span>${esc(time12(h.opens))} – ${esc(time12(h.closes))}</span></li>`).join('');
  }

  function brand() {
    const logo = safeUrl(c.theme.logo);
    if (logo) return `<img class="brand-logo" src="${esc(logo)}" alt="${esc(b.name)}" height="44">`;
    const initials = b.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
    return `<span class="brand-mark" aria-hidden="true">${esc(initials || '•')}</span><span class="brand-text"><strong>${esc(b.name)}</strong>${b.tagline ? `<small>${esc(b.tagline)}</small>` : ''}</span>`;
  }

  function serviceOptions(selected) {
    const groups = {};
    for (const s of services) (groups[s.category] = groups[s.category] || []).push(s);
    const order = ['renovation', 'plumbing', 'hvac', 'other'].filter((k) => groups[k]);
    const opt = (s) => `<option value="${esc(s.name)}"${selected === s.slug ? ' selected' : ''}>${esc(s.name)}</option>`;
    const body = order.length > 1
      ? order.map((k) => `<optgroup label="${esc(CATEGORY_LABEL[k])}">${groups[k].map(opt).join('')}</optgroup>`).join('')
      : services.map(opt).join('');
    return `<option value="">Choose a service…</option>${body}<option value="Other / not sure">Other / not sure</option>`;
  }

  function leadForm({ loc, heading = 'Request service', sub = '', service = '', compact = false, anchor = true }) {
    const id = (n) => `lf-${loc}-${n}`;
    const urgency = [
      ...(b.emergencyService ? ['Emergency'] : []),
      'As soon as possible', 'Within the next few days', 'Flexible / planning ahead',
    ];
    return `<form class="lead-form${compact ? ' lead-form--compact' : ''}"${anchor ? ' id="quote"' : ''} method="post" action="${esc(formEndpoint)}" data-lead-form data-loc="${esc(loc)}" data-area="${usAddr ? 'zip' : 'area'}" novalidate>
  <div class="form-head"><h2 class="form-title">${esc(heading)}</h2>${sub ? `<p>${esc(sub)}</p>` : ''}</div>
  <div class="form-grid">
    <div class="field"><label for="${id('name')}">Full name <span class="req" aria-hidden="true">*</span></label><input id="${id('name')}" name="name" autocomplete="name" required maxlength="100"></div>
    <div class="field"><label for="${id('phone')}">Phone <span class="req" aria-hidden="true">*</span></label><input id="${id('phone')}" name="phone" type="tel" inputmode="tel" autocomplete="tel" required maxlength="30"></div>
    <div class="field"><label for="${id('email')}">Email <span class="opt">(optional)</span></label><input id="${id('email')}" name="email" type="email" autocomplete="email" maxlength="120"></div>
    <div class="field"><label for="${id('zip')}">${usAddr ? 'ZIP code' : 'Community / area'} <span class="req" aria-hidden="true">*</span></label><input id="${id('zip')}" name="zip" ${usAddr ? 'inputmode="numeric" autocomplete="postal-code" maxlength="10"' : 'autocomplete="address-level3" maxlength="60"'} required></div>
    <div class="field field--full"><label for="${id('service')}">What do you need help with? <span class="req" aria-hidden="true">*</span></label><select id="${id('service')}" name="service" required>${serviceOptions(service)}</select></div>
    <div class="field field--full"><label for="${id('urgency')}">How soon?</label><select id="${id('urgency')}" name="urgency">${urgency.map((u) => `<option>${esc(u)}</option>`).join('')}</select></div>
    <div class="field field--full"><label for="${id('message')}">Describe the problem <span class="opt">(optional)</span></label><textarea id="${id('message')}" name="message" rows="${compact ? 2 : 4}" maxlength="2000"></textarea></div>
  </div>
  <div class="hp" aria-hidden="true"><label>Leave this empty<input name="company_website" tabindex="-1" autocomplete="off"></label></div>
  <input type="hidden" name="form_loc" value="${esc(loc)}"><input type="hidden" name="ts" value="">
  <button class="btn btn-accent btn-lg btn-block" type="submit">Send request${icon('arrow')}</button>
  <p class="form-note">By submitting, you agree ${esc(b.name)} may contact you by phone, text or email about this request. <a href="/privacy/">Privacy policy</a>.</p>
  <div class="form-status" role="status" aria-live="polite"></div>
</form>`;
  }

  const sectionHead = (eyebrow, title, intro) => `<div class="section-head">${eyebrow ? `<p class="eyebrow">${esc(eyebrow)}</p>` : ''}<h2>${esc(title)}</h2>${intro ? `<p class="lead">${esc(intro)}</p>` : ''}</div>`;

  const serviceCard = (s) => { const img = photo(s.image); return `<a class="card service-card${img || placeholder(s.image, 'x') ? ' service-card--photo' : ''}" href="/services/${esc(s.slug)}/">
  ${img ? `<span class="card-media"><img src="${esc(img)}" alt="${esc(s.name)}" loading="lazy" decoding="async"></span>` : placeholder(s.image, 'card-media')}
  <span class="card-icon">${icon(s.icon)}</span>
  <span class="card-kicker">${esc(CATEGORY_LABEL[s.category] || '')}</span>
  <h3>${esc(s.name)}</h3><p>${esc(t(s.summary))}</p>
  <span class="card-link">Learn more${icon('arrow')}</span>${s.sample && demo ? '<span class="sample-tag">Sample</span>' : ''}
</a>`; };

  function servicesGrid(list) {
    return `<div class="grid grid-3">${list.map(serviceCard).join('')}</div>`;
  }

  function faqBlock(list, heading = 'Frequently asked questions') {
    if (!list.length) return '';
    return `<section class="section" aria-labelledby="faq-h"><div class="container narrow">
  <div class="section-head"><h2 id="faq-h">${esc(heading)}</h2></div>
  <div class="faq">${list.map((f) => `<details><summary>${esc(f.q)}</summary><div class="faq-a">${paragraphs(f.a)}</div></details>`).join('')}</div>
</div></section>`;
  }

  function areasBlock() {
    if (!areas.length) return '';
    return `<section class="section section-alt" aria-labelledby="areas-h"><div class="container">
  ${sectionHead('Service area', `Proudly serving ${city || 'our area'} and nearby communities`, '')}
  <ul class="chips">${areas.map((a) => `<li>${icon('pin')}${esc(a)}</li>`).join('')}</ul>
  <p class="center muted small">Not sure if you're in our area? ${tel ? `Call <a href="${tel}" data-track="phone_click" data-loc="areas">${esc(b.phone)}</a>.` : 'Contact us.'}</p>
</div></section>`;
  }

  function reviewsBlock() {
    const google = safeLink(b.social.google);
    if (!reviews.length) {
      return google ? `<section class="section section-tight"><div class="container center"><a class="btn btn-outline" href="${esc(google)}" rel="noopener" target="_blank" data-track="outbound_click" data-loc="reviews">${icon('star')}Read our reviews on Google${icon('external')}</a></div></section>` : '';
    }
    const card = (r) => {
      const src = safeLink(r.sourceUrl);
      const stars = r.rating ? `<div class="stars" role="img" aria-label="${r.rating} out of 5 stars">${Array.from({ length: 5 }, (_, i) => `<span class="${i < r.rating ? 'on' : ''}">${icon('star')}</span>`).join('')}</div>` : '';
      const meta = [r.source, r.date].filter(Boolean).map(esc).join(' · ');
      return `<figure class="card review">${stars}<blockquote>${paragraphs(r.text)}</blockquote><figcaption><strong>${esc(r.author)}</strong>${meta ? `<span>${src ? `<a href="${esc(src)}" rel="noopener nofollow" target="_blank">${meta}</a>` : meta}</span>` : ''}</figcaption></figure>`;
    };
    return `<section class="section" aria-labelledby="rev-h"><div class="container">
  <div class="section-head"><h2 id="rev-h">${esc(t(c.reviewsHeading))}</h2></div>
  <div class="grid grid-3">${reviews.slice(0, 6).map(card).join('')}</div>
  ${google ? `<p class="center"><a class="btn btn-outline" href="${esc(google)}" rel="noopener" target="_blank" data-track="outbound_click" data-loc="reviews">More reviews on Google${icon('external')}</a></p>` : ''}
</div></section>`;
  }

  function productsGrid(list) {
    return `<div class="grid grid-3">${list.map((p) => {
      const img = photo(p.image);
      const price = p.price ? `<p class="price">${esc(p.price)}</p>` : '';
      return `<article class="card product">${img ? `<img src="${esc(img)}" alt="" loading="lazy" class="product-img">` : ''}
  ${p.category ? `<span class="card-kicker">${esc(p.category)}</span>` : ''}<h3>${esc(p.name)}</h3>${paragraphs(t(p.description))}
  ${price}${p.priceNote ? `<p class="price-note">${esc(p.priceNote)}</p>` : ''}
  <a class="btn btn-outline btn-sm" href="/contact/#quote" data-track="cta_click" data-loc="product">${esc(p.ctaLabel || 'Ask about this')}</a>${p.sample && demo ? '<span class="sample-tag">Sample</span>' : ''}
</article>`;
    }).join('')}</div>`;
  }

  function ctaBand(loc) {
    return `<section class="cta-band"><div class="container cta-inner">
  <div><h2>${esc(t(c.home.ctaHeading))}</h2><p>${esc(t(c.home.ctaText))}</p></div>
  <div class="cta-actions">${phoneBtn(loc + '_cta', 'btn btn-light btn-lg')}${ctaBtn(loc + '_cta', undefined, 'btn btn-accent btn-lg')}</div>
</div></section>`;
  }

  // ---------- layout ----------
  function layout({ path, title, description, main, jsonld = [], noindex = false, bodyClass = '' }) {
    const fullTitle = title;
    const fonts = FONT_STACKS[c.theme.font] || FONT_STACKS.system;
    const ogImg = photo(c.theme.ogImage) || photo(c.theme.heroImage) || safeUrl(c.theme.logo);
    const robots = demo || noindex ? '<meta name="robots" content="noindex, nofollow">' : '';
    const nav = [
      ['/services/', 'Services'],
      ...(products.length ? [['/products/', 'Products & Plans']] : []),
      ['/about/', 'About'],
      ['/contact/', 'Contact'],
    ];
    const cfg = {
      ga4Id: c.analytics.ga4Id, gtmId: c.analytics.gtmId, metaPixelId: c.analytics.metaPixelId,
      requireConsent: !!c.analytics.requireConsent, successUrl: '/thank-you/', endpoint: formEndpoint,
      phone: b.phone,
    };
    const ld = jsonld.filter(Boolean).map((d) => `<script type="application/ld+json">${jsonScript(d)}</script>`).join('\n');
    const navLinks = nav.map(([href, label]) => `<li><a href="${href}"${path.startsWith(href) ? ' aria-current="page"' : ''}>${label}</a></li>`).join('');

    return `<!doctype html>
<html lang="${esc(c.site.language || 'en-US')}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(abs(path))}">
${robots}
<meta name="theme-color" content="${esc(c.theme.dark)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(b.name)}">
<meta property="og:title" content="${esc(fullTitle)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(abs(path))}">
${ogImg ? `<meta property="og:image" content="${esc(abs(ogImg))}">\n<meta name="twitter:card" content="summary_large_image">` : '<meta name="twitter:card" content="summary">'}
${c.seo.googleSiteVerification ? `<meta name="google-site-verification" content="${esc(c.seo.googleSiteVerification)}">` : ''}
${c.seo.bingSiteVerification ? `<meta name="msvalidate.01" content="${esc(c.seo.bingSiteVerification)}">` : ''}
<link rel="icon" href="${safeUrl(c.theme.logo) ? esc(c.theme.logo) : '/assets/favicon.svg'}">
<link rel="stylesheet" href="/assets/site.css?v=${esc(v)}">
<style>:root{--primary:${c.theme.primary};--accent:${c.theme.accent};--dark:${c.theme.dark};--radius:${c.theme.radius}px;--font-body:${fonts[0]};--font-head:${fonts[1] || fonts[0]}}</style>
${ld}
</head>
<body class="${esc(bodyClass)}">
<a class="skip-link" href="#main">Skip to content</a>
${demo ? '<div class="demo-bar" role="note"><strong>Demo preview.</strong> Sample content only — not a real business. Hidden from search engines.</div>' : ''}
${b.emergencyService && tel ? `<div class="top-bar"><div class="container">${icon('zap')}<span>${esc(t(b.emergencyNote) || 'Emergency service available.')}</span> <a href="${tel}" data-track="phone_click" data-loc="topbar">Call ${esc(b.phone)}</a></div></div>` : ''}
<header class="site-header" data-header>
  <div class="container header-inner">
    <a class="brand" href="/" aria-label="${esc(b.name)} home">${brand()}</a>
    <nav class="site-nav" id="site-nav" aria-label="Main"><ul>${navLinks}</ul>
      <div class="nav-mobile-extra">${phoneBtn('nav', 'btn btn-outline btn-block')}${ctaBtn('nav', undefined, 'btn btn-accent btn-block')}</div>
    </nav>
    <div class="header-actions">
      ${tel ? `<a class="header-phone" href="${tel}" data-track="phone_click" data-loc="header">${icon('phone')}<span><small>Call us</small>${esc(b.phone)}</span></a>` : ''}
      ${ctaBtn('header', undefined, 'btn btn-accent header-cta')}
      <button class="nav-toggle" type="button" aria-expanded="false" aria-controls="site-nav" aria-label="Open menu" data-nav-toggle>${icon('menu', 'icon i-open')}${icon('x', 'icon i-close')}</button>
    </div>
  </div>
</header>
<main id="main">
${main}
</main>
<footer class="site-footer">
  <div class="container footer-grid">
    <div class="footer-brand">
      <a class="brand brand--footer" href="/">${brand()}</a>
      ${b.tagline ? `<p>${esc(b.tagline)}${city ? ` in ${esc(city)}${b.address.region ? ', ' + esc(b.address.region) : ''}` : ''}</p>` : ''}
      ${b.licenses.length ? `<p class="small">${b.licenses.map(esc).join(' · ')}</p>` : ''}
      ${socialLinks()}
    </div>
    <div><h2 class="footer-h">Services</h2><ul class="footer-links">${services.slice(0, 8).map((s) => `<li><a href="/services/${esc(s.slug)}/">${esc(s.name)}</a></li>`).join('')}</ul></div>
    <div><h2 class="footer-h">Contact</h2><ul class="footer-contact">
      ${tel ? `<li>${icon('phone')}<a href="${tel}" data-track="phone_click" data-loc="footer">${esc(b.phone)}</a></li>` : ''}
      ${b.email ? `<li>${icon('mail')}<a href="mailto:${esc(b.email)}" data-track="email_click" data-loc="footer">${esc(b.email)}</a></li>` : ''}
      <li>${icon('pin')}<span>${addressText()}</span></li>
    </ul></div>
    <div><h2 class="footer-h">Hours</h2><ul class="hours">${hoursList()}</ul>${b.hoursNote ? `<p class="small">${esc(t(b.hoursNote))}</p>` : ''}</div>
  </div>
  <div class="container footer-bottom">
    <p>© ${new Date().getFullYear()} ${esc(b.legalName || b.name)}. All rights reserved.</p>
    <p><a href="/privacy/">Privacy policy</a></p>
  </div>
</footer>
<div class="mobile-bar" aria-label="Quick actions">
  ${tel ? `<a href="${tel}" class="mb-call" data-track="phone_click" data-loc="mobile_bar">${icon('phone')}Call now</a>` : ''}
  <a href="/contact/#quote" class="mb-quote" data-track="cta_click" data-loc="mobile_bar">${icon('calendar')}${esc(t(c.home.primaryCta) || 'Request Service')}</a>
</div>
<div class="consent" data-consent hidden role="dialog" aria-live="polite" aria-label="Cookie preferences">
  <p>We use cookies to understand how visitors use this site and to measure advertising. <a href="/privacy/">Learn more</a>.</p>
  <div><button class="btn btn-sm btn-outline" type="button" data-consent-choice="deny">Decline</button><button class="btn btn-sm btn-accent" type="button" data-consent-choice="grant">Accept</button></div>
</div>
<script type="application/json" id="site-config">${jsonScript(cfg)}</script>
<script src="/assets/site.js?v=${esc(v)}" defer></script>
</body>
</html>`;
  }

  function addressText() {
    const a = b.address;
    if (b.showAddress && a.street) return esc(`${a.street}, ${a.city}, ${a.region} ${a.postalCode}`.trim());
    return esc(`Serving ${[a.city, a.region].filter(Boolean).join(', ')}${areas.length > 1 ? ' & surrounding areas' : ''}`);
  }

  function socialLinks() {
    const names = { google: 'Google', facebook: 'Facebook', instagram: 'Instagram', yelp: 'Yelp', nextdoor: 'Nextdoor', bbb: 'BBB' };
    const items = Object.entries(b.social || {}).map(([k, u]) => [names[k] || k, safeLink(u)]).filter(([, u]) => u);
    if (!items.length) return '';
    return `<ul class="social">${items.map(([n, u]) => `<li><a href="${esc(u)}" rel="noopener" target="_blank" data-track="outbound_click" data-loc="footer_social">${esc(n)}</a></li>`).join('')}</ul>`;
  }

  const pageTitle = (s) => t(String(c.seo.titleTemplate || '%s').replace('%s', s));
  const lbJson = () => seo.localBusiness(c, abs);

  // ---------- pages ----------
  function home() {
    const hero = photo(c.theme.heroImage);
    const pts = trustPoints();
    const featured = services.filter((s) => s.featured);
    const list = (featured.length >= 3 ? featured : services).slice(0, 6);
    const main = `
<section class="hero${hero ? ' hero--image' : ''}"${hero ? ` style="--hero-img:url('${esc(hero)}')"` : ''}>
  <div class="container hero-grid">
    <div class="hero-copy">
      ${c.home.heroEyebrow ? `<p class="eyebrow eyebrow--light">${icon('pin')}${esc(t(c.home.heroEyebrow))}</p>` : ''}
      <h1>${esc(t(c.home.heroHeadline))}</h1>
      <p class="hero-sub">${esc(t(c.home.heroSubhead))}</p>
      <div class="hero-actions">${phoneBtn('hero', 'btn btn-light btn-lg')}<a class="btn btn-ghost-light btn-lg" href="/services/" data-track="cta_click" data-loc="hero_services">View services</a></div>
      ${!hero && slotOf(c.theme.heroImage) && demo ? `<p class="hero-ph">${icon('camera')}Hero photo slot “${esc(slotOf(c.theme.heroImage))}” is empty. Search: “${esc((slotInfo(slotOf(c.theme.heroImage)) || {}).search || '')}”</p>` : ''}
      ${pts.length ? `<ul class="trust">${pts.map((p) => `<li>${icon(p.i)}${esc(p.t)}</li>`).join('')}</ul>` : ''}
      ${hoursSummary()}
    </div>
    <div class="hero-form">${leadForm({ loc: 'hero', heading: t(c.home.primaryCta) || 'Request service', sub: 'Send a few details and we\'ll follow up to schedule.', compact: true })}</div>
  </div>
</section>

<section class="section" aria-labelledby="svc-h"><div class="container">
  <div class="section-head"><p class="eyebrow">Services</p><h2 id="svc-h">${esc(t(c.home.servicesHeading))}</h2>${c.home.servicesIntro ? `<p class="lead">${esc(t(c.home.servicesIntro))}</p>` : ''}</div>
  ${servicesGrid(list)}
  ${services.length > list.length ? `<p class="center"><a class="btn btn-outline" href="/services/">See all ${services.length} services${icon('arrow')}</a></p>` : ''}
</div></section>

${whyUs.length ? (photo(c.home.whyImage) || placeholder(c.home.whyImage, 'x') ? `<section class="section section-alt" aria-labelledby="why-h"><div class="container why-split">
  ${photo(c.home.whyImage) ? `<figure class="why-media"><img src="${esc(photo(c.home.whyImage))}" alt="" loading="lazy" decoding="async"></figure>` : placeholder(c.home.whyImage, 'why-media')}
  <div><h2 id="why-h">${esc(t(c.home.whyHeading))}</h2>
  <div class="grid grid-2">${whyUs.map((w) => `<div class="feature"><span class="feature-icon">${icon(w.icon || 'check')}</span><h3>${esc(t(w.title))}</h3><p>${esc(t(w.text))}</p>${w.sample && demo ? '<span class="sample-tag">Sample</span>' : ''}</div>`).join('')}</div></div>
</div></section>` : `<section class="section section-alt" aria-labelledby="why-h"><div class="container">
  <div class="section-head"><h2 id="why-h">${esc(t(c.home.whyHeading))}</h2></div>
  <div class="grid grid-4">${whyUs.map((w) => `<div class="feature"><span class="feature-icon">${icon(w.icon || 'check')}</span><h3>${esc(t(w.title))}</h3><p>${esc(t(w.text))}</p>${w.sample && demo ? '<span class="sample-tag">Sample</span>' : ''}</div>`).join('')}</div>
</div></section>`) : ''}

${steps.length ? `<section class="section" aria-labelledby="how-h"><div class="container">
  <div class="section-head"><h2 id="how-h">${esc(t(c.home.processHeading))}</h2></div>
  <ol class="steps">${steps.map((s, i) => `<li><span class="step-n">${i + 1}</span><h3>${esc(t(s.title))}</h3><p>${esc(t(s.text))}</p></li>`).join('')}</ol>
</div></section>` : ''}

${products.length ? `<section class="section section-alt" aria-labelledby="prod-h"><div class="container">
  <div class="section-head"><h2 id="prod-h">${esc(t(c.productsHeading))}</h2>${c.productsIntro ? `<p class="lead">${esc(t(c.productsIntro))}</p>` : ''}</div>
  ${productsGrid(products.slice(0, 3))}
  ${products.length > 3 ? `<p class="center"><a class="btn btn-outline" href="/products/">View all${icon('arrow')}</a></p>` : ''}
</div></section>` : ''}

${reviewsBlock()}
${aboutTeaser()}
${areasBlock()}
${faqBlock(faqs)}
${ctaBand('home')}`;
    return layout({
      path: '/', title: t(c.seo.homeTitle), description: t(c.seo.homeDescription), main,
      jsonld: [lbJson(), seo.faqPage(faqs)], bodyClass: 'page-home',
    });
  }

  function hoursSummary() {
    if (b.open247) return `<p class="hero-hours">${icon('clock')}Open 24 hours, 7 days a week</p>`;
    const h = b.hours.filter((x) => x.days.length);
    if (!h.length) return '';
    return `<p class="hero-hours">${icon('clock')}${h.map((x) => `${esc(daysLabel(x.days))} ${esc(time12(x.opens))}–${esc(time12(x.closes))}`).join(' · ')}</p>`;
  }

  function aboutTeaser() {
    if (!showAbout) return '';
    const img = photo(c.home.aboutImage);
    const first = String(t(c.home.aboutText)).split(/\n\s*\n/)[0];
    return `<section class="section" aria-labelledby="about-h"><div class="container split${img ? '' : ' split--single'}">
  ${img ? `<img class="split-img" src="${esc(img)}" alt="" loading="lazy">` : ''}
  <div class="about-copy"><p class="eyebrow">About us</p><h2 id="about-h">${esc(t(c.home.aboutHeading))}</h2>${paragraphs(first)}
  <p><a class="text-link" href="/about/">More about us${icon('arrow')}</a></p>${c.home.aboutSample && demo ? '<span class="sample-tag">Sample</span>' : ''}</div>
</div></section>`;
  }

  function pageHero(title, intro, crumbs) {
    return `<section class="page-hero"><div class="container">
  <nav class="crumbs" aria-label="Breadcrumb"><ol>${crumbs.map((cr, i) => i === crumbs.length - 1 ? `<li aria-current="page">${esc(cr.name)}</li>` : `<li><a href="${cr.path}">${esc(cr.name)}</a></li>`).join('')}</ol></nav>
  <h1>${esc(title)}</h1>${intro ? `<p class="hero-sub">${esc(intro)}</p>` : ''}
</div></section>`;
  }

  function servicesIndex() {
    const groups = ['renovation', 'plumbing', 'hvac', 'other'].map((k) => [k, services.filter((s) => s.category === k)]).filter(([, l]) => l.length);
    const crumbs = [{ name: 'Home', path: '/' }, { name: 'Services', path: '/services/' }];
    const main = `${pageHero(`Services${city ? ' in ' + city : ''}`, t(c.home.servicesIntro), crumbs)}
${groups.map(([k, l]) => `<section class="section"><div class="container">${groups.length > 1 ? `<div class="section-head section-head--left"><h2>${esc(CATEGORY_LABEL[k])}</h2></div>` : ''}${servicesGrid(l)}</div></section>`).join('')}
${areasBlock()}
${ctaBand('services')}`;
    return layout({
      path: '/services/', title: pageTitle(`Plumbing & HVAC Services${city ? ' in ' + city : ''}`),
      description: t(`Services offered by {business}${city ? ' in {city}, {region}' : ''}: ${services.slice(0, 5).map((s) => s.name).join(', ')} and more.`),
      main, jsonld: [lbJson(), seo.breadcrumbs(crumbs, abs)],
    });
  }

  function serviceDetail(s) {
    const crumbs = [{ name: 'Home', path: '/' }, { name: 'Services', path: '/services/' }, { name: s.name, path: `/services/${s.slug}/` }];
    const sfaqs = (s.faqs || []).map((f) => ({ q: t(f.q), a: t(f.a) }));
    const related = services.filter((x) => x.id !== s.id && x.category === s.category).slice(0, 3);
    const main = `${pageHero(`${s.name}${city ? ' in ' + city : ''}`, t(s.summary), crumbs)}
<section class="section"><div class="container with-aside">
  <article class="prose">
    ${photo(s.image) ? `<figure class="prose-media"><img src="${esc(photo(s.image))}" alt="${esc(s.name)}" decoding="async"></figure>` : placeholder(s.image, 'prose-media')}
    ${s.sample && demo ? '<p class="sample-note">Sample service description — the business must review and edit before launch.</p>' : ''}
    ${paragraphs(t(s.description))}
    ${s.bullets.length ? `<h2>${esc(t(s.bulletsHeading) || 'What we handle')}</h2><ul class="checklist">${s.bullets.map((x) => `<li>${icon('check')}${esc(t(x))}</li>`).join('')}</ul>` : ''}
    <div class="inline-cta">${phoneBtn('service_body', 'btn btn-primary')}${ctaBtn('service_body', undefined, 'btn btn-outline')}</div>
    ${areas.length ? `<h2>Areas served</h2><p>We provide ${esc(s.name.toLowerCase())} in ${esc(areas.join(', '))}.</p>` : ''}
  </article>
  <aside class="aside-sticky">${leadForm({ loc: 'service', heading: `Request ${s.name.toLowerCase()}`, service: s.slug, compact: true })}</aside>
</div></section>
${faqBlock(sfaqs, `${s.name} FAQs`)}
${related.length ? `<section class="section section-alt"><div class="container"><div class="section-head"><h2>Related services</h2></div>${servicesGrid(related)}</div></section>` : ''}
${ctaBand('service')}`;
    return layout({
      path: `/services/${s.slug}/`,
      title: s.seoTitle ? t(s.seoTitle) : pageTitle(`${s.name}${city ? ' in ' + city + (b.address.region ? ', ' + b.address.region : '') : ''}`),
      description: s.seoDescription ? t(s.seoDescription) : `${t(s.summary)} ${tel ? `Call ${b.phone} or request service online.` : ''}`.trim(),
      main, jsonld: [lbJson(), seo.service(s, c, abs), seo.breadcrumbs(crumbs, abs), seo.faqPage(sfaqs)],
    });
  }

  function productsPage() {
    const crumbs = [{ name: 'Home', path: '/' }, { name: 'Products & Plans', path: '/products/' }];
    const main = `${pageHero(t(c.productsHeading), t(c.productsIntro), crumbs)}
<section class="section"><div class="container">${productsGrid(products)}</div></section>${ctaBand('products')}`;
    return layout({ path: '/products/', title: pageTitle(t(c.productsHeading)), description: t(c.productsIntro) || t(c.seo.homeDescription), main, jsonld: [seo.breadcrumbs(crumbs, abs)] });
  }

  function about() {
    const crumbs = [{ name: 'Home', path: '/' }, { name: 'About', path: '/about/' }];
    const img = photo(c.home.aboutImage);
    const pts = trustPoints();
    const main = `${pageHero(t(c.home.aboutHeading), '', crumbs)}
<section class="section"><div class="container split${img ? '' : ' split--single'}">
  ${img ? `<img class="split-img" src="${esc(img)}" alt="" loading="lazy">` : ''}
  <div class="prose">${showAbout ? paragraphs(t(c.home.aboutText)) : ''}${c.home.aboutSample && demo ? '<p class="sample-note">Sample text — replace with the real story before launch.</p>' : ''}
  ${pts.length ? `<h2>Credentials & details</h2><ul class="checklist">${pts.map((p) => `<li>${icon('check')}${esc(p.t)}</li>`).join('')}</ul>` : ''}</div>
</div></section>
${whyUs.length ? `<section class="section section-alt"><div class="container"><div class="section-head"><h2>${esc(t(c.home.whyHeading))}</h2></div><div class="grid grid-4">${whyUs.map((w) => `<div class="feature"><span class="feature-icon">${icon(w.icon || 'check')}</span><h3>${esc(t(w.title))}</h3><p>${esc(t(w.text))}</p></div>`).join('')}</div></div></section>` : ''}
${reviewsBlock()}${areasBlock()}${ctaBand('about')}`;
    return layout({ path: '/about/', title: pageTitle('About Us'), description: t(`Learn about {business}, serving ${city ? '{city}, {region}' : 'our community'}${areas.length > 1 ? ' and nearby areas' : ''}.`), main, jsonld: [lbJson(), seo.breadcrumbs(crumbs, abs)] });
  }

  function contact() {
    const crumbs = [{ name: 'Home', path: '/' }, { name: 'Contact', path: '/contact/' }];
    const a = b.address;
    const mapQ = encodeURIComponent(b.showAddress && a.street ? `${b.name} ${a.street} ${a.city} ${a.region}` : `${a.city} ${a.region}`);
    const main = `${pageHero('Contact us', `Call ${b.phone || 'us'} or send a request and we'll follow up to schedule.`, crumbs)}
<section class="section"><div class="container with-aside with-aside--form-first">
  <div class="contact-form">${leadForm({ loc: 'contact', heading: 'Request service', sub: 'Required fields are marked with *.' })}</div>
  <aside class="contact-info">
    <div class="card">
      <h2 class="h3">Get in touch</h2>
      <ul class="footer-contact footer-contact--dark">
        ${tel ? `<li>${icon('phone')}<a href="${tel}" data-track="phone_click" data-loc="contact_page">${esc(b.phone)}</a></li>` : ''}
        ${b.email ? `<li>${icon('mail')}<a href="mailto:${esc(b.email)}" data-track="email_click" data-loc="contact_page">${esc(b.email)}</a></li>` : ''}
        <li>${icon('pin')}<span>${addressText()}</span></li>
      </ul>
      <a class="text-link" href="https://www.google.com/maps/search/?api=1&amp;query=${mapQ}" rel="noopener" target="_blank">Open in Google Maps${icon('external')}</a>
    </div>
    <div class="card"><h2 class="h3">Hours</h2><ul class="hours hours--dark">${hoursList()}</ul>${b.hoursNote ? `<p class="small">${esc(t(b.hoursNote))}</p>` : ''}</div>
    ${areas.length ? `<div class="card"><h2 class="h3">Service areas</h2><ul class="chips chips--left">${areas.map((x) => `<li>${icon('pin')}${esc(x)}</li>`).join('')}</ul></div>` : ''}
  </aside>
</div></section>`;
    return layout({ path: '/contact/', title: pageTitle('Contact & Request Service'), description: t(`Contact {business}. Call {phone} or request plumbing or HVAC service online${city ? ' in {city}, {region}' : ''}.`), main, jsonld: [lbJson(), seo.breadcrumbs(crumbs, abs)] });
  }

  function thankYou() {
    const main = `<section class="section thanks"><div class="container narrow center" data-conversion="lead">
  <span class="thanks-icon">${icon('check')}</span>
  <h1>Thanks — we received your request</h1>
  <p class="lead">We'll follow up using the contact details you provided.${tel ? ` If it's urgent, call us now at <a href="${tel}" data-track="phone_click" data-loc="thank_you">${esc(b.phone)}</a>.` : ''}</p>
  <p><a class="btn btn-outline" href="/">Back to home</a></p>
</div></section>`;
    return layout({ path: '/thank-you/', title: pageTitle('Request received'), description: 'Thank you for your request.', main, noindex: true });
  }

  function privacy() {
    const crumbs = [{ name: 'Home', path: '/' }, { name: 'Privacy policy', path: '/privacy/' }];
    const analyticsUsed = c.analytics.ga4Id || c.analytics.gtmId || c.analytics.metaPixelId;
    const main = `${pageHero('Privacy policy', '', crumbs)}
<section class="section"><div class="container narrow prose">
  ${!c.site.privacyReviewed ? '<p class="sample-note">Template policy — have the business (and its legal advisor, if needed) review this page before launch.</p>' : ''}
  <p>This policy explains how ${esc(b.legalName || b.name)} ("we") collects and uses information through this website.</p>
  <h2>Information you give us</h2>
  <p>When you submit a service request we collect the details you enter, such as your name, phone number, email, ${usAddr ? 'ZIP code' : 'community or area'} and a description of the problem. We use this information only to respond to your request, schedule and provide service, and keep records of our work for you.</p>
  <h2>Information collected automatically</h2>
  <p>Our web server keeps standard technical logs (such as IP address and browser type) for security and troubleshooting. ${analyticsUsed ? 'With your consent, we also use analytics and advertising tools (such as Google Analytics, Google Tag Manager or Meta Pixel) that use cookies to measure site usage and the effectiveness of our advertising. You can decline these cookies in the banner shown on your first visit, or by clearing your browser storage.' : 'We do not currently use third-party analytics or advertising cookies.'}</p>
  <h2>Sharing</h2>
  <p>We do not sell your personal information. We share it only with service providers that help us run our business (for example, website hosting, scheduling or communication tools), or when required by law.</p>
  <h2>Contact preferences</h2>
  <p>If you no longer want to be contacted, tell us by phone or email and we'll update our records. You can reply STOP to any text message to opt out of texts.</p>
  <h2>Your choices</h2>
  <p>You may ask us to access, correct or delete the personal information we hold about you by contacting us${b.email ? ` at <a href="mailto:${esc(b.email)}">${esc(b.email)}</a>` : ''}${b.phone ? ` or ${esc(b.phone)}` : ''}.</p>
  ${c.legal.privacyExtra ? paragraphs(t(c.legal.privacyExtra)) : ''}
  <p class="small muted">Last updated: ${esc((c.meta.updatedAt || new Date().toISOString()).slice(0, 10))}</p>
</div></section>`;
    return layout({ path: '/privacy/', title: pageTitle('Privacy Policy'), description: t('Privacy policy for {business}.'), main, jsonld: [seo.breadcrumbs(crumbs, abs)] });
  }

  function notFound() {
    const main = `<section class="section"><div class="container narrow center">
  <h1>Page not found</h1><p class="lead">The page you're looking for doesn't exist or has moved.</p>
  <div class="inline-cta inline-cta--center"><a class="btn btn-outline" href="/">Go to homepage</a>${phoneBtn('404', 'btn btn-primary')}</div>
  <div class="section-tight">${servicesGrid(services.slice(0, 3))}</div>
</div></section>`;
    return layout({ path: '/404', title: pageTitle('Page not found'), description: 'Page not found.', main, noindex: true });
  }

  // Page registry shared by server + static build.
  const pages = [
    { path: '/', render: home, sitemap: true, priority: '1.0' },
    { path: '/services/', render: servicesIndex, sitemap: true, priority: '0.9' },
    ...services.map((s) => ({ path: `/services/${s.slug}/`, render: () => serviceDetail(s), sitemap: true, priority: '0.8' })),
    ...(products.length ? [{ path: '/products/', render: productsPage, sitemap: true, priority: '0.6' }] : []),
    { path: '/about/', render: about, sitemap: true, priority: '0.6' },
    { path: '/contact/', render: contact, sitemap: true, priority: '0.8' },
    { path: '/privacy/', render: privacy, sitemap: true, priority: '0.2' },
    { path: '/thank-you/', render: thankYou, sitemap: false },
  ];
  const lastmod = (c.meta.updatedAt || '').slice(0, 10);
  return {
    pages,
    notFound,
    sitemap: () => seo.sitemap(pages, abs, lastmod),
    robots: () => seo.robots(c, abs),
  };
}

module.exports = { createRenderer, safeUrl };
