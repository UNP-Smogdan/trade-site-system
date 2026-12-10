#!/usr/bin/env node
'use strict';
/**
 * Static export (for Netlify, Cloudflare Pages, S3, etc.)
 *   node build.js clients/<slug> [--out dist/<slug>] [--endpoint https://admin.biz.com/api/leads]
 * The lead form posts to --endpoint (your running admin server, with ALLOWED_ORIGINS set),
 * or to /api/leads by default.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { openDb } = require('./src/db');
const { slotOf } = require('./src/photo-slots');
const { createRenderer } = require('./src/render');

const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : undefined; };
const dir = path.resolve(args[0] && !args[0].startsWith('--') ? args[0] : process.env.CLIENT_DIR || 'clients/demo');
const slug = path.basename(dir);
const out = path.resolve(flag('out') || path.join('dist', slug));
(async () => {
const db = await openDb({ clientDir: dir });
const content = db.content();
const css = fs.readFileSync(path.join(__dirname, 'public/assets/site.css'));
const js = fs.readFileSync(path.join(__dirname, 'public/assets/site.js'));
const assetVersion = crypto.createHash('sha1').update(css).update(js).digest('hex').slice(0, 10);
const r = createRenderer(content, { assetVersion, resolvePhoto: (u) => { const sl = slotOf(u); return sl ? db.photoUrl(sl) : u; }, formEndpoint: flag('endpoint') || content.form?.endpoint || '/api/leads' });

fs.rmSync(out, { recursive: true, force: true });
const write = (rel, data) => { const f = path.join(out, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, data); };
for (const p of r.pages) write(path.join(p.path, 'index.html'), p.render());
write('404.html', r.notFound());
write('sitemap.xml', r.sitemap());
write('robots.txt', r.robots());
fs.cpSync(path.join(__dirname, 'public/assets'), path.join(out, 'assets'), { recursive: true });
if (db.uploadsDir() && fs.existsSync(db.uploadsDir())) fs.cpSync(db.uploadsDir(), path.join(out, 'uploads'), { recursive: true });
// Netlify/Cloudflare headers file
write('_headers', '/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  X-Frame-Options: SAMEORIGIN\n/thank-you/*\n  X-Robots-Tag: noindex\n');
console.log(`Built ${r.pages.length} pages -> ${path.relative(process.cwd(), out)}`);
process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
