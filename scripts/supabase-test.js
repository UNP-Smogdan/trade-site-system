#!/usr/bin/env node
'use strict';
/** Tests Supabase mode against an in-memory fake of the Supabase REST + Storage APIs. Run: npm test */
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const assert = require('assert');
const { spawn } = require('child_process');
const run = (args, env) => new Promise((resolve) => {
  const c = spawn(process.execPath, args, { env }); let stdout = '', stderr = '';
  c.stdout.on('data', (d) => (stdout += d)); c.stderr.on('data', (d) => (stderr += d));
  c.on('close', (status) => resolve({ status, stdout, stderr }));
});
const { hashPassword } = require('../src/auth');

// ---------------------------------------------------------------- fake Supabase
const KEY = 'test-service-role-key';
const db = { clients: [], site_content: [], content_versions: [], admin_users: [], leads: [] };
const files = new Map(); // "bucket/path" -> { buf, updated_at }
let seq = 1;
const now = () => new Date().toISOString();
function filterRows(rows, q) {
  let out = rows.filter((r) => [...q].every(([k, v]) => ['select', 'order', 'limit', 'on_conflict'].includes(k) || (v.startsWith('eq.') && String(r[k]) === v.slice(3))));
  if (q.get('order')) { const [col, dir] = q.get('order').split('.'); out = out.sort((a, b) => (a[col] > b[col] ? 1 : -1) * (dir === 'desc' ? -1 : 1)); }
  if (q.get('limit')) out = out.slice(0, +q.get('limit'));
  return out;
}
const fake = http.createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks);
  const send = (st, body) => { res.writeHead(st, { 'Content-Type': 'application/json' }); res.end(body === undefined ? '' : JSON.stringify(body)); };
  const u = new URL(req.url, 'http://x');
  if (u.pathname.startsWith('/storage/v1/object/public/')) {
    const f = files.get(decodeURIComponent(u.pathname.slice('/storage/v1/object/public/'.length)));
    if (!f) return send(404, { error: 'not found' });
    res.writeHead(200, { 'Content-Type': 'image/jpeg' }); return res.end(f.buf);
  }
  if (req.headers.apikey !== KEY || req.headers.authorization !== `Bearer ${KEY}`) return send(401, { message: 'Invalid API key' });
  if (u.pathname.startsWith('/storage/v1/object/list/')) {
    const bucket = u.pathname.split('/').pop(); const { prefix } = JSON.parse(raw);
    const items = [...files].filter(([k]) => k.startsWith(`${bucket}/${prefix}/`) && !k.slice(bucket.length + prefix.length + 2).includes('/'))
      .map(([k, f]) => ({ name: k.split('/').pop(), id: crypto.createHash('md5').update(k).digest('hex'), updated_at: f.updated_at }));
    return send(200, items);
  }
  if (u.pathname.startsWith('/storage/v1/object/')) { files.set(decodeURIComponent(u.pathname.slice('/storage/v1/object/'.length)), { buf: raw, updated_at: now() }); return send(200, { Key: 'ok' }); }
  const table = u.pathname.replace('/rest/v1/', ''); const rows = db[table];
  if (!rows) return send(404, { message: 'no table' });
  const prefer = String(req.headers.prefer || ''); const rep = prefer.includes('return=representation');
  if (req.method === 'GET') return send(200, filterRows(rows, u.searchParams));
  if (req.method === 'POST') {
    const body = JSON.parse(raw); const list = Array.isArray(body) ? body : [body]; const out = [];
    for (const b of list) {
      const conflict = u.searchParams.get('on_conflict');
      const ex = conflict && prefer.includes('merge-duplicates') && rows.find((r) => r[conflict] === b[conflict]);
      if (ex) { Object.assign(ex, b); out.push(ex); continue; }
      if (table === 'admin_users' && rows.some((r) => r.client_id === b.client_id && r.username === b.username)) return send(409, { message: 'duplicate key' });
      const row = { ...b };
      if (table === 'content_versions') { row.id = seq++; row.saved_at = row.saved_at || now(); }
      else if (table !== 'site_content') row.id = row.id || crypto.randomUUID();
      if (table === 'leads') row.created_at = now();
      if (table === 'clients') Object.assign(row, { status: 'active', public_message: '', suspended_reason: '', created_at: now() }, b);
      if (table === 'admin_users') row.created_at = now();
      rows.push(row); out.push(row);
    }
    return send(201, rep ? out : undefined);
  }
  const hit = filterRows(rows, u.searchParams);
  if (req.method === 'PATCH') { const b = JSON.parse(raw); hit.forEach((r) => Object.assign(r, b)); return send(200, rep ? hit : undefined); }
  if (req.method === 'DELETE') { db[table] = rows.filter((r) => !hit.includes(r)); return send(200, rep ? hit : undefined); }
  send(405, {});
});

