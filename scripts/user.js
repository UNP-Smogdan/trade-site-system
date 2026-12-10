#!/usr/bin/env node
'use strict';
/**
 * Manage admin users for one client.
 *   npm run user -- add <username> [--role agency|client] [--password <pw>] --dir clients/<slug>
 *   npm run user -- passwd <username> --dir clients/<slug>
 *   npm run user -- remove <username> --dir clients/<slug>
 *   npm run user -- list --dir clients/<slug>
 * Roles: "agency" edits everything; "client" edits business content and leads but not theme/SEO/analytics.
 */
const path = require('path');
const { Store } = require('../src/store');
const { hashPassword, randomPassword, strongEnough } = require('../src/auth');

const args = process.argv.slice(2);
const flag = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const [cmd, nameRaw] = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
const dir = path.resolve(flag('dir', process.env.CLIENT_DIR || 'clients/demo'));
const store = new Store(dir);
const users = store.users();
const username = String(nameRaw || '').trim().toLowerCase();

function die(msg) { console.error(msg); process.exit(1); }

if (cmd === 'list') {
  if (!users.length) console.log('No users.');
  for (const u of users) console.log(`${u.username.padEnd(24)} ${u.role}`);
} else if (cmd === 'add' || cmd === 'passwd') {
  if (!/^[a-z0-9._@-]{3,60}$/.test(username)) die('Username: 3-60 chars, letters/numbers/._@-');
  const existing = users.find((u) => u.username === username);
  if (cmd === 'add' && existing) die('User already exists. Use "passwd" to reset the password.');
  if (cmd === 'passwd' && !existing) die('No such user.');
  const pw = flag('password') || randomPassword();
  if (!strongEnough(pw)) die('Password must be at least 10 characters.');
  if (existing) Object.assign(existing, hashPassword(pw));
  else {
    const role = flag('role', 'client');
    if (!['agency', 'client'].includes(role)) die('Role must be agency or client.');
    users.push({ username, role, ...hashPassword(pw), createdAt: new Date().toISOString() });
  }
  store.saveUsers(users);
  console.log(`\n  ${cmd === 'add' ? 'Created' : 'Updated'} ${username} in ${path.relative(process.cwd(), dir)}`);
  if (!flag('password')) console.log(`  Temporary password: ${pw}\n  Share it securely and ask them to change it under Account.\n`);
} else if (cmd === 'remove') {
  const next = users.filter((u) => u.username !== username);
  if (next.length === users.length) die('No such user.');
  store.saveUsers(next); console.log('Removed', username);
} else {
  console.log(require('fs').readFileSync(__filename, 'utf8').split('\n').slice(2, 11).join('\n'));
}
