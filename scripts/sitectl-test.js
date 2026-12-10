#!/usr/bin/env node
'use strict';
/** Tests sitectl in dry-run mode (no systemd/Caddy needed). Run: npm test */
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const { spawnSync } = require('child_process');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sitectl-'));
const env = { ...process.env, TS_NO_SYSTEMD: '1', TS_ETC: path.join(tmp, 'etc'), TS_DATA: path.join(tmp, 'data'), TS_CADDYFILE: path.join(tmp, 'Caddyfile'), TS_BACKUPS: path.join(tmp, 'backups') };
const run = (...a) => spawnSync(process.execPath, [path.join(__dirname, 'sitectl.js'), ...a], { env, encoding: 'utf8' });
let pass = 0; const ok = (c, m, r) => { if (!c && r) console.error(r.stdout, r.stderr); assert.ok(c, m); pass++; console.log('  ✓', m); };

let r = run('init', '--acme-email', 'ops@agency.test', '--preview-domain', 'sites.agency.test');
ok(r.status === 0, 'init', r);
r = run('add', 'acme-plumbing', '--domain', 'acmeplumbing.test', '--domain', 'www.acmeplumbing.test', '--name', 'Acme Plumbing', '--city', 'Austin', '--region', 'TX');
ok(r.status === 0 && /Agency login: +agency \/ \S+/.test(r.stdout), 'add site 1 (prints agency login)', r);
r = run('add', 'cool-air', '--domain', 'coolair.test', '--industry', 'hvac');
ok(r.status === 0, 'add site 2', r);
ok(run('add', 'dupe', '--domain', 'coolair.test').status !== 0, 'duplicate domain rejected');
ok(run('add', 'Bad Slug', '--domain', 'x.test').status !== 0, 'invalid slug rejected');
ok(run('add', 'bad-domain', '--domain', 'https://x.test/path').status !== 0, 'invalid domain rejected');

const sites = JSON.parse(fs.readFileSync(path.join(env.TS_ETC, 'sites.json')));
ok(sites.length === 2 && sites[0].port === 4001 && sites[1].port === 4002, 'ports assigned');
const c1 = JSON.parse(fs.readFileSync(path.join(env.TS_DATA, 'acme-plumbing/content.json')));
ok(c1.business.name === 'Acme Plumbing' && c1.site.baseUrl === 'https://acmeplumbing.test' && c1.site.demoMode === true, 'client content created from flags');
const envFile = fs.readFileSync(path.join(env.TS_ETC, 'acme-plumbing.env'), 'utf8');
ok(envFile.includes('PORT=4001') && envFile.includes('HOST=127.0.0.1'), 'env file binds to localhost');

const caddy = fs.readFileSync(env.TS_CADDYFILE, 'utf8');
ok(caddy.includes('acmeplumbing.test {') && caddy.includes('reverse_proxy 127.0.0.1:4001'), 'Caddyfile routes main domain');
ok(caddy.includes('www.acmeplumbing.test {\n\tredir https://acmeplumbing.test{uri} permanent'), 'www redirects to main domain');
ok(caddy.includes('acme-plumbing.sites.agency.test {'), 'preview subdomain');

r = run('suspend', 'acme-plumbing', '--reason', 'invoice 1042 unpaid');
const st = JSON.parse(fs.readFileSync(path.join(env.TS_DATA, 'acme-plumbing/status.json')));
ok(r.status === 0 && st.suspended === true && st.reason === 'invoice 1042 unpaid', 'suspend writes status.json', r);
ok(run('list').stdout.includes('SUSPENDED'), 'list shows suspended');
r = run('resume', 'acme-plumbing');
ok(JSON.parse(fs.readFileSync(path.join(env.TS_DATA, 'acme-plumbing/status.json'))).suspended === false, 'resume clears it');
ok(fs.readFileSync(path.join(env.TS_ETC, 'events.log'), 'utf8').split('\n').filter(Boolean).length === 4, 'events logged (add, add, suspend, resume)');

r = run('user', 'acme-plumbing', 'add', 'maria', '--role', 'client', '--password', 'owner-pass-12345');
ok(r.status === 0 && JSON.parse(fs.readFileSync(path.join(env.TS_DATA, 'acme-plumbing/users.json'))).some((u) => u.username === 'maria'), 'add owner user', r);
r = run('domains', 'cool-air', 'coolairtx.test', 'www.coolairtx.test');
ok(r.status === 0 && fs.readFileSync(env.TS_CADDYFILE, 'utf8').includes('coolairtx.test {'), 'change domains', r);
ok(run('remove', 'cool-air').status !== 0, 'remove requires --yes');
r = run('remove', 'cool-air', '--yes');
ok(r.status === 0 && !fs.readFileSync(env.TS_CADDYFILE, 'utf8').includes('coolair') && fs.existsSync(path.join(env.TS_DATA, 'cool-air/content.json')), 'remove keeps data by default', r);
r = run('backup');
ok(r.status === 0 && fs.readdirSync(env.TS_BACKUPS).some((f) => f.endsWith('.tar.gz')), 'backup archive', r);

console.log(`\n  ${pass} sitectl checks passed\n`);
fs.rmSync(tmp, { recursive: true, force: true });
