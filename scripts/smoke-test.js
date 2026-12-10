#!/usr/bin/env node
'use strict';
/** End-to-end smoke test against a throwaway copy of the starter. Run: npm test */
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const { hashPassword } = require('../src/auth');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tss-'));
fs.copyFileSync(path.join(__dirname, '../clients/_starter/content.json'), path.join(dir, 'content.json'));
fs.writeFileSync(path.join(dir, 'users.json'), JSON.stringify([{ username: 'agency', role: 'agency', ...hashPassword('agency-pass-123') }, { username: 'owner', role: 'client', ...hashPassword('owner-pass-123') }]));
process.env.CLIENT_DIR = dir;
process.env.STATUS_TTL_MS = '0';
const { server } = require('../server');

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const req = async (p, o = {}) => { const r = await fetch(base + p, { redirect: 'manual', ...o }); return { r, text: await r.text() }; };
  let pass = 0; const ok = (c, m) => { assert.ok(c, m); pass++; console.log('  ✓', m); };

  // Public pages
  for (const p of ['/', '/services/', '/services/ac-repair/', '/products/', '/about/', '/contact/', '/privacy/', '/thank-you/']) {
    const { r, text } = await req(p); ok(r.status === 200 && text.includes('</html>'), `GET ${p} 200`);
  }
  ok((await req('/nope/')).r.status === 404, '404 page');
  ok((await req('/services')).r.status === 301, 'trailing-slash redirect');
  const home = (await req('/')).text;
  ok(home.includes('noindex') && home.includes('Demo preview'), 'demo mode = noindex + banner');
  ok(home.includes('application/ld+json') && home.includes('"@type":["Plumber","HVACBusiness"]'), 'LocalBusiness JSON-LD');
  ok(!/aggregateRating|reviewRating/.test(home), 'no review markup');
  ok((await req('/robots.txt')).text.includes('Disallow: /'), 'robots blocks demo');
  ok((await req('/sitemap.xml')).text.includes('/services/ac-repair/'), 'sitemap lists services');

  // Leads
  const lead = { name: 'Test Person', phone: '(312) 555-1234', zip: '60601', service: 'Air Conditioning Repair', urgency: 'As soon as possible', ts: String(Date.now() - 10000) };
  const post = (b) => req('/api/leads', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(b) });
  ok(JSON.parse((await post(lead)).text).ok, 'valid lead accepted');
  const bad = await post({ name: '', phone: '12', zip: '', service: '' });
  ok(bad.r.status === 400 && JSON.parse(bad.text).errors.phone, 'invalid lead rejected with field errors');
  await post({ ...lead, company_website: 'http://spam' });
  const form = await req('/api/leads', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ ...lead, name: 'No JS' }).toString() });
  ok(form.r.status === 303 && form.r.headers.get('location') === '/thank-you/', 'no-JS form post redirects');

  // Admin
  ok((await req('/admin/api/content')).r.status === 401, 'admin API requires login');
  const login = async (u, pw) => {
    const { r } = await req('/admin/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: pw }) });
    const cookie = (r.headers.get('set-cookie') || '').split(';')[0];
    const s = JSON.parse((await req('/admin/api/session', { headers: { cookie } })).text);
    return { cookie, csrf: s.csrf, status: r.status };
  };
  ok((await login('agency', 'wrong')).status === 401, 'wrong password rejected');
  const ag = await login('agency', 'agency-pass-123');
  const H = (s) => ({ cookie: s.cookie, 'X-CSRF-Token': s.csrf, 'Content-Type': 'application/json' });
  const leads = JSON.parse((await req('/admin/api/leads', { headers: H(ag) })).text);
  ok(leads.length === 2 && !leads.some((l) => l.name === 'Test Person' && l.company_website), 'leads stored (spam dropped)');
  const patched = await req('/admin/api/leads/' + leads[0].id, { method: 'PATCH', headers: H(ag), body: JSON.stringify({ status: 'contacted', notes: 'Called back' }) });
  ok(JSON.parse(patched.text).status === 'contacted', 'lead status update');
  ok((await req('/admin/api/leads/' + leads[0].id, { method: 'PATCH', headers: { ...H(ag), 'X-CSRF-Token': 'x' }, body: '{}' })).r.status === 403, 'CSRF enforced');
  ok((await req('/admin/api/leads.csv', { headers: H(ag) })).text.includes('Test Person'), 'CSV export');

  let content = JSON.parse((await req('/admin/api/content', { headers: H(ag) })).text);
  content.business.name = 'Acme Test Plumbing';
  content.services[0].sample = false;
  let saved = await req('/admin/api/content', { method: 'PUT', headers: H(ag), body: JSON.stringify({ content, baseUpdatedAt: content.meta.updatedAt }) });
  ok(saved.r.status === 200, 'agency saves content');
  ok((await req('/')).text.includes('Acme Test Plumbing'), 'site updates immediately');
  const stale = await req('/admin/api/content', { method: 'PUT', headers: H(ag), body: JSON.stringify({ content, baseUpdatedAt: 'old' }) });
  ok(stale.r.status === 409, 'concurrent edit conflict detected');

  // Client role cannot change agency-only sections
  const cl = await login('owner', 'owner-pass-123');
  content = JSON.parse((await req('/admin/api/content', { headers: H(cl) })).text);
  content.theme.primary = '#ff0000'; content.business.tagline = 'Edited by owner';
  saved = JSON.parse((await req('/admin/api/content', { method: 'PUT', headers: H(cl), body: JSON.stringify({ content, baseUpdatedAt: content.meta.updatedAt }) })).text);
  ok(saved.theme.primary !== '#ff0000' && saved.business.tagline === 'Edited by owner', 'client role: business editable, theme locked');

  // Production mode hides sample content
  content = saved; content.site.demoMode = false;
  await req('/admin/api/content', { method: 'PUT', headers: H(ag), body: JSON.stringify({ content, baseUpdatedAt: content.meta.updatedAt }) });
  const live = (await req('/services/')).text;
  ok(live.includes('Leak Detection') && !live.includes('Drain Cleaning'), 'sample services hidden when demo mode off');
  ok(!(await req('/')).text.includes('noindex'), 'live mode indexable');
  ok((await req('/services/drain-cleaning/')).r.status === 404, 'sample service page not published');

  // XSS: content is escaped
  content = JSON.parse((await req('/admin/api/content', { headers: H(ag) })).text);
  content.business.tagline = '<script>alert(1)</script>';
  await req('/admin/api/content', { method: 'PUT', headers: H(ag), body: JSON.stringify({ content, baseUpdatedAt: content.meta.updatedAt }) });
  ok(!(await req('/')).text.includes('<script>alert(1)'), 'content HTML-escaped');
  ok(JSON.parse((await req('/admin/api/history', { headers: H(ag) })).text).length >= 3, 'version history kept');

  // Suspend switch (status.json is what `sitectl suspend` writes)
  fs.writeFileSync(path.join(dir, 'status.json'), JSON.stringify({ suspended: true, publicMessage: 'Back soon.' }));
  const sus = await req('/');
  ok(sus.r.status === 503 && sus.text.includes('Back soon.') && sus.r.headers.get('retry-after'), 'suspended: site returns 503 page');
  ok((await req('/services/')).r.status === 503, 'suspended: every public page is offline');
  ok((await post(lead)).r.status === 503, 'suspended: lead form refuses submissions');
  ok(JSON.parse((await req('/healthz')).text).suspended === true, 'suspended: healthz reports it');
  ok(JSON.parse((await req('/admin/api/session', { headers: H(cl) })).text).suspended === true, 'suspended: admin session flags it');
  ok((await req('/admin/api/leads.csv', { headers: H(cl) })).r.status === 200, 'suspended: owner can still export leads');
  content = JSON.parse((await req('/admin/api/content', { headers: H(cl) })).text);
  ok((await req('/admin/api/content', { method: 'PUT', headers: H(cl), body: JSON.stringify({ content, baseUpdatedAt: content.meta.updatedAt }) })).r.status === 403, 'suspended: owner edits blocked');
  fs.writeFileSync(path.join(dir, 'status.json'), JSON.stringify({ suspended: false }));
  ok((await req('/')).r.status === 200, 'resumed: site back online');

  console.log(`\n  ${pass} checks passed\n`);
  server.close(); fs.rmSync(dir, { recursive: true, force: true });
})().catch((e) => { console.error('\n  ✗', e.message); process.exit(1); });
