#!/usr/bin/env node
'use strict';
/** Create clients/demo from the starter (first run only) and start the server. */
const fs = require('fs');
const path = require('path');
const { hashPassword, randomPassword } = require('../src/auth');
const root = path.join(__dirname, '..');
const dir = path.join(root, 'clients', 'demo');
if (!fs.existsSync(path.join(dir, 'content.json'))) {
  fs.mkdirSync(path.join(dir, 'uploads'), { recursive: true });
  fs.copyFileSync(path.join(root, 'clients/_starter/content.json'), path.join(dir, 'content.json'));
  const pw = process.env.DEMO_PASSWORD || randomPassword();
  fs.writeFileSync(path.join(dir, 'users.json'), JSON.stringify([
    { username: 'agency', role: 'agency', ...hashPassword(pw), createdAt: new Date().toISOString() },
  ], null, 2));
  console.log(`\n  Demo client created. Admin login: agency / ${pw}`);
}
process.env.CLIENT_DIR = dir;
require('../server').start(+process.env.PORT || 3000, process.env.HOST || '0.0.0.0').then(() => {
  console.log(`  Site:  http://localhost:${process.env.PORT || 3000}/\n  Admin: http://localhost:${process.env.PORT || 3000}/admin\n`);
});
