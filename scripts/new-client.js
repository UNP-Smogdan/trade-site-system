#!/usr/bin/env node
'use strict';
/**
 * Duplicate the starter into a new client folder.
 *   npm run new-client -- <slug> [--name "Business Name"] [--phone "(312) 555-1234"] [--email x@y.com]
 *        [--city Springfield] [--region IL] [--industry plumbing|hvac|both] [--domain https://www.biz.com]
 *        [--primary "#0B5CAD"] [--accent "#F26B1D"] [--from clients/other-client]
 * Business details are only filled from flags you pass — nothing is invented.
 */
const fs = require('fs');
const path = require('path');
const { slugify } = require('../src/util');
const { hashPassword, randomPassword } = require('../src/auth');

const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : undefined; };
const slug = slugify(args[0] && !args[0].startsWith('--') ? args[0] : '');
if (!slug) { console.error('Usage: npm run new-client -- <slug> [--name "..."] ...'); process.exit(1); }

const root = path.join(__dirname, '..');
const src = path.resolve(root, flag('from') || 'clients/_starter');
const dest = flag('dest') ? path.resolve(flag('dest')) : path.join(root, 'clients', slug);
if (fs.existsSync(dest)) { console.error(`${dest} already exists.`); process.exit(1); }

fs.mkdirSync(path.join(dest, 'uploads'), { recursive: true });
const content = JSON.parse(fs.readFileSync(path.join(src, 'content.json'), 'utf8'));
if (flag('from')) {
  // Cloning another client's site as a design base: keep layout/theme/services, drop that client's identity.
  const starter = JSON.parse(fs.readFileSync(path.join(root, 'clients/_starter/content.json'), 'utf8'));
  content.business = starter.business; content.reviews = []; content.theme.logo = ''; content.theme.heroImage = ''; content.theme.ogImage = '';
  content.home.aboutText = starter.home.aboutText; content.home.aboutSample = true; content.home.aboutImage = '';
  content.analytics = starter.analytics; content.integrations = starter.integrations; content.seo.googleSiteVerification = ''; content.seo.bingSiteVerification = '';
  for (const k of ['services', 'products', 'faqs']) for (const i of content[k]) i.sample = true;
  for (const i of [...content.home.whyUs, ...content.home.processSteps]) i.sample = true;
}
const b = content.business;
if (flag('name')) b.name = flag('name');
if (flag('phone')) b.phone = flag('phone');
if (flag('email')) b.email = flag('email');
if (flag('city')) { b.address.city = flag('city'); b.serviceAreas = [flag('city')]; }
if (flag('region')) b.address.region = flag('region');
if (flag('industry')) content.site.industry = flag('industry');
if (flag('domain')) content.site.baseUrl = flag('domain');
if (flag('primary')) content.theme.primary = flag('primary');
if (flag('accent')) content.theme.accent = flag('accent');
if (flag('industry') === 'plumbing') content.services = content.services.filter((s) => s.category !== 'hvac');
if (flag('industry') === 'hvac') content.services = content.services.filter((s) => s.category !== 'plumbing');
content.site.demoMode = true;
content.site.privacyReviewed = false;
content.meta = { schemaVersion: 1, updatedAt: '', updatedBy: '' };
fs.writeFileSync(path.join(dest, 'content.json'), JSON.stringify(content, null, 2));

const pw = randomPassword();
fs.writeFileSync(path.join(dest, 'users.json'), JSON.stringify([{ username: 'agency', role: 'agency', ...hashPassword(pw), createdAt: new Date().toISOString() }], null, 2));

console.log(`
  Created ${path.relative(process.cwd(), dest) || dest}
  Agency login:  agency / ${pw}   (shown once — store it in your password manager)
`);
if (!flag('dest')) console.log(`  Next:
    CLIENT_DIR=clients/${slug} npm start            # site + admin at http://localhost:3000
    npm run user -- add <owner-name> --role client --dir clients/${slug}
    npm run check -- clients/${slug}                # launch checklist
`);
