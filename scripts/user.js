#!/usr/bin/env node
'use strict';
/**
 * Manage admin users for one client (local files, or Supabase when SUPABASE_URL is set).
 *   npm run user -- add <username> [--role agency|client] [--password <pw>] --dir clients/<slug>
 *   npm run user -- passwd <username> --dir clients/<slug>
 *   npm run user -- remove <username> --dir clients/<slug>
 *   npm run user -- list --dir clients/<slug>
 * Supabase: set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and CLIENT_SLUG (then --dir is optional).
 * Roles: "agency" edits everything; "client" edits business content and leads but not theme/SEO/analytics.
 */
const path = require('path');
const { openDb } = require('../src/db');
const { hashPassword, randomPassword, strongEnough } = require('../src/auth');

const args = process.argv.slice(2);
const flag = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const [cmd, nameRaw] = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
const dir = path.resolve(flag('dir', process.env.CLIENT_DIR || 'clients/demo'));
const username = String(nameRaw || '').trim().toLowerCase();
function die(msg) { console.error(msg); process.exit(1); }

(async () => {
  if (!['list', 'add', 'passwd', 'remove'].includes(cmd)) return console.log(require('fs').readFileSync(__filename, 'utf8').split('\n').slice(2, 12).join('\n'));
  const db = await openDb({ clientDir: dir });
  const where = db.kind === 'supabase' ? `Supabase client "${process.env.CLIENT_SLUG}"` : path.relative(process.cwd(), dir);
  if (cmd === 'list') {
    const users = await db.listUsers();
    if (!users.length) console.log('No users.');
    for (const u of users) console.log(`${u.username.padEnd(24)} ${u.role}`);
    return;
  }
  if (cmd === 'remove') { if (!(await db.removeUser(username))) die('No such user.'); return console.log('Removed', username); }
  if (!/^[a-z0-9._@-]{3,60}$/.test(username)) die('Username: 3-60 chars, letters/numbers/._@-');
  const existing = await db.findUser(username);
  if (cmd === 'add' && existing) die('User already exists. Use "passwd" to reset the password.');
  if (cmd === 'passwd' && !existing) die('No such user.');
  const pw = flag('password') || randomPassword();
  if (!strongEnough(pw)) die('Password must be at least 10 characters.');
  if (existing) await db.updateUser(username, hashPassword(pw));
  else {
    const role = flag('role', 'client');
    if (!['agency', 'client'].includes(role)) die('Role must be agency or client.');
    await db.addUser({ username, role, ...hashPassword(pw), createdAt: new Date().toISOString() });
  }
  console.log(`\n  ${cmd === 'add' ? 'Created' : 'Updated'} ${username} in ${where}`);
  if (!flag('password')) console.log(`  Temporary password: ${pw}\n  Share it securely and ask them to change it under Account.\n`);
  process.exit(0);
})().catch((e) => die(e.message));