// ---------------------------------------------------------------- test
(async () => {
  await new Promise((r) => fake.listen(0, '127.0.0.1', r));
  const SB = `http://127.0.0.1:${fake.address().port}`;
  files.set('site-photos/shared/ac-repair.jpg', { buf: Buffer.from('jpg'), updated_at: now() });
  files.set('site-photos/clients/acme/hero.jpg', { buf: Buffer.from('jpg'), updated_at: now() });

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tss-sb-'));
  fs.copyFileSync(path.join(__dirname, '../clients/_starter/content.json'), path.join(dir, 'content.json'));
  fs.writeFileSync(path.join(dir, 'users.json'), JSON.stringify([{ username: 'agency', role: 'agency', ...hashPassword('agency-pass-123') }]));
  Object.assign(process.env, { CLIENT_DIR: dir, SUPABASE_URL: SB, SUPABASE_SERVICE_ROLE_KEY: KEY, CLIENT_SLUG: 'acme', STATUS_TTL_MS: '0', DB_STATUS_TTL_MS: '0' });
  const { start, server } = require('../server');
  const log = console.log; console.log = () => {}; await start(0, '127.0.0.1'); console.log = log;
  const base = `http://127.0.0.1:${server.address().port}`;
  const req = async (p, o = {}) => { const r = await fetch(base + p, { redirect: 'manual', ...o }); return { r, text: await r.text() }; };
  let pass = 0; const ok = (c, m) => { assert.ok(c, m); pass++; console.log('  ✓', m); };

  ok(db.clients.length === 1 && db.clients[0].slug === 'acme', 'first run creates the client row');
  ok(db.site_content.length === 1 && db.site_content[0].content.business.name, 'content imported into site_content');
  ok(db.admin_users.length === 1 && db.admin_users[0].hash && !('password' in db.admin_users[0]), 'local users imported (hashed)');
  ok(JSON.parse((await req('/healthz')).text).db === 'supabase', 'server runs in Supabase mode');

  let home = (await req('/')).text;
  ok(home.includes(`${SB}/storage/v1/object/public/site-photos/clients/acme/hero.jpg?v=`), 'client photo from Storage used for hero');
  ok(home.includes(`${SB}/storage/v1/object/public/site-photos/shared/ac-repair.jpg?v=`), 'shared photo from Storage used for a service');
  ok(home.includes('Photo: drain-cleaning') && home.includes('Search: “bathroom sink drain close up”'), 'demo mode shows placeholders with search ideas');

  const lead = { name: 'Jo Test', phone: '(512) 555-0142', zip: '78701', service: 'Drain Cleaning', ts: String(Date.now() - 9000) };
  const pl = await req('/api/leads', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(lead) });
  ok(JSON.parse(pl.text).ok && db.leads.length === 1 && db.leads[0].client_id === db.clients[0].id && db.leads[0].source, 'lead stored in Supabase');

  const { r: lr } = await req('/admin/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'agency', password: 'agency-pass-123' }) });
  const cookie = lr.headers.get('set-cookie').split(';')[0];
  const sess = JSON.parse((await req('/admin/api/session', { headers: { cookie } })).text);
  const H = { cookie, 'X-CSRF-Token': sess.csrf, 'Content-Type': 'application/json' };
  ok(lr.status === 200, 'login against Supabase users');
  const leads = JSON.parse((await req('/admin/api/leads', { headers: H })).text);
  ok(leads[0].name === 'Jo Test' && leads[0].createdAt, 'admin lists leads');
  const up = JSON.parse((await req('/admin/api/leads/' + leads[0].id, { method: 'PATCH', headers: H, body: JSON.stringify({ status: 'won', notes: 'Booked' }) })).text);
  ok(up.status === 'won' && db.leads[0].notes === 'Booked', 'lead status/notes update (uuid ids)');
  ok((await req('/admin/api/leads.csv', { headers: H })).text.includes('Jo Test'), 'CSV export');

  let content = JSON.parse((await req('/admin/api/content', { headers: H })).text);
  content.business.name = 'Acme Plumbing Co';
  const sv = await req('/admin/api/content', { method: 'PUT', headers: H, body: JSON.stringify({ content, baseUpdatedAt: content.meta.updatedAt }) });
  ok(sv.r.status === 200 && db.site_content[0].content.business.name === 'Acme Plumbing Co' && db.content_versions.length === 1, 'save writes content + keeps a version');
  ok(db.clients[0].name === 'Acme Plumbing Co', 'client name kept in sync');
  const hist = JSON.parse((await req('/admin/api/history', { headers: H })).text);
  const rs = await req('/admin/api/history/restore', { method: 'POST', headers: H, body: JSON.stringify({ file: hist[0].id }) });
  ok(rs.r.status === 200 && JSON.parse(rs.text).business.name !== 'Acme Plumbing Co', 'restore an earlier version');

  const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
  const upl = JSON.parse((await req('/admin/api/upload', { method: 'POST', headers: H, body: JSON.stringify({ data: png.toString('base64') }) })).text);
  ok(upl.url.startsWith(`${SB}/storage/v1/object/public/site-photos/clients/acme/uploads/`) && [...files.keys()].some((k) => k.includes('/uploads/')), 'admin upload goes to Supabase Storage');

  files.set('site-photos/shared/drain-cleaning.jpg', { buf: Buffer.from('jpg'), updated_at: now() });
  const rf = JSON.parse((await req('/admin/api/photos/refresh', { method: 'POST', headers: H })).text);
  home = (await req('/')).text;
  ok(rf.changed && home.includes('shared/drain-cleaning.jpg') && !home.includes('Photo: drain-cleaning'), 'new photo in bucket replaces its placeholder after refresh');
  const ph = JSON.parse((await req('/admin/api/photos', { headers: H })).text);
  ok(ph.slots.find((x) => x.slot === 'furnace').search && ph.library.length >= 3, 'photo slots + library for the admin');

  db.clients[0].status = 'suspended';
  ok((await req('/')).r.status === 503, 'suspend by setting clients.status in Supabase');
  db.clients[0].status = 'active';
  ok((await req('/')).r.status === 200, 'resume by setting it back');

  const cli = await run([path.join(__dirname, 'user.js'), 'add', 'maria', '--role', 'client', '--password', 'owner-pass-12345'], process.env);
  if (cli.status !== 0) console.error(cli.stdout, cli.stderr);
  ok(cli.status === 0 && db.admin_users.some((u) => u.username === 'maria'), 'npm run user works in Supabase mode');

  const bad = await run([path.join(__dirname, 'check.js')], { ...process.env, SUPABASE_SERVICE_ROLE_KEY: 'wrong' });
  ok(bad.status !== 0 && /401/.test(bad.stderr), 'wrong key fails with a clear error');

  console.log(`\n  ${pass} Supabase checks passed\n`);
  server.close(); fake.close(); fs.rmSync(dir, { recursive: true, force: true }); process.exit(0);
})().catch((e) => { console.error('\n  ✗', e.stack || e.message); process.exit(1); });
