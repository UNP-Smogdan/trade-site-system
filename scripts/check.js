#!/usr/bin/env node
'use strict';
/** Launch checklist:  npm run check -- clients/<slug>   (exit code 1 if not ready) */
const path = require('path');
const { Store } = require('../src/store');
const { runChecks } = require('../src/check');
const dir = path.resolve(process.argv[2] || process.env.CLIENT_DIR || 'clients/demo');
const r = runChecks(new Store(dir).content());
const line = (sym, items) => items.forEach((i) => console.log(`  ${sym} ${i.message}${i.where ? `  [${i.where}]` : ''}`));
console.log(`\nLaunch checklist for ${path.relative(process.cwd(), dir)}\n`);
line('✗', r.errors); line('!', r.warnings); line('✓', r.passed);
console.log(`\n${r.ready ? 'READY to launch.' : `NOT READY: ${r.errors.length} blocking item(s).`}\n`);
process.exit(r.ready ? 0 : 1);
