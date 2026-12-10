'use strict';
/**
 * Launch checklist. Blocks launch on placeholder/sample content so nothing
 * invented ever goes live as if it were real business information.
 */
const { DEFAULTS } = require('./content');

function runChecks(c) {
  const errors = [], warnings = [], passed = [];
  const b = c.business, d = DEFAULTS.business;
  const err = (m, where) => errors.push({ message: m, where });
  const warn = (m, where) => warnings.push({ message: m, where });
  const ok = (m) => passed.push({ message: m });

  if (c.site.demoMode) err('Demo mode is on. The site is hidden from search engines and shows a demo banner.', 'seo');
  else ok('Demo mode is off');
  if (!c.site.baseUrl || /example\.(com|org)/.test(c.site.baseUrl)) err('Set the live website address (Base URL).', 'seo');
  else ok('Base URL set');

  if (!b.name || b.name === d.name) err('Enter the real business name.', 'business'); else ok('Business name set');
  if (!b.phone || /555[\s.-]*01\d\d/.test(b.phone.replace(/[()]/g, ''))) err('Enter the real business phone number.', 'business'); else ok('Phone set');
  if (!b.email || /example\.(com|org)$/.test(b.email)) err('Enter the real business email.', 'business'); else ok('Email set');
  if (!b.address.city || b.address.city === d.address.city) err('Enter the city the business is based in.', 'business');
  if (!b.address.region || b.address.region === d.address.region) err('Enter the state/region.', 'business');
  const fakeAreas = (b.serviceAreas || []).filter((a) => d.serviceAreas.includes(a));
  if (fakeAreas.length) err(`Replace placeholder service areas: ${fakeAreas.join(', ')}.`, 'business');
  if (!b.serviceAreas.length) warn('No service areas listed. Local SEO works best with real towns you serve.', 'business');
  if (b.showAddress && !b.address.street) warn('"Show address" is on but no street address is entered.', 'business');
  if (!b.open247 && !b.hours.length) warn('No business hours entered.', 'business');
  if (!b.licenses.length) warn('No license numbers entered. Add them if your state, parish or trade body issues one.', 'business');

  const count = (arr) => (arr || []).filter((i) => i.sample && i.published !== false).length;
  const sampleServices = count(c.services);
  if (sampleServices) err(`${sampleServices} service(s) still marked "Sample". Review each and uncheck Sample, or hide it. Sample items are hidden when demo mode is off.`, 'services');
  else ok('All services reviewed');
  const sampleProducts = count(c.products);
  if (sampleProducts) err(`${sampleProducts} product/offer item(s) still marked "Sample".`, 'products');
  const sampleFaqs = count(c.faqs);
  if (sampleFaqs) err(`${sampleFaqs} FAQ(s) still marked "Sample".`, 'faqs');
  const sampleHome = count(c.home.whyUs) + count(c.home.processSteps) + (c.home.aboutSample ? 1 : 0);
  if (sampleHome) err(`${sampleHome} homepage block(s) still marked "Sample" (Why us, How it works, About).`, 'home');
  if (!(c.services || []).some((s) => s.published !== false && !s.sample)) err('At least one reviewed, published service is required.', 'services');

  for (const r of c.reviews || []) {
    if (r.published === false) continue;
    if (!r.verified) warn(`Review from "${r.author || 'unknown'}" is not confirmed as genuine, so it is hidden.`, 'reviews');
    else if (!r.source) warn(`Review from "${r.author}" has no source (e.g. Google). Add where it was posted.`, 'reviews');
  }

  if (!c.site.privacyReviewed) err('Review the privacy policy page and tick "Privacy policy reviewed".', 'seo');
  if (!c.analytics.ga4Id && !c.analytics.gtmId) warn('No analytics configured (GA4 or GTM). See docs/ANALYTICS.md.', 'seo');
  else ok('Analytics configured');
  if (!c.seo.googleSiteVerification) warn('Google Search Console verification not set (or verify via DNS instead).', 'seo');
  const stock = [c.theme.heroImage, c.home.whyImage, c.home.aboutImage, ...(c.services || []).map((x) => x.image)].filter((u) => /^\/assets\/photos\//.test(u || '')).length;
  if (stock) warn(`${stock} image(s) are shared stock photos. They're fine to launch with, but real photos of the business's own work, trucks and team build more trust.`, 'services');
  if (/^\/assets\/photos\//.test(c.home.aboutImage || '')) warn('The About photo should show the real business, not a stock photo.', 'home');
  if (!c.theme.logo) warn('No logo uploaded; a text logo is used.', 'theme');
  if (!c.theme.ogImage && !c.theme.heroImage) warn('No social sharing image (Open Graph) set.', 'theme');
  if (!c.integrations.leadWebhookUrl && !process.env.LEAD_WEBHOOK_URL) warn('No lead notification webhook. Leads are saved in the admin but nobody is alerted.', 'seo');
  if (!b.social.google) warn('Add the Google Business Profile link so customers can find real reviews.', 'business');

  return { errors, warnings, passed, ready: errors.length === 0 };
}

module.exports = { runChecks };
