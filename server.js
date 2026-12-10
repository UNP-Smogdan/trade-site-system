#!/usr/bin/env node
'use strict';
/**
 * Trade Site System server — one process per client site.
 *   - Public website rendered from clients/<slug>/content.json
 *   - POST /api/leads   lead capture (spam-protected, rate-limited)
 *   - /admin            admin dashboard for the business + agency
 *
 * Env: CLIENT_DIR (default clients/demo), PORT (3000), HOST, LEAD_WEBHOOK_URL,
 *      ALLOWED_ORIGINS (comma list, for static sites posting leads cross-origin),
 *      TRUST_PROXY=1 (behind a reverse proxy / load balancer)
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { openDb } = require('./src/db');
const { createRenderer } = require('./src/render');
const { applyEdit, normalize, AGENCY_ONLY } = require('./src/content');
const { verifyPassword, hashPassword, strongEnough, Sessions, RateLimiter } = require('./src/auth');
const { runChecks } = require('./src/check');
const { uid } = require('./src/util');
const { renderSuspended } = require('./src/suspended');
const { slotOf } = require('./src/photo-slots');

const ROOT = __dirname;
const CLIENT_DIR = path.resolve(ROOT, process.env.CLIENT_DIR || 'clients/demo');
const PORT = +process.env.PORT || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);

let db = null; // opened in start() — local files or Supabase
const sessions = new Sessions();
const leadLimiter = new RateLimiter(6, 10 * 60 * 1000);
const loginLimiter = new RateLimiter(10, 15 * 60 * 1000);

const MIME = { '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.html': 'text/html; charset=utf-8', '.ico': 'image/x-icon' };
const assetVersion = crypto.createHash('sha1').update(fs.readFileSync(path.join(ROOT, 'public/assets/site.css')) + fs.readFileSync(path.join(ROOT, 'public/assets/site.js'))).digest('hex').slice(0, 10);

// ---------- account status (suspend switch) ----------
// clients/<slug>/status.json is written by `sitectl suspend|resume`. Re-read every few seconds; no restart needed.
const STATUS_TTL = process.env.STATUS_TTL_MS !== undefined ? +process.env.STATUS_TTL_MS : 3000;
let statusCache = { at: -Infinity, v: { suspended: false } };
async function accountStatus() {
  if (Date.now() - statusCache.at < STATUS_TTL) return statusCache.v;
  let v = {};
  try { v = { ...(await db.status()) }; } catch { v = {}; }
  v.suspended = v.suspended === true;
  statusCache = { at: Date.now(), v };
  return v;
}
const SUSPENDED_EDIT = 'This account is suspended, so changes are turned off. Contact your website provider.';

// "/assets/photos/<slot>.jpg" in content -> the real photo URL (local file or Supabase Storage), or "" if not uploaded yet
const resolvePhoto = (u) => { const slot = slotOf(u); return slot ? db.photoUrl(slot) : u; };

// ---------- rendering cache (rebuilt whenever content is saved) ----------
let rendered = null;
function site() {
  if (!rendered) {
    const r = createRenderer(db.content(), { assetVersion, resolvePhoto });
    const map = new Map(r.pages.map((p) => [p.path, p]));
    rendered = { r, map, cache: new Map() };
  }
  return rendered;
}
const invalidate = () => { rendered = null; };

// ---------- helpers ----------
const PUBLIC_CSP = "default-src 'self'; script-src 'self' https://www.googletagmanager.com https://www.google-analytics.com https://connect.facebook.net; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com https://www.facebook.com; frame-src https://www.googletagmanager.com; frame-ancestors 'self'; base-uri 'self'; form-action 'self'";
const ADMIN_CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";

function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', ...headers });
  res.end(body);
}
const json = (res, status, obj, headers = {}) => send(res, status, JSON.stringify(obj), { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
const html = (res, status, body, extra = {}) => send(res, status, body, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': PUBLIC_CSP, 'X-Frame-Options': 'SAMEORIGIN', 'Cache-Control': 'public, max-age=60', ...extra });

function clientIp(req) {
  if (TRUST_PROXY && req.headers['x-forwarded-for']) return String(req.headers['x-forwarded-for']).split(',')[0].trim();
  return req.socket.remoteAddress || '';
}
const isHttps = (req) => (TRUST_PROXY && req.headers['x-forwarded-proto'] === 'https') || req.socket.encrypted;

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(Object.assign(new Error('Payload too large'), { status: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}
async function parseBody(req, limit = 256 * 1024) {
  const raw = await readBody(req, limit);
  const type = String(req.headers['content-type'] || '');
  if (type.includes('application/json')) { try { return JSON.parse(raw || '{}'); } catch { throw Object.assign(new Error('Invalid JSON'), { status: 400 }); } }
  if (type.includes('application/x-www-form-urlencoded')) return Object.fromEntries(new URLSearchParams(raw));
  return {};
}
function cookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) { const i = part.indexOf('='); if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); }
  return out;
}
function serveFile(res, file, cache = 'public, max-age=3600') {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, 'Not found', { 'Content-Type': 'text/plain' });
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': cache, 'X-Content-Type-Options': 'nosniff' });
    fs.createReadStream(file).pipe(res);
  });
}
function safeJoin(base, rel) {
  const p = path.normalize(path.join(base, rel));
  return p.startsWith(base + path.sep) ? p : null;
}

// ---------- leads ----------
const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max);

function validateLead(d, content) {
  const errors = {};
  const lead = {
    name: clean(d.name, 100), phone: clean(d.phone, 30), email: clean(d.email, 120), zip: clean(d.zip, 60),
    service: clean(d.service, 120), urgency: clean(d.urgency, 60), message: clean(d.message, 2000),
  };
  if (!lead.name) errors.name = 'Please enter your name.';
  const us = (content.business.address.country || 'US') === 'US';
  if ((lead.phone.match(/\d/g) || []).length < (us ? 10 : 7)) errors.phone = 'Please enter a valid phone number.';
  if (lead.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lead.email)) errors.email = 'Please check your email address.';
  if (us ? !/^[A-Za-z0-9 -]{3,10}$/.test(lead.zip) : lead.zip.length < 2) errors.zip = us ? 'Please enter your ZIP code.' : 'Please enter your community or area.';
  const allowed = new Set([...content.services.map((s) => s.name), 'Other / not sure']);
  if (!lead.service) errors.service = 'Please choose a service.';
  else if (!allowed.has(lead.service)) lead.service = 'Other / not sure';
  const a = d.attribution && typeof d.attribution === 'object' ? d.attribution : {};
  lead.source = {
    page: clean(d.page, 200), formLocation: clean(d.form_loc, 40), landingPage: clean(a.landing_page, 300), referrer: clean(a.referrer, 300),
    utm_source: clean(a.utm_source, 100), utm_medium: clean(a.utm_medium, 100), utm_campaign: clean(a.utm_campaign, 150), utm_term: clean(a.utm_term, 150), utm_content: clean(a.utm_content, 150),
    gclid: clean(a.gclid, 200), fbclid: clean(a.fbclid, 200), msclkid: clean(a.msclkid, 200),
  };
  return { lead, errors };
}

async function notify(lead, content) {
  const url = process.env.LEAD_WEBHOOK_URL || content.integrations.leadWebhookUrl;
  if (!url || !/^https:\/\//.test(url)) return;
  const text = `New website lead for ${content.business.name}: ${lead.name} (${lead.phone}) — ${lead.service}${lead.urgency ? ', ' + lead.urgency : ''}${lead.zip ? (us ? ', ZIP ' : ', area: ') + lead.zip : ''}`;
  try {
    await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, lead, business: content.business.name }), signal: AbortSignal.timeout(8000) });
  } catch (e) { console.error('[lead webhook] failed:', e.message); }
}

async function handleLead(req, res) {
  const origin = req.headers.origin;
  const cors = origin && ALLOWED_ORIGINS.includes(origin) ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {};
  if (req.method === 'OPTIONS') return send(res, 204, '', { ...cors, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' });
  const wantsJson = String(req.headers.accept || '').includes('application/json') || String(req.headers['content-type'] || '').includes('json');
  const reply = (status, obj, redirect) => (wantsJson ? json(res, status, obj, cors) : send(res, 303, '', { Location: redirect }));
  const content = db.content();
  if ((await accountStatus()).suspended) return reply(503, { ok: false, error: 'This website is temporarily unavailable.' }, '/');
  if (!leadLimiter.hit(clientIp(req))) return reply(429, { ok: false, error: 'Too many requests. Please call us instead.' }, '/contact/?error=rate');
  let d;
  try { d = await parseBody(req, 32 * 1024); } catch (e) { return reply(e.status || 400, { ok: false, error: e.message }, '/contact/?error=1'); }

  // Spam traps: honeypot field filled, or submitted faster than a human could type. Pretend success.
  const ts = +d.ts;
  if (d.company_website || (ts && Date.now() - ts < 2500)) return reply(200, { ok: true, redirect: '/thank-you/' }, '/thank-you/');

  const { lead, errors } = validateLead(d, content);
  if (Object.keys(errors).length) return reply(400, { ok: false, errors }, '/contact/?error=1');
  const record = await db.addLead({ id: uid(), createdAt: new Date().toISOString(), status: 'new', notes: '', ...lead });
  notify(record, content);
  return reply(200, { ok: true, redirect: '/thank-you/' }, '/thank-you/');
}

// ---------- admin API ----------
const STATUSES = ['new', 'contacted', 'scheduled', 'won', 'lost', 'spam'];

function session(req) { return sessions.get(cookies(req).sid); }
function sameOrigin(req) {
  const o = req.headers.origin; if (!o) return true;
  try { return new URL(o).host === req.headers.host; } catch { return false; }
}

async function handleAdminApi(req, res, url) {
  const route = url.pathname.replace(/^\/admin\/api/, '') || '/';
  const m = req.method;
  if (m !== 'GET' && !sameOrigin(req)) return json(res, 403, { error: 'Bad origin' });

  if (route === '/login' && m === 'POST') {
    if (!loginLimiter.hit(clientIp(req))) return json(res, 429, { error: 'Too many attempts. Try again later.' });
    const { username, password } = await parseBody(req);
    const user = await db.findUser(String(username || '').trim().toLowerCase());
    if (!user || !verifyPassword(password, user)) return json(res, 401, { error: 'Incorrect username or password.' });
    const s = sessions.create(user);
    const cookie = `sid=${s.id}; Path=/; HttpOnly; SameSite=Strict; Max-Age=43200${isHttps(req) ? '; Secure' : ''}`;
    return json(res, 200, { ok: true }, { 'Set-Cookie': cookie });
  }

  const s = session(req);
  if (!s) return json(res, 401, { error: 'Not signed in' });
  if (m !== 'GET' && req.headers['x-csrf-token'] !== s.csrf) return json(res, 403, { error: 'Session expired. Reload the page.' });
  const isAgency = s.role === 'agency';

  const st = await accountStatus();
  if (route === '/session' && m === 'GET') return json(res, 200, { username: s.username, role: s.role, csrf: s.csrf, agencyOnly: AGENCY_ONLY, suspended: st.suspended });
  if (st.suspended && !isAgency && ['/content', '/upload', '/history/restore'].includes(route) && m !== 'GET') return json(res, 403, { error: SUSPENDED_EDIT });
  if (route === '/logout' && m === 'POST') { sessions.destroy(s.id); return json(res, 200, { ok: true }, { 'Set-Cookie': 'sid=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0' }); }

  if (route === '/content' && m === 'GET') return json(res, 200, db.content());
  if (route === '/content' && m === 'PUT') {
    const body = await parseBody(req, 2 * 1024 * 1024);
    const current = db.content();
    if (body.baseUpdatedAt !== undefined && body.baseUpdatedAt !== (current.meta.updatedAt || '')) {
      return json(res, 409, { error: 'Someone else saved changes since you opened this page. Reload to get the latest version.' });
    }
    const next = applyEdit(current, body.content, s.role);
    const saved = await db.saveContent(next, s.username);
    invalidate();
    return json(res, 200, saved);
  }
  if (route === '/photos' && m === 'GET') {
    const { PHOTO_SLOTS } = require('./src/photo-slots');
    return json(res, 200, { db: db.kind, library: db.photoLibrary(), slots: PHOTO_SLOTS.map((p) => ({ ...p, url: db.photoUrl(p.slot) })) });
  }
  if (route === '/photos/refresh' && m === 'POST') {
    const changed = await db.refreshPhotos(true); if (changed) invalidate();
    return json(res, 200, { ok: true, changed });
  }
  if (route === '/check' && m === 'GET') return json(res, 200, runChecks(db.content()));

  if (route === '/history' && m === 'GET') return json(res, 200, await db.history());
  if (route === '/history/restore' && m === 'POST') {
    if (!isAgency) return json(res, 403, { error: 'Only the agency account can restore versions.' });
    const { file } = await parseBody(req);
    const old = await db.readHistory(String(file || ''));
    if (!old) return json(res, 404, { error: 'Version not found' });
    const saved = await db.saveContent(normalize(old), s.username + ' (restore)'); invalidate();
    return json(res, 200, saved);
  }

  if (route === '/leads' && m === 'GET') return json(res, 200, await db.listLeads());
  if (route === '/leads.csv' && m === 'GET') {
    const cols = ['createdAt', 'status', 'name', 'phone', 'email', 'zip', 'service', 'urgency', 'message', 'notes', 'source.page', 'source.landingPage', 'source.referrer', 'source.utm_source', 'source.utm_medium', 'source.utm_campaign', 'source.gclid'];
    const get = (o, k) => k.split('.').reduce((a, p) => (a ? a[p] : ''), o) ?? '';
    const cell = (v) => { let x = String(v); if (/^[=+\-@\t\r]/.test(x)) x = "'" + x; return `"${x.replace(/"/g, '""')}"`; };
    const csv = [cols.join(','), ...(await db.listLeads()).map((l) => cols.map((k) => cell(get(l, k))).join(','))].join('\r\n');
    return send(res, 200, '﻿' + csv, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="leads-${new Date().toISOString().slice(0, 10)}.csv"`, 'Cache-Control': 'no-store' });
  }
  const lm = /^\/leads\/([a-f0-9-]{6,40})$/.exec(route);
  if (lm && (m === 'PATCH' || m === 'DELETE')) {
    if (m === 'DELETE') return (await db.deleteLead(lm[1])) ? json(res, 200, { ok: true }) : json(res, 404, { error: 'Lead not found' });
    const body = await parseBody(req);
    const patch = { updatedAt: new Date().toISOString(), updatedBy: s.username };
    if (body.status !== undefined && STATUSES.includes(body.status)) patch.status = body.status;
    if (body.notes !== undefined) patch.notes = clean(body.notes, 5000);
    const updated = await db.updateLead(lm[1], patch);
    return updated ? json(res, 200, updated) : json(res, 404, { error: 'Lead not found' });
  }

  if (route === '/upload' && m === 'POST') {
    const { data } = await parseBody(req, 7 * 1024 * 1024);
    const buf = Buffer.from(String(data || '').replace(/^data:[^,]+,/, ''), 'base64');
    if (!buf.length || buf.length > 5 * 1024 * 1024) return json(res, 400, { error: 'Image must be under 5 MB.' });
    let ext = '';
    if (buf[0] === 0x89 && buf.toString('ascii', 1, 4) === 'PNG') ext = 'png';
    else if (buf[0] === 0xff && buf[1] === 0xd8) ext = 'jpg';
    else if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') ext = 'webp';
    if (!ext) return json(res, 400, { error: 'Use a PNG, JPG or WebP image.' });
    return json(res, 200, { url: await db.saveUpload(buf, ext) });
  }

  if (route === '/password' && m === 'POST') {
    const { current, next } = await parseBody(req);
    const u = await db.findUser(s.username);
    if (!u || !verifyPassword(current, u)) return json(res, 400, { error: 'Current password is incorrect.' });
    if (!strongEnough(next)) return json(res, 400, { error: 'New password must be at least 10 characters.' });
    await db.updateUser(s.username, hashPassword(next));
    return json(res, 200, { ok: true });
  }

  return json(res, 404, { error: 'Not found' });
}

// ---------- router ----------
async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  let p = url.pathname;
  try { p = decodeURIComponent(p); } catch { return send(res, 400, 'Bad request'); }

  if (p === '/healthz') return json(res, 200, { ok: true, db: db.kind, suspended: (await accountStatus()).suspended });
  if (p === '/api/leads') {
    if (req.method === 'POST' || req.method === 'OPTIONS') return handleLead(req, res);
    return send(res, 405, 'Method not allowed', { Allow: 'POST' });
  }
  if (p.startsWith('/admin/api/')) return handleAdminApi(req, res, url);
  if (p === '/admin' || p === '/admin/') {
    return send(res, 200, fs.readFileSync(path.join(ROOT, 'public/admin/index.html')), { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': ADMIN_CSP, 'X-Frame-Options': 'DENY', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' });
  }
  if (p.startsWith('/admin/static/')) {
    const f = safeJoin(path.join(ROOT, 'public/admin'), p.slice('/admin/static/'.length));
    return f ? serveFile(res, f, 'no-cache') : send(res, 404, 'Not found');
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
  if (p.startsWith('/assets/')) {
    const f = safeJoin(path.join(ROOT, 'public/assets'), p.slice(8));
    return f ? serveFile(res, f, url.search ? 'public, max-age=31536000, immutable' : 'public, max-age=3600') : send(res, 404, 'Not found');
  }
  if (p.startsWith('/uploads/')) {
    const name = p.slice(9);
    if (!/^[a-z0-9-]+\.(png|jpe?g|webp)$/i.test(name)) return send(res, 404, 'Not found');
    const dir = db.uploadsDir();
    return dir ? serveFile(res, path.join(dir, name), 'public, max-age=604800') : send(res, 404, 'Not found');
  }
  const st = await accountStatus();
  if (st.suspended) {
    return send(res, 503, renderSuspended(db.content(), st), { 'Content-Type': 'text/html; charset=utf-8', 'Retry-After': '86400', 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'" });
  }
  const { r, map, cache } = site();
  if (p === '/robots.txt') return send(res, 200, r.robots(), { 'Content-Type': 'text/plain; charset=utf-8' });
  if (p === '/sitemap.xml') return send(res, 200, r.sitemap(), { 'Content-Type': 'application/xml; charset=utf-8' });
  if (p === '/favicon.ico') return serveFile(res, path.join(ROOT, 'public/assets/favicon.svg'));
  if (!p.endsWith('/') && map.has(p + '/')) return send(res, 301, '', { Location: p + '/' + url.search });
  const page = map.get(p);
  if (!page) return html(res, 404, r.notFound(), { 'Cache-Control': 'no-store' });
  if (!cache.has(p)) cache.set(p, page.render());
  const extra = p === '/thank-you/' ? { 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store' } : {};
  return html(res, 200, cache.get(p), extra);
}

const server = http.createServer((req, res) => {
  handle(req, res).catch((e) => {
    if (!res.headersSent) json(res, e.status || 500, { error: e.status ? e.message : 'Server error' });
    if (!e.status) console.error(e);
  });
});

async function start(port = PORT, host = HOST) {
  db = await openDb({ clientDir: CLIENT_DIR });
  // Re-render when photos change in Supabase Storage (checked every 5 minutes)
  if (db.kind === 'supabase') setInterval(async () => { try { if (await db.refreshPhotos()) invalidate(); } catch (e) { console.error('[photos]', e.message); } }, 5 * 60 * 1000).unref();
  await new Promise((r) => server.listen(port, host, r));
  return server;
}

if (require.main === module) {
  start().then(async () => {
    const c = db.content();
    console.log(`\n  ${c.business.name}\n  Site:   http://localhost:${PORT}/\n  Admin:  http://localhost:${PORT}/admin\n  Data:   ${db.kind === 'supabase' ? 'Supabase (' + process.env.CLIENT_SLUG + ')' : path.relative(ROOT, CLIENT_DIR)}${c.site.demoMode ? '\n  (demo mode: noindex + demo banner + photo placeholders)' : ''}\n`);
    if (!(await db.listUsers()).length) console.log('  ! No admin users yet. Create one:\n    npm run user -- add <username> --role agency' + (db.kind === 'file' ? ' --dir ' + path.relative(ROOT, CLIENT_DIR) : '') + '\n');
  }).catch((e) => { console.error('\n  ✗ Could not start: ' + e.message + '\n'); process.exit(1); });
}

module.exports = { server, start, getDb: () => db };
