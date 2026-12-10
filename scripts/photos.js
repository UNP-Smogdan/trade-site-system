#!/usr/bin/env node
'use strict';
/** Lists the stock photo slots used by the starter and whether each file exists. See docs/PHOTOS.md */
const fs = require('fs');
const path = require('path');
const c = JSON.parse(fs.readFileSync(path.join(__dirname, '../clients/_starter/content.json'), 'utf8'));
const slots = [['Hero', c.theme.heroImage], ['What to expect', c.home.whyImage], ...c.services.map((s) => [s.name, s.image])].filter(([, u]) => u);
let missing = 0;
console.log('');
for (const [label, u] of slots) {
  const ok = fs.existsSync(path.join(__dirname, '../public', u));
  if (!ok) missing++;
  console.log(`  ${ok ? '✓' : '·'} ${u.replace('/assets/photos/', '').padEnd(22)} ${label}`);
}
console.log(`\n  ${slots.length - missing}/${slots.length} photos added.${missing ? ' Missing slots show the icon design. See docs/PHOTOS.md' : ''}\n`);
