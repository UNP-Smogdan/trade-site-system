'use strict';
/** Structured data (JSON-LD), sitemap and robots. No ratings/reviews markup is emitted (see docs/SEO.md). */
const { DAY_SCHEMA } = require('./util');

function businessType(industry) {
  if (industry === 'plumbing') return 'Plumber';
  if (industry === 'hvac') return 'HVACBusiness';
  if (industry === 'renovation') return ['GeneralContractor', 'Plumber'];
  return ['Plumber', 'HVACBusiness'];
}

function localBusiness(c, abs) {
  const b = c.business, a = b.address;
  const data = {
    '@context': 'https://schema.org',
    '@type': businessType(c.site.industry),
    '@id': abs('/') + '#business',
    name: b.name,
    url: abs('/'),
  };
  if (b.legalName) data.legalName = b.legalName;
  if (b.phone) data.telephone = b.phone;
  if (b.email) data.email = b.email;
  const img = c.theme.logo || c.theme.ogImage || c.theme.heroImage;
  if (img) data.image = abs(img);
  if (c.theme.logo) data.logo = abs(c.theme.logo);
  const address = { '@type': 'PostalAddress', addressLocality: a.city, addressRegion: a.region, addressCountry: a.country || 'US' };
  if (b.showAddress) { address.streetAddress = a.street; address.postalCode = a.postalCode; }
  data.address = address;
  if (b.serviceAreas.length) data.areaServed = b.serviceAreas.map((n) => ({ '@type': 'Place', name: n }));
  if (b.open247) {
    data.openingHoursSpecification = [{ '@type': 'OpeningHoursSpecification', dayOfWeek: Object.values(DAY_SCHEMA), opens: '00:00', closes: '23:59' }];
  } else if (b.hours.length) {
    data.openingHoursSpecification = b.hours.filter((h) => h.days.length).map((h) => ({
      '@type': 'OpeningHoursSpecification', dayOfWeek: h.days.map((d) => DAY_SCHEMA[d]), opens: h.opens, closes: h.closes,
    }));
  }
  if (b.priceRange) data.priceRange = b.priceRange;
  if (b.yearFounded && /^\d{4}$/.test(b.yearFounded)) data.foundingDate = b.yearFounded;
  const sameAs = Object.values(b.social || {}).filter((u) => /^https:\/\//.test(u));
  if (sameAs.length) data.sameAs = sameAs;
  return data;
}

function breadcrumbs(items, abs) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: abs(it.path) })),
  };
}

function faqPage(faqs) {
  if (!faqs.length) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
  };
}

function service(s, c, abs) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: s.name,
    serviceType: s.name,
    description: s.summary,
    url: abs(`/services/${s.slug}/`),
    provider: { '@id': abs('/') + '#business' },
    areaServed: c.business.serviceAreas.map((n) => ({ '@type': 'Place', name: n })),
  };
}

function sitemap(pages, abs, lastmod) {
  const urls = pages.filter((p) => p.sitemap).map((p) =>
    `  <url><loc>${abs(p.path)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}<priority>${p.priority || '0.5'}</priority></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

function robots(c, abs) {
  if (c.site.demoMode) return 'User-agent: *\nDisallow: /\n';
  return `User-agent: *\nDisallow: /admin\nDisallow: /api/\nDisallow: /thank-you/\n\nSitemap: ${abs('/sitemap.xml')}\n`;
}

module.exports = { localBusiness, breadcrumbs, faqPage, service, sitemap, robots };
