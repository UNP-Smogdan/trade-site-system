'use strict';
/**
 * Content model helpers: defaults, normalization and the list of
 * sections that only the agency (not the client) may edit.
 */
const fs = require('fs');
const path = require('path');
const { slugify, isHex, uid, DAY_ORDER } = require('./util');

const STARTER = path.join(__dirname, '..', 'clients', '_starter', 'content.json');
const DEFAULTS = JSON.parse(fs.readFileSync(STARTER, 'utf8'));

/** Top-level keys a "client" role cannot change (theme, tracking, SEO plumbing). */
const AGENCY_ONLY = ['site', 'theme', 'seo', 'analytics', 'integrations'];
const FONTS = ['system', 'humanist', 'geometric', 'classic'];
const CATEGORIES = ['renovation', 'plumbing', 'hvac', 'other'];

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

function withDefaults(obj, def) {
  if (!isObj(def)) return obj === undefined ? def : obj;
  const out = isObj(obj) ? { ...obj } : {};
  for (const k of Object.keys(def)) {
    if (Array.isArray(def[k])) out[k] = Array.isArray(out[k]) ? out[k] : [];
    else if (isObj(def[k])) out[k] = withDefaults(out[k], def[k]);
    else if (out[k] === undefined || out[k] === null) out[k] = def[k];
  }
  return out;
}

const str = (v, max = 5000) => (v === undefined || v === null ? '' : String(v)).slice(0, max);

function normalize(input) {
  const c = withDefaults(input, DEFAULTS);
  const t = c.theme;
  for (const k of ['primary', 'accent', 'dark']) if (!isHex(t[k])) t[k] = DEFAULTS.theme[k];
  if (!FONTS.includes(t.font)) t.font = 'system';
  const r = parseInt(t.radius, 10);
  t.radius = String(Number.isFinite(r) ? Math.max(0, Math.min(28, r)) : 14);
  if (!['plumbing', 'hvac', 'both', 'renovation'].includes(c.site.industry)) c.site.industry = 'both';
  c.site.baseUrl = str(c.site.baseUrl, 300).trim().replace(/\/+$/, '') || DEFAULTS.site.baseUrl;

  const listKeys = ['services', 'products', 'reviews', 'faqs'];
  for (const k of listKeys) c[k] = (c[k] || []).filter(isObj).map((i) => ({ ...i, id: str(i.id, 40) || uid() }));
  c.home.whyUs = (c.home.whyUs || []).filter(isObj).map((i) => ({ ...i, id: i.id || uid() }));
  c.home.processSteps = (c.home.processSteps || []).filter(isObj).map((i) => ({ ...i, id: i.id || uid() }));

  // Unique, URL-safe service slugs
  const seen = new Set();
  for (const s of c.services) {
    let base = slugify(s.slug || s.name) || 'service';
    let slug = base, n = 2;
    while (seen.has(slug)) slug = `${base}-${n++}`;
    seen.add(slug);
    s.slug = slug;
    if (!CATEGORIES.includes(s.category)) s.category = 'other';
    s.bullets = Array.isArray(s.bullets) ? s.bullets.map((x) => str(x, 200)).filter(Boolean) : [];
    s.faqs = Array.isArray(s.faqs) ? s.faqs.filter((f) => isObj(f) && f.q && f.a) : [];
  }
  // Reviews must say where they came from; nothing is shown unless verified.
  for (const r of c.reviews) {
    const rating = parseInt(r.rating, 10);
    r.rating = rating >= 1 && rating <= 5 ? rating : '';
    r.verified = r.verified === true;
  }
  const b = c.business;
  b.hours = (b.hours || []).filter(isObj).map((h) => ({
    days: (Array.isArray(h.days) ? h.days : []).filter((d) => DAY_ORDER.includes(d)),
    opens: /^\d{2}:\d{2}$/.test(h.opens) ? h.opens : '08:00',
    closes: /^\d{2}:\d{2}$/.test(h.closes) ? h.closes : '17:00',
  }));
  for (const k of ['serviceAreas', 'licenses', 'highlights']) {
    b[k] = (Array.isArray(b[k]) ? b[k] : []).map((x) => str(x, 120).trim()).filter(Boolean);
  }
  return c;
}

/** Apply an edit from a user; clients cannot touch agency-only sections. */
function applyEdit(current, incoming, role) {
  const next = isObj(incoming) ? { ...incoming } : {};
  if (role !== 'agency') for (const k of AGENCY_ONLY) next[k] = current[k];
  next.meta = current.meta;
  return normalize(next);
}

module.exports = { DEFAULTS, AGENCY_ONLY, FONTS, CATEGORIES, normalize, applyEdit, withDefaults };
