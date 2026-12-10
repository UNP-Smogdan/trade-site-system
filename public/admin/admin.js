/* Trade Site System — admin dashboard (vanilla JS, no build step).
 * Forms are generated from the SCHEMA below: to add an editable field,
 * add it to content.json defaults and describe it here. */
(function () {
  'use strict';

  // ------------------------------------------------------------------ utils
  const $ = (s, r = document) => r.querySelector(s);
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'html') throw new Error('no html');
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) el.append(kid.nodeType ? kid : String(kid));
    return el;
  }
  const S = { session: null, content: null, base: '', dirty: false, view: 'dashboard', leads: [], leadFilter: 'all', leadQuery: '' };
  let uidN = 0; const fid = () => 'f' + (++uidN);
  const rid = () => Math.random().toString(16).slice(2, 14);
  const fmtDate = (iso) => { if (!iso) return ''; const d = new Date(iso); return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) + ' ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); };

  async function api(method, url, body) {
    const opt = { method, headers: { Accept: 'application/json' }, credentials: 'same-origin' };
    if (S.session) opt.headers['X-CSRF-Token'] = S.session.csrf;
    if (body !== undefined) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
    const r = await fetch('/admin/api' + url, opt);
    let j = {}; try { j = await r.json(); } catch (e) {}
    if (r.status === 401 && url !== '/login') { showLogin(); throw new Error('Signed out'); }
    if (!r.ok) throw new Error(j.error || 'Request failed');
    return j;
  }
  let toastT;
  function toast(msg, err) { const t = $('#toast'); t.textContent = msg; t.className = 'toast show' + (err ? ' err' : ''); clearTimeout(toastT); toastT = setTimeout(() => (t.className = 'toast'), 2600); }
  function markDirty() { S.dirty = true; $('#savebar').hidden = false; }
  function clearDirty() { S.dirty = false; $('#savebar').hidden = true; }

  // ------------------------------------------------------------------ schema
  const ICONS = ['droplet', 'pipe', 'heater', 'wrench', 'snowflake', 'wind', 'flame', 'thermometer', 'fan', 'calendar', 'shield', 'check', 'clock', 'home', 'chat', 'dollar', 'zap', 'award', 'users', 'clipboard', 'sparkle', 'star', 'pin', 'phone', 'mail'];
  const SAMPLE = { k: 'sample', type: 'sample' };
  const PUBLISHED = { k: 'published', type: 'checkbox', label: 'Show on website', def: true };
  const TOKENS = 'You can use {business}, {city}, {region} and {phone} — they fill in automatically.';

  const F = {
    business: [
      { type: 'heading', label: 'Basics' },
      { k: 'name', label: 'Business name', req: true },
      { k: 'legalName', label: 'Legal name (if different)', help: 'Shown in the footer copyright and privacy policy.' },
      { k: 'tagline', label: 'Tagline', help: 'Short descriptor, e.g. "Plumbing, Heating & Cooling".' },
      { k: 'phone', label: 'Main phone', type: 'tel', req: true, help: 'Used for every tap-to-call button. Use a call-tracking number here if you use one.' },
      { k: 'email', label: 'Public email', type: 'email' },
      { k: 'yearFounded', label: 'Year founded', help: 'Leave blank if unsure. Shown as "Serving … since YEAR".' },
      { type: 'heading', label: 'Location & service area' },
      { k: 'address', type: 'group', label: 'Address', full: true, fields: [
        { k: 'street', label: 'Street address' }, { k: 'city', label: 'City', req: true },
        { k: 'region', label: 'State / parish / region', req: true }, { k: 'postalCode', label: 'ZIP / postal code' }, { k: 'country', label: 'Country code', help: 'Two letters: US, JM, CA… Outside the US the form asks for community/area instead of ZIP.' },
      ] },
      { k: 'showAddress', type: 'checkbox', label: 'Show street address publicly', help: 'Leave off if you work from home or are a service-area business (no storefront).', full: true },
      { k: 'serviceAreas', type: 'tags', label: 'Service areas (one per line)', help: 'Real cities, towns or neighborhoods you serve.', full: true },
      { type: 'heading', label: 'Hours & availability' },
      { k: 'open247', type: 'checkbox', label: 'Open 24/7', full: true },
      { k: 'hours', type: 'list', label: 'Business hours', full: true, itemLabel: (i) => (i.days || []).join(', ') || 'New hours row', create: () => ({ days: ['Mo', 'Tu', 'We', 'Th', 'Fr'], opens: '08:00', closes: '17:00' }), fields: [
        { k: 'days', type: 'days', label: 'Days', full: true }, { k: 'opens', type: 'time', label: 'Opens' }, { k: 'closes', type: 'time', label: 'Closes' },
      ] },
      { k: 'hoursNote', label: 'Hours note', help: 'Optional, e.g. "After-hours calls answered by our on-call technician."', full: true },
      { k: 'emergencyService', type: 'checkbox', label: 'We offer emergency service', help: 'Only turn on if true. Shows an emergency banner and an "Emergency" form option.', full: true },
      { k: 'emergencyNote', label: 'Emergency banner text', full: true },
      { type: 'heading', label: 'Credentials' },
      { k: 'licenses', type: 'tags', label: 'License numbers (one per line)', help: 'E.g. "Plumbing Contractor Lic. #12345". Enter exactly as issued.' },
      { k: 'highlights', type: 'tags', label: 'Other true highlights (one per line)', help: 'E.g. "Family owned". Only add things you can back up.' },
      { k: 'insured', type: 'checkbox', label: 'Insured' }, { k: 'bonded', type: 'checkbox', label: 'Bonded' },
      { k: 'priceRange', label: 'Price range (optional)', help: 'Used in search data only, e.g. "$$".' },
      { k: 'financing', type: 'group', label: 'Financing', full: true, fields: [
        { k: 'enabled', type: 'checkbox', label: 'We offer financing', full: true }, { k: 'text', label: 'Financing label', help: 'e.g. "Financing available (subject to approval)"' }, { k: 'url', type: 'url', label: 'Financing application link' },
      ] },
      { type: 'heading', label: 'Online profiles' },
      { k: 'social', type: 'group', label: 'Profile links (https://…)', full: true, fields: [
        { k: 'google', type: 'url', label: 'Google Business Profile' }, { k: 'facebook', type: 'url', label: 'Facebook' }, { k: 'instagram', type: 'url', label: 'Instagram' },
        { k: 'yelp', type: 'url', label: 'Yelp' }, { k: 'nextdoor', type: 'url', label: 'Nextdoor' }, { k: 'bbb', type: 'url', label: 'BBB' },
      ] },
    ],
    home: [
      { type: 'note', text: TOKENS },
      { type: 'heading', label: 'Hero (top of homepage)' },
      { k: 'heroEyebrow', label: 'Small label above headline' }, { k: 'primaryCta', label: 'Main button text' },
      { k: 'heroHeadline', label: 'Headline', full: true, help: 'Include your main service and city for SEO.' },
      { k: 'heroSubhead', type: 'textarea', label: 'Sub-headline', full: true },
      { type: 'heading', label: 'Services section' },
      { k: 'servicesHeading', label: 'Heading' }, { k: 'servicesIntro', label: 'Intro text' },
      { type: 'heading', label: 'What to expect' },
      { k: 'whyHeading', label: 'Heading', full: true },
      { k: 'whyImage', type: 'image', label: 'Section photo (optional)', full: true, help: 'Shown beside the points. Leave empty for a 4-column layout.' },
      { k: 'whyUs', type: 'list', label: 'Points', full: true, itemLabel: (i) => i.title, create: () => ({ id: rid(), icon: 'check', title: '', text: '' }), fields: [
        SAMPLE, { k: 'title', label: 'Title' }, { k: 'icon', type: 'select', label: 'Icon', options: ICONS }, { k: 'text', type: 'textarea', label: 'Text', full: true },
      ] },
      { type: 'heading', label: 'How it works' },
      { k: 'processHeading', label: 'Heading', full: true },
      { k: 'processSteps', type: 'list', label: 'Steps', full: true, itemLabel: (i) => i.title, create: () => ({ id: rid(), title: '', text: '' }), fields: [
        SAMPLE, { k: 'title', label: 'Title', full: true }, { k: 'text', type: 'textarea', label: 'Text', full: true },
      ] },
      { type: 'heading', label: 'About' },
      { k: 'aboutSample', type: 'sample' },
      { k: 'aboutHeading', label: 'Heading', full: true },
      { k: 'aboutText', type: 'textarea', label: 'About text', full: true, rows: 7, help: 'Leave a blank line between paragraphs. The first paragraph appears on the homepage.' },
      { k: 'aboutImage', type: 'image', label: 'Photo (team, truck, shop)', full: true, help: 'Use your own photos of the real business here, not stock photos.', noStock: true },
      { type: 'heading', label: 'Bottom call-to-action' },
      { k: 'ctaHeading', label: 'Heading' }, { k: 'ctaText', label: 'Text' },
    ],
    service: [
      SAMPLE, PUBLISHED,
      { k: 'featured', type: 'checkbox', label: 'Feature on homepage' },
      { k: 'name', label: 'Service name', req: true }, { k: 'slug', label: 'URL slug', help: 'Page address: /services/slug/. Changing it changes the URL.' },
      { k: 'category', type: 'select', label: 'Category', options: [['renovation', 'Construction & Renovation'], ['plumbing', 'Plumbing'], ['hvac', 'Heating & Cooling'], ['other', 'Other']] },
      { k: 'icon', type: 'select', label: 'Icon', options: ICONS },
      { k: 'image', type: 'image', label: 'Photo', full: true, help: 'Shown on the service card and at the top of the service page. Upload your own or pick a stock photo. With no photo, the icon is shown.' },
      { k: 'summary', type: 'textarea', label: 'Short summary', full: true, rows: 2, help: 'Shown on service cards and as the page intro.' },
      { k: 'description', type: 'textarea', label: 'Full description', full: true, rows: 7, help: 'Leave a blank line between paragraphs. Describe what you actually do.' },
      { k: 'bulletsHeading', label: 'List heading', full: true },
      { k: 'bullets', type: 'tags', label: 'List items (one per line)', full: true },
      { k: 'faqs', type: 'list', label: 'Service FAQs', full: true, itemLabel: (i) => i.q, create: () => ({ q: '', a: '' }), fields: [
        { k: 'q', label: 'Question', full: true }, { k: 'a', type: 'textarea', label: 'Answer', full: true },
      ] },
      { type: 'heading', label: 'Search engine overrides (optional)' },
      { k: 'seoTitle', label: 'Page title', full: true, help: 'Leave blank for an automatic title. ~60 characters.' },
      { k: 'seoDescription', type: 'textarea', rows: 2, label: 'Meta description', full: true, help: 'Leave blank to use the summary. ~155 characters.' },
    ],
    product: [
      SAMPLE, PUBLISHED,
      { k: 'name', label: 'Name', req: true }, { k: 'category', label: 'Category', help: 'e.g. Equipment, Plans, Offers' },
      { k: 'description', type: 'textarea', label: 'Description', full: true },
      { k: 'price', label: 'Price (optional)', help: 'Only enter a real, current price, e.g. "$149 per year".' },
      { k: 'priceNote', label: 'Price note', help: 'e.g. "Quote after assessment"' },
      { k: 'ctaLabel', label: 'Button text' },
      { k: 'image', type: 'image', label: 'Image', full: true, help: 'Your own photo or manufacturer image you have permission to use.' },
    ],
    review: [
      PUBLISHED,
      { k: 'verified', type: 'verify', label: 'I confirm this is a genuine review from a real customer, copied word for word, and we are allowed to display it.' },
      { k: 'author', label: 'Customer name as shown on the review', help: 'e.g. "Maria G."' },
      { k: 'rating', type: 'select', label: 'Star rating', options: [['', 'No rating'], ['5', '5 stars'], ['4', '4 stars'], ['3', '3 stars'], ['2', '2 stars'], ['1', '1 star']] },
      { k: 'text', type: 'textarea', label: 'Review text (exact wording)', full: true, rows: 4 },
      { k: 'source', type: 'select', label: 'Where it was posted', options: ['', 'Google', 'Facebook', 'Yelp', 'Nextdoor', 'BBB', 'Angi', 'HomeAdvisor', 'Thumbtack', 'Direct from customer', 'Other'] },
      { k: 'sourceUrl', type: 'url', label: 'Link to the original review (recommended)' },
      { k: 'date', label: 'Review date', help: 'e.g. "March 2026"' },
    ],
    faq: [SAMPLE, PUBLISHED, { k: 'q', label: 'Question', full: true }, { k: 'a', type: 'textarea', label: 'Answer', full: true, help: TOKENS }],
    theme: [
      { k: 'primary', type: 'color', label: 'Primary color' }, { k: 'accent', type: 'color', label: 'Accent / button color', help: 'Must contrast well with white text.' },
      { k: 'dark', type: 'color', label: 'Dark color (hero & footer)' },
      { k: 'font', type: 'select', label: 'Font style', options: [['system', 'Modern system (fastest)'], ['humanist', 'Humanist'], ['geometric', 'Geometric'], ['classic', 'Classic serif headings']] },
      { k: 'radius', type: 'number', label: 'Corner roundness (0–28)' },
      { k: 'logo', type: 'image', label: 'Logo', full: true, help: 'PNG or WebP with transparent background, about 400×120.' },
      { k: 'heroImage', type: 'image', label: 'Hero background photo', full: true, help: 'Optional. Your own photo, at least 1920px wide. A dark overlay is applied.' },
      { k: 'ogImage', type: 'image', label: 'Social share image', full: true, help: '1200×630 recommended.' },
    ],
  };

  const SECTIONS = [
    { group: 'Overview' },
    { id: 'dashboard', label: 'Dashboard', view: viewDashboard },
    { id: 'leads', label: 'Leads', view: viewLeads, count: () => S.leads.filter((l) => l.status === 'new').length },
    { group: 'Website content' },
    { id: 'business', label: 'Business info', title: 'Business info', intro: 'The facts about your business used across the whole site and in Google search data. Only enter information that is accurate.', parts: [{ path: 'business', fields: F.business }] },
    { id: 'home', label: 'Homepage', title: 'Homepage', parts: [{ path: 'home', fields: F.home }] },
    { id: 'services', label: 'Services', title: 'Services', intro: 'Each service gets its own page. Only list services you actually offer.', parts: [{ path: '', fields: [{ k: 'services', type: 'list', full: true, label: 'Services', itemLabel: (i) => i.name, create: () => ({ id: rid(), name: 'New service', slug: '', category: 'plumbing', icon: 'wrench', summary: '', description: '', bullets: [], faqs: [], published: true }), fields: F.service }] }] },
    { id: 'products', label: 'Products & plans', title: 'Products, plans & offers', intro: 'Optional. Equipment you install, maintenance plans or current offers. The page is hidden when this list is empty.', parts: [{ path: '', fields: [{ k: 'productsHeading', label: 'Section heading' }, { k: 'productsIntro', label: 'Intro text' }, { k: 'products', type: 'list', full: true, label: 'Items', itemLabel: (i) => i.name, create: () => ({ id: rid(), name: 'New item', published: true, ctaLabel: 'Request a quote' }), fields: F.product }] }] },
    { id: 'reviews', label: 'Reviews', title: 'Customer reviews', intro: 'Add only real reviews from real customers, copied exactly. A review is shown only after the confirmation box is ticked. Never write, edit or pay for reviews — this is against FTC rules and review-platform policies.', parts: [{ path: '', fields: [{ k: 'reviewsHeading', label: 'Section heading', full: true }, { k: 'reviews', type: 'list', full: true, label: 'Reviews', itemLabel: (i) => i.author || 'New review', create: () => ({ id: rid(), author: '', text: '', rating: '', source: '', sourceUrl: '', date: '', verified: false, published: true }), fields: F.review }] }] },
    { id: 'faqs', label: 'FAQs', title: 'Frequently asked questions', intro: 'Shown on the homepage and marked up for search engines.', parts: [{ path: '', fields: [{ k: 'faqs', type: 'list', full: true, label: 'FAQs', itemLabel: (i) => i.q, create: () => ({ id: rid(), q: '', a: '', published: true }), fields: F.faq }] }] },
    { group: 'Agency settings', agency: true },
    { id: 'theme', label: 'Brand & theme', agency: true, title: 'Brand & theme', parts: [{ path: 'theme', fields: F.theme }] },
    { id: 'seo', label: 'SEO, analytics & launch', agency: true, title: 'SEO, analytics & launch settings', parts: [
      { title: 'Site', path: 'site', fields: [
        { k: 'demoMode', type: 'checkbox', label: 'Demo mode (noindex + demo banner + shows sample content)', full: true },
        { k: 'baseUrl', type: 'url', label: 'Live website address', help: 'e.g. https://www.yourbusiness.com — used for canonical URLs and the sitemap.' },
        { k: 'industry', type: 'select', label: 'Business type (search data)', options: [['both', 'Plumbing + HVAC'], ['plumbing', 'Plumbing'], ['hvac', 'HVAC'], ['renovation', 'Construction / renovation + plumbing']] },
        { k: 'language', label: 'Language code' },
        { k: 'privacyReviewed', type: 'checkbox', label: 'Privacy policy reviewed by the business', full: true },
      ] },
      { title: 'Search engines', path: 'seo', fields: [
        { type: 'note', text: TOKENS },
        { k: 'homeTitle', label: 'Homepage title', full: true }, { k: 'homeDescription', type: 'textarea', rows: 2, label: 'Homepage meta description', full: true },
        { k: 'titleTemplate', label: 'Title template for other pages', help: '%s = page name' },
        { k: 'googleSiteVerification', label: 'Google Search Console code', help: 'Only the content="…" value.' },
        { k: 'bingSiteVerification', label: 'Bing Webmaster code' },
      ] },
      { title: 'Analytics & tracking', path: 'analytics', fields: [
        { k: 'ga4Id', label: 'GA4 Measurement ID', help: 'G-XXXXXXXXXX. Skip if GA4 is set up inside GTM.' },
        { k: 'gtmId', label: 'Google Tag Manager ID', help: 'GTM-XXXXXXX' },
        { k: 'metaPixelId', label: 'Meta Pixel ID' },
        { k: 'requireConsent', type: 'checkbox', label: 'Ask for cookie consent before loading tracking', full: true },
      ] },
      { title: 'Lead notifications', path: 'integrations', fields: [
        { k: 'leadWebhookUrl', type: 'url', label: 'Webhook URL (Zapier, Make, Slack, CRM)', full: true, help: 'Each new lead is POSTed here as JSON. Use it to send email/SMS alerts or push into a CRM.' },
      ] },
      { title: 'Privacy policy', path: 'legal', fields: [
        { k: 'privacyExtra', type: 'textarea', rows: 4, label: 'Extra privacy policy text', full: true, help: 'Added at the end of the template policy (e.g. state-specific disclosures).' },
      ] },
    ] },
    { group: 'Launch & account' },
    { id: 'photos', label: 'Photos', view: viewPhotos },
    { id: 'checklist', label: 'Launch checklist', view: viewChecklist },
    { id: 'history', label: 'Version history', view: viewHistory },
    { id: 'account', label: 'Account', view: viewAccount },
  ];
  const isAgency = () => S.session && S.session.role === 'agency';

  // ------------------------------------------------------------------ field rendering
  function fieldWrap(f, control, id) {
    return h('div', { class: 'f' + (f.full || ['textarea', 'list', 'group', 'image', 'tags'].includes(f.type) ? ' f--full' : '') },
      f.label ? h('label', { for: id }, f.label, f.req ? ' *' : '') : null, control, f.help ? h('p', { class: 'help' }, f.help) : null);
  }

  function renderField(f, obj, rerender) {
    const id = fid();
    const val = obj[f.k];
    const set = (v) => { obj[f.k] = v; markDirty(); };
    switch (f.type) {
      case 'heading': return h('h3', { class: 'f f--full', style: undefined }, f.label);
      case 'note': return h('p', { class: 'f f--full notice notice--info small' }, f.text);
      case 'textarea': return fieldWrap(f, h('textarea', { id, rows: f.rows || 3, oninput: (e) => set(e.target.value) }, val || ''), id);
      case 'checkbox': {
        const cb = h('input', { type: 'checkbox', id, onchange: (e) => set(e.target.checked) });
        cb.checked = val === undefined ? !!f.def : !!val;
        return h('div', { class: 'f' + (f.full ? ' f--full' : '') }, h('label', { class: 'check', for: id }, cb, f.label), f.help ? h('p', { class: 'help' }, f.help) : null);
      }
      case 'sample': {
        if (!val) return null;
        const cb = h('input', { type: 'checkbox', id, onchange: (e) => { set(e.target.checked); rerender(); } });
        cb.checked = true;
        return h('div', { class: 'f f--full' }, h('label', { class: 'check check--sample', for: id }, cb,
          h('span', null, h('strong', null, 'Sample content. '), 'This is starter text and is hidden on the live site. Edit it so it is accurate for your business, then uncheck this box.')));
      }
      case 'verify': {
        const cb = h('input', { type: 'checkbox', id, onchange: (e) => { set(e.target.checked); rerender(); } });
        cb.checked = !!val;
        return h('div', { class: 'f f--full' }, h('label', { class: 'check check--verify', for: id }, cb, f.label));
      }
      case 'select': {
        const sel = h('select', { id, onchange: (e) => set(e.target.value) }, (f.options || []).map((o) => {
          const [v, l] = Array.isArray(o) ? o : [o, o || '—'];
          return h('option', { value: v }, l);
        }));
        sel.value = val === undefined || val === null ? '' : String(val);
        return fieldWrap(f, sel, id);
      }
      case 'color': {
        const txt = h('input', { type: 'text', id, value: val || '', maxlength: 7, oninput: (e) => { if (/^#[0-9a-f]{6}$/i.test(e.target.value)) { pick.value = e.target.value; set(e.target.value); } } });
        const pick = h('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(val) ? val : '#000000', 'aria-label': f.label, oninput: (e) => { txt.value = e.target.value; set(e.target.value); } });
        return fieldWrap(f, h('div', { class: 'color-row' }, pick, txt), id);
      }
      case 'tags': {
        const ta = h('textarea', { id, rows: f.rows || 3, oninput: (e) => set(e.target.value.split('\n').map((x) => x.trim()).filter(Boolean)) }, (val || []).join('\n'));
        return fieldWrap(f, ta, id);
      }
      case 'days': {
        const days = [['Mo', 'Mon'], ['Tu', 'Tue'], ['We', 'Wed'], ['Th', 'Thu'], ['Fr', 'Fri'], ['Sa', 'Sat'], ['Su', 'Sun']];
        const cur = new Set(val || []);
        const wrap = h('div', { class: 'days', role: 'group', 'aria-label': f.label }, days.map(([d, l]) => {
          const cb = h('input', { type: 'checkbox', onchange: (e) => { e.target.checked ? cur.add(d) : cur.delete(d); set(days.map((x) => x[0]).filter((x) => cur.has(x))); } });
          cb.checked = cur.has(d);
          return h('label', null, cb, l);
        }));
        return h('div', { class: 'f f--full' }, h('span', { class: 'lbl' }, f.label), wrap);
      }
      case 'image': {
        const prev = h('div', { class: 'img-prev' }, val ? '' : 'No image');
        const shown = (S.photoMap && S.photoMap[slotKey(val)]) || val;
        if (val && /^\/assets\/photos\//.test(val) && !(S.photoMap && S.photoMap[slotKey(val)])) prev.textContent = 'Slot empty';
        else if (val) prev.style.backgroundImage = `url("${String(shown).replace(/["\\]/g, '')}")`;
        const file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', hidden: true, onchange: async (e) => {
          const fl = e.target.files[0]; if (!fl) return;
          if (fl.size > 5 * 1024 * 1024) return toast('Image must be under 5 MB', true);
          const data = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(fl); });
          try { const { url } = await api('POST', '/upload', { data }); set(url); rerender(); toast('Image uploaded — remember to save'); } catch (err) { toast(err.message, true); }
        } });
        const stockBtn = f.noStock ? null : h('button', { class: 'btn btn-sm', type: 'button', onclick: async () => {
          try {
            const { library } = await api('GET', '/photos');
            if (!library.length) return toast('No photos uploaded yet. See the Photos page.', true);
            openStockPicker(library, (u) => { set(u); rerender(); });
          } catch (err) { toast(err.message, true); }
        } }, 'Stock photo');
        return fieldWrap(f, h('div', { class: 'img-field' }, prev, file,
          h('button', { class: 'btn btn-sm', type: 'button', id, onclick: () => file.click() }, val ? 'Replace image' : 'Upload image'), stockBtn,
          val ? h('button', { class: 'btn btn-sm btn-danger', type: 'button', onclick: () => { set(''); rerender(); } }, 'Remove') : null), id);
      }
      case 'group': {
        obj[f.k] = obj[f.k] || {};
        return h('fieldset', { class: 'group f--full' }, h('legend', null, f.label), h('div', { class: 'fields' }, f.fields.map((x) => renderField(x, obj[f.k], rerender))));
      }
      case 'list': return renderList(f, obj, rerender);
      default: {
        const inp = h('input', { type: ['email', 'tel', 'url', 'number', 'time'].includes(f.type) ? f.type : 'text', id, value: val ?? '', oninput: (e) => set(f.type === 'number' ? e.target.value : e.target.value) });
        return fieldWrap(f, inp, id);
      }
    }
  }

  function openStockPicker(list, pick) {
    const close = () => { bg.remove(); dr.remove(); };
    const bg = h('div', { class: 'drawer-bg', onclick: close });
    const dr = h('aside', { class: 'drawer', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Stock photos' },
      h('div', { class: 'page-head' }, h('div', null, h('h1', null, 'Stock photos'), h('p', { class: 'muted small' }, 'Free Unsplash photos bundled with the site. Real photos of your own work are better when you have them.')), h('button', { class: 'btn btn-sm', type: 'button', onclick: close }, 'Close')),
      h('div', { class: 'stock-grid' }, list.map((p) => {
        // Store the slot reference, so replacing the file in storage updates every page that uses it.
        const b = h('button', { type: 'button', class: 'stock-item', title: p.slot, onclick: () => { pick(`/assets/photos/${p.slot}.jpg`); close(); toast('Photo selected — remember to save'); } });
        b.style.backgroundImage = `url("${String(p.url).replace(/["\\]/g, '')}")`;
        b.append(h('span', null, p.slot.replace(/-/g, ' ')));
        return b;
      })));
    document.body.append(bg, dr);
  }

  const slotKey = (u) => { const m = /^\/assets\/photos\/([a-z0-9-]+)\./i.exec(String(u || '')); return m ? m[1] : ''; };
  async function loadPhotoMap() { try { const r = await api('GET', '/photos'); S.photoMap = Object.fromEntries(r.library.map((p) => [p.slot, p.url])); S.photoInfo = r; } catch (e) { S.photoMap = {}; } }

  async function viewPhotos() {
    const main = $('#main'); main.innerHTML = '';
    await loadPhotoMap();
    const r = S.photoInfo || { slots: [], db: 'file' };
    const filled = r.slots.filter((x) => x.url).length;
    const where = r.db === 'supabase'
      ? ['Supabase → Storage → bucket ', h('code', null, 'site-photos'), '. Upload into folder ', h('code', null, 'shared/'), ' (all clients) or ', h('code', null, 'clients/<client-slug>/'), ' (this client only), named exactly like the slot, e.g. ', h('code', null, 'ac-repair.jpg'), '. Then click Refresh photos.']
      : ['the project folder ', h('code', null, 'public/assets/photos/'), ', named exactly like the slot, e.g. ', h('code', null, 'ac-repair.jpg'), '. Restart the site after adding files.'];
    main.append(h('div', { class: 'page-head' }, h('div', null, h('h1', null, 'Photos'), h('p', { class: 'muted' }, `${filled} of ${r.slots.length} photo slots filled. Empty slots show a placeholder in demo mode and the icon design on the live site.`)),
      h('button', { class: 'btn btn-primary', type: 'button', onclick: async () => { try { const x = await api('POST', '/photos/refresh'); toast(x.changed ? 'New photos found — site updated' : 'No new photos found'); viewPhotos(); } catch (e) { toast(e.message, true); } } }, 'Refresh photos')),
      h('div', { class: 'notice notice--info' }, h('strong', null, 'How to add a photo: '), 'search for the idea below on Unsplash or Pexels, download a free photo, and upload it to ', ...where,
        h('br'), h('span', { class: 'small' }, 'Only use photos marked free for commercial use. Stock photos are for pipes, equipment and tools; for people, the About photo and anything that shows "your" team, use real photos of the business.')));
    main.append(h('section', { class: 'panel' }, h('table', { class: 'leads' },
      h('thead', null, h('tr', null, ['Photo', 'Slot (file name)', 'Used for', 'Search idea'].map((x) => h('th', null, x)))),
      h('tbody', null, r.slots.map((x) => {
        const prev = h('div', { class: 'img-prev' }, x.url ? '' : 'Empty');
        if (x.url) prev.style.backgroundImage = `url("${String(x.url).replace(/["\\]/g, '')}")`;
        return h('tr', null, h('td', null, prev), h('td', { 'data-l': 'File' }, h('code', null, x.slot + '.jpg'), x.url ? h('span', { class: 'badge b-ok' }, ' Added') : h('span', { class: 'badge b-sample' }, ' Empty')),
          h('td', { 'data-l': 'Used for' }, x.label, h('div', { class: 'muted small' }, x.size)),
          h('td', { 'data-l': 'Search' }, x.ownOnly ? h('em', null, x.search) : [h('strong', null, '“' + x.search + '”'), x.alt ? h('div', { class: 'muted small' }, 'or: “' + x.alt + '”') : '']));
      })))));
  }

  const openItems = new Set();
  function renderList(f, obj, rerender) {
    obj[f.k] = Array.isArray(obj[f.k]) ? obj[f.k] : [];
    const arr = obj[f.k];
    const wrap = h('div', { class: 'f f--full' });
    if (f.label && f.label !== 'Services') wrap.append(h('span', { class: 'lbl' }, f.label));
    const list = h('div', { class: 'list' });
    arr.forEach((item, i) => {
      const key = item.id || f.k + i;
      const badges = [];
      if (item.sample) badges.push(h('span', { class: 'badge b-sample' }, 'Sample'));
      if (item.published === false) badges.push(h('span', { class: 'badge b-hidden' }, 'Hidden'));
      if (f.k === 'reviews') badges.push(item.verified ? h('span', { class: 'badge b-ok' }, 'Confirmed') : h('span', { class: 'badge b-err' }, 'Not shown — unconfirmed'));
      if (item.featured) badges.push(h('span', { class: 'badge b-ok' }, 'Featured'));
      const move = (d) => (e) => { e.preventDefault(); const j = i + d; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; markDirty(); rerender(); };
      const del = (e) => { e.preventDefault(); if (!confirm('Delete this item? You can undo by clicking Discard before saving.')) return; arr.splice(i, 1); markDirty(); rerender(); };
      const d = h('details', { class: 'item', ontoggle: (e) => (e.target.open ? openItems.add(key) : openItems.delete(key)) },
        h('summary', null, h('span', { class: 'item-title' }, (f.itemLabel && f.itemLabel(item)) || 'Untitled'), badges,
          h('span', { class: 'item-actions' },
            h('button', { type: 'button', title: 'Move up', 'aria-label': 'Move up', onclick: move(-1) }, '↑'),
            h('button', { type: 'button', title: 'Move down', 'aria-label': 'Move down', onclick: move(1) }, '↓'),
            h('button', { type: 'button', title: 'Delete', 'aria-label': 'Delete', onclick: del }, '✕'))),
        h('div', { class: 'item-body' }, h('div', { class: 'fields' }, f.fields.map((x) => renderField(x, item, rerender)))));
      if (openItems.has(key)) d.open = true;
      list.append(d);
    });
    if (!arr.length) list.append(h('p', { class: 'muted small' }, 'Nothing here yet.'));
    wrap.append(list, h('div', { class: 'add-row' }, h('button', { class: 'btn btn-sm', type: 'button', onclick: () => { const n = f.create(); arr.push(n); openItems.add(n.id || f.k + (arr.length - 1)); markDirty(); rerender(); } }, '+ Add ' + (f.k === 'hours' ? 'hours row' : 'item'))));
    return wrap;
  }

  function getPath(path) { return path ? path.split('.').reduce((o, k) => (o[k] = o[k] || {}), S.content) : S.content; }

  function viewForm(sec) {
    const main = $('#main'); main.innerHTML = '';
    const rerender = () => { const y = window.scrollY; viewForm(sec); window.scrollTo(0, y); };
    main.append(h('div', { class: 'page-head' }, h('div', null, h('h1', null, sec.title || sec.label), sec.intro ? h('p', { class: 'muted' }, sec.intro) : null),
      h('a', { class: 'btn', href: '/', target: '_blank', rel: 'noopener' }, 'Preview site ↗')));
    for (const part of sec.parts) {
      const obj = getPath(part.path);
      main.append(h('section', { class: 'panel' }, part.title ? h('h2', null, part.title) : null, h('div', { class: 'fields' }, part.fields.map((f) => renderField(f, obj, rerender)))));
    }
  }

  // ------------------------------------------------------------------ views
  async function loadLeads() { S.leads = await api('GET', '/leads'); renderNav(); }

  async function viewDashboard() {
    const main = $('#main'); main.innerHTML = '';
    await loadLeads();
    const now = Date.now(), day = 864e5;
    const within = (n) => S.leads.filter((l) => now - new Date(l.createdAt) < n * day).length;
    const b = S.content.business;
    main.append(h('div', { class: 'page-head' }, h('div', null, h('h1', null, 'Welcome back'), h('p', { class: 'muted' }, b.name))));
    if (S.content.site.demoMode) main.append(h('div', { class: 'notice notice--warn' }, h('strong', null, 'Demo mode is on. '), 'The site shows sample content and is hidden from Google until launch. Work through the ', h('a', { href: '#checklist' }, 'launch checklist'), '.'));
    main.append(h('div', { class: 'stats' },
      [['New leads', S.leads.filter((l) => l.status === 'new').length], ['Last 7 days', within(7)], ['Last 30 days', within(30)], ['All time', S.leads.length]]
        .map(([l, n]) => h('div', { class: 'stat' }, h('b', null, String(n)), h('span', null, l)))));
    const recent = h('section', { class: 'panel' }, h('h2', null, 'Recent leads'));
    if (!S.leads.length) recent.append(h('p', { class: 'muted' }, 'No leads yet. Requests from the website form appear here.'));
    else recent.append(leadTable(S.leads.slice(0, 6)), h('p', null, h('a', { href: '#leads' }, 'View all leads →')));
    const chk = await api('GET', '/check');
    const launch = h('section', { class: 'panel' }, h('h2', null, 'Launch readiness'),
      chk.ready ? h('p', { class: 'notice notice--ok' }, 'Everything required for launch is complete.') : h('p', null, h('strong', null, `${chk.errors.length} item(s) to finish`), ` and ${chk.warnings.length} suggestion(s).`),
      h('a', { class: 'btn btn-sm', href: '#checklist' }, 'Open checklist'));
    const quick = h('section', { class: 'panel' }, h('h2', null, 'Quick edits'), h('div', { class: 'quick' },
      h('a', { class: 'btn btn-sm', href: '#business' }, 'Hours & phone'), h('a', { class: 'btn btn-sm', href: '#services' }, 'Services'),
      h('a', { class: 'btn btn-sm', href: '#products' }, 'Products & plans'), h('a', { class: 'btn btn-sm', href: '#reviews' }, 'Add a review')));
    main.append(h('div', { class: 'two-col' }, recent, h('div', null, launch, quick)));
  }

  const areaLabel = () => ((S.content && S.content.business.address.country) || 'US') === 'US' ? 'ZIP' : 'Area';
  const STATUSES = ['new', 'contacted', 'scheduled', 'won', 'lost', 'spam'];
  function leadTable(list) {
    return h('table', { class: 'leads' },
      h('thead', null, h('tr', null, ['Received', 'Name', 'Phone', 'Service', areaLabel(), 'Status'].map((x) => h('th', null, x)))),
      h('tbody', null, list.map((l) => h('tr', { class: l.status === 'new' ? 'is-new' : '', tabindex: 0, onclick: () => openLead(l), onkeydown: (e) => { if (e.key === 'Enter') openLead(l); } },
        h('td', { 'data-l': 'Received' }, fmtDate(l.createdAt)), h('td', null, h('strong', null, l.name)), h('td', { 'data-l': 'Phone' }, l.phone),
        h('td', { 'data-l': 'Service' }, l.service, l.urgency === 'Emergency' ? h('span', { class: 'badge b-err' }, ' Emergency') : ''), h('td', { 'data-l': areaLabel() }, l.zip),
        h('td', null, h('span', { class: 'badge b-' + l.status }, l.status))))));
  }

  async function viewLeads() {
    const main = $('#main'); main.innerHTML = '';
    await loadLeads();
    const counts = Object.fromEntries(STATUSES.map((s) => [s, S.leads.filter((l) => l.status === s).length]));
    main.append(h('div', { class: 'page-head' }, h('div', null, h('h1', null, 'Leads'), h('p', { class: 'muted' }, 'Service requests submitted through the website.')),
      h('a', { class: 'btn', href: '/admin/api/leads.csv' }, 'Export CSV')));
    const q = h('input', { class: 'search', type: 'search', placeholder: 'Search name, phone, area…', value: S.leadQuery, 'aria-label': 'Search leads', oninput: (e) => { S.leadQuery = e.target.value; draw(); } });
    const chips = h('div', { class: 'chipset' }, [['all', `All (${S.leads.length})`], ...STATUSES.map((s) => [s, `${s[0].toUpperCase() + s.slice(1)} (${counts[s]})`])].map(([v, l]) =>
      h('button', { class: 'chip' + (S.leadFilter === v ? ' on' : ''), type: 'button', onclick: () => { S.leadFilter = v; viewLeads(); } }, l)));
    const box = h('div');
    main.append(h('div', { class: 'toolbar' }, q, chips), box);
    function draw() {
      const qq = S.leadQuery.toLowerCase();
      const list = S.leads.filter((l) => (S.leadFilter === 'all' || l.status === S.leadFilter) && (!qq || [l.name, l.phone, l.email, l.zip, l.service, l.message].join(' ').toLowerCase().includes(qq)));
      box.innerHTML = '';
      box.append(list.length ? leadTable(list) : h('div', { class: 'empty' }, S.leads.length ? 'No leads match.' : 'No leads yet. When someone submits the website form, it will appear here.'));
    }
    draw();
  }

  function openLead(l) {
    const close = () => { bg.remove(); dr.remove(); document.removeEventListener('keydown', esc); };
    const esc = (e) => { if (e.key === 'Escape') close(); };
    const bg = h('div', { class: 'drawer-bg', onclick: close });
    const sel = h('select', { id: 'ls' }, STATUSES.map((s) => h('option', { value: s }, s[0].toUpperCase() + s.slice(1)))); sel.value = l.status;
    const notes = h('textarea', { id: 'ln', rows: 4 }, l.notes || '');
    const src = l.source || {};
    const digits = (l.phone || '').replace(/[^\d+]/g, '');
    const row = (k, v) => (v ? [h('dt', null, k), h('dd', null, v)] : []);
    const dr = h('aside', { class: 'drawer', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Lead details' },
      h('div', { class: 'page-head' }, h('div', null, h('h1', null, l.name), h('p', { class: 'muted' }, fmtDate(l.createdAt))), h('button', { class: 'btn btn-sm', type: 'button', onclick: close }, 'Close')),
      h('div', { class: 'quick' }, h('a', { class: 'btn btn-primary', href: 'tel:' + digits }, 'Call'), h('a', { class: 'btn', href: 'sms:' + digits }, 'Text'), l.email ? h('a', { class: 'btn', href: 'mailto:' + l.email }, 'Email') : null),
      h('dl', null, row('Phone', l.phone), row('Email', l.email), row(areaLabel(), l.zip), row('Service', l.service), row('How soon', l.urgency), row('Message', l.message),
        row('Form', src.formLocation), row('Page', src.page), row('Landing page', src.landingPage), row('Referrer', src.referrer),
        row('Campaign', [src.utm_source, src.utm_medium, src.utm_campaign].filter(Boolean).join(' / ')), row('Ad click', src.gclid ? 'Google Ads' : src.fbclid ? 'Meta' : src.msclkid ? 'Microsoft Ads' : '')),
      h('div', { class: 'f' }, h('label', { for: 'ls' }, 'Status'), sel),
      h('div', { class: 'f', style: undefined }, h('label', { for: 'ln' }, 'Internal notes'), notes),
      h('div', { class: 'quick' },
        h('button', { class: 'btn btn-primary', type: 'button', onclick: async () => { try { Object.assign(l, await api('PATCH', '/leads/' + l.id, { status: sel.value, notes: notes.value })); toast('Lead updated'); close(); route(); } catch (e) { toast(e.message, true); } } }, 'Save'),
        h('button', { class: 'btn btn-danger', type: 'button', onclick: async () => { if (!confirm('Permanently delete this lead?')) return; try { await api('DELETE', '/leads/' + l.id); toast('Lead deleted'); close(); route(); } catch (e) { toast(e.message, true); } } }, 'Delete')));
    document.body.append(bg, dr); document.addEventListener('keydown', esc); sel.focus();
  }

  async function viewChecklist() {
    const main = $('#main'); main.innerHTML = '';
    const r = await api('GET', '/check');
    main.append(h('div', { class: 'page-head' }, h('div', null, h('h1', null, 'Launch checklist'), h('p', { class: 'muted' }, 'Blocking items keep placeholder or sample content from going live as if it were real.'))));
    if (r.ready) main.append(h('p', { class: 'notice notice--ok' }, 'Ready to launch. ' + (S.content.site.demoMode ? '' : 'Demo mode is off.')));
    const sec = (title, items, cls, sym) => items.length ? h('section', { class: 'panel' }, h('h2', null, `${title} (${items.length})`), h('ul', { class: 'checklist-list' }, items.map((i) =>
      h('li', { class: cls }, h('span', { class: 'sym' }, sym), h('span', null, i.message, ' ', i.where && SECTIONS.find((s) => s.id === i.where && (!s.agency || isAgency())) ? h('a', { href: '#' + i.where }, 'Fix →') : ''))))) : null;
    main.append(sec('Required before launch', r.errors, 'li-err', '✗') || '', sec('Recommended', r.warnings, 'li-warn', '!') || '', sec('Done', r.passed, 'li-ok', '✓') || '');
  }

  async function viewHistory() {
    const main = $('#main'); main.innerHTML = '';
    const list = await api('GET', '/history');
    main.append(h('div', { class: 'page-head' }, h('div', null, h('h1', null, 'Version history'), h('p', { class: 'muted' }, 'A copy of the content is kept each time changes are saved (last 40 saves).'))));
    const p = h('section', { class: 'panel' });
    if (!list.length) p.append(h('p', { class: 'muted' }, 'No earlier versions yet.'));
    else p.append(h('table', { class: 'leads' }, h('thead', null, h('tr', null, h('th', null, 'Version saved'), h('th', null, 'By'), h('th', null, ''))),
      h('tbody', null, list.map((v) => h('tr', null, h('td', null, v.updatedAt ? fmtDate(v.updatedAt) : 'Original'), h('td', null, v.updatedBy || '—'),
        h('td', null, isAgency() ? h('button', { class: 'btn btn-sm', type: 'button', onclick: async () => {
          if (!confirm('Restore this version? The current content is saved to history first.')) return;
          try { S.content = await api('POST', '/history/restore', { file: v.file }); S.base = S.content.meta.updatedAt || ''; clearDirty(); toast('Version restored'); viewHistory(); } catch (e) { toast(e.message, true); }
        } }, 'Restore') : ''))))));
    main.append(p);
  }

  function viewAccount() {
    const main = $('#main'); main.innerHTML = '';
    const cur = h('input', { type: 'password', id: 'pc', autocomplete: 'current-password' });
    const nx = h('input', { type: 'password', id: 'pn', autocomplete: 'new-password', minlength: 10 });
    main.append(h('div', { class: 'page-head' }, h('div', null, h('h1', null, 'Account'), h('p', { class: 'muted' }, `Signed in as ${S.session.username} (${S.session.role}).`))),
      h('section', { class: 'panel' }, h('h2', null, 'Change password'), h('div', { class: 'fields' },
        h('div', { class: 'f' }, h('label', { for: 'pc' }, 'Current password'), cur), h('div', { class: 'f' }, h('label', { for: 'pn' }, 'New password (10+ characters)'), nx)),
        h('p', null, h('button', { class: 'btn btn-primary', type: 'button', onclick: async () => { try { await api('POST', '/password', { current: cur.value, next: nx.value }); cur.value = nx.value = ''; toast('Password changed'); } catch (e) { toast(e.message, true); } } }, 'Update password'))),
      h('section', { class: 'panel' }, h('h2', null, 'Sign out'), h('button', { class: 'btn', type: 'button', onclick: async () => { await api('POST', '/logout'); location.reload(); } }, 'Sign out')),
      h('section', { class: 'panel' }, h('h2', null, 'Need help?'), h('p', { class: 'muted' }, 'Contact your website provider to add users, connect a domain or change the design.')));
  }

  // ------------------------------------------------------------------ shell
  function renderNav() {
    const nav = $('#nav'); nav.innerHTML = '';
    for (const s of SECTIONS) {
      if (s.agency && !isAgency()) continue;
      if (s.group) { nav.append(h('div', { class: 'nav-group' }, s.group)); continue; }
      const n = s.count ? s.count() : 0;
      nav.append(h('a', { href: '#' + s.id, class: S.view === s.id ? 'active' : '' }, s.label, n ? h('span', { class: 'nav-count' }, String(n)) : null));
    }
  }

  async function route() {
    const id = location.hash.slice(1) || 'dashboard';
    let sec = SECTIONS.find((s) => s.id === id && (!s.agency || isAgency()));
    if (!sec) sec = SECTIONS.find((s) => s.id === 'dashboard');
    S.view = sec.id; renderNav();
    $('#sidebar').classList.remove('open');
    try { sec.view ? await sec.view() : viewForm(sec); } catch (e) { if (e.message !== 'Signed out') toast(e.message, true); }
    if (S.session && S.session.suspended) $('#main').prepend(h('div', { class: 'notice notice--warn' }, h('strong', null, 'Account suspended. '),
      isAgency() ? 'The public website is showing a "temporarily unavailable" page. Run sitectl resume to restore it.' : 'Your website is currently offline. You can still view and export your leads. Contact your website provider to restore service.'));
    $('#main').focus({ preventScroll: true });
  }

  async function save() {
    const btn = $('#save'); btn.disabled = true; btn.textContent = 'Saving…';
    try {
      S.content = await api('PUT', '/content', { content: S.content, baseUpdatedAt: S.base });
      S.base = S.content.meta.updatedAt || '';
      clearDirty(); toast('Saved — your website is updated');
      $('#sb-name').textContent = S.content.business.name;
      route();
    } catch (e) { toast(e.message, true); } finally { btn.disabled = false; btn.textContent = 'Save changes'; }
  }
  async function discard() {
    if (!confirm('Discard all unsaved changes?')) return;
    S.content = await api('GET', '/content'); S.base = S.content.meta.updatedAt || ''; clearDirty(); route();
  }

  function showLogin() { S.session = null; $('#app').hidden = true; $('#login').hidden = false; }

  async function start() {
    try { S.session = await api('GET', '/session'); } catch (e) { return showLogin(); }
    S.content = await api('GET', '/content'); S.base = S.content.meta.updatedAt || '';
    await loadPhotoMap();
    $('#login').hidden = true; $('#app').hidden = false;
    $('#sb-name').textContent = S.content.business.name;
    $('#sb-role').textContent = S.session.role === 'agency' ? 'Agency admin' : 'Business owner';
    route();
  }

  $('#login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    $('#login-error').textContent = '';
    try { await api('POST', '/login', { username: fd.get('username'), password: fd.get('password') }); e.target.reset(); start(); }
    catch (err) { $('#login-error').textContent = err.message; }
  });
  window.addEventListener('hashchange', () => {
    route();
  });
  window.addEventListener('beforeunload', (e) => { if (S.dirty) { e.preventDefault(); e.returnValue = ''; } });
  $('#save').addEventListener('click', save);
  $('#discard').addEventListener('click', discard);
  $('#sb-toggle').addEventListener('click', () => { const o = $('#sidebar').classList.toggle('open'); $('#sb-toggle').setAttribute('aria-expanded', String(o)); });
  document.addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key === 's' && S.dirty) { e.preventDefault(); save(); } });
  start();
})();
