# Trade Site System

A reusable website and admin platform for **plumbing and HVAC businesses**. Each client gets:

- A fast, mobile-first marketing site: homepage, services index, one page per service, products and plans, about, contact, privacy, thank-you and 404 pages
- A **lead form** on every key page, with spam protection, UTM and ad-click attribution, and webhook alerts
- An **admin dashboard** where the business manages leads, hours, services, products, reviews and FAQs, and your agency manages branding, SEO and tracking
- Basic SEO built in: LocalBusiness/Service/FAQ/Breadcrumb structured data, a sitemap, robots.txt, canonical URLs and Open Graph tags
- An analytics event plan already wired up: GA4, GTM and Meta Pixel, with consent handling

It needs **no runtime dependencies**, only Node.js 18.17 or newer. All of a client's data is one folder: `clients/<slug>/`.

## Honesty safeguards (built in)

- **Business details are never invented.** The starter uses obvious placeholders (`Your Business Name`, a reserved 555-01xx phone number, `example.com`), and the launch checklist blocks launch until they are replaced.
- **Starter copy is marked `sample`.** Sample items show in demo mode with a "Sample" tag. When demo mode is off they are **automatically hidden** until someone reviews them and unticks *Sample*.
- **The system ships with zero reviews.** A review is shown only after an admin ticks "I confirm this is a genuine review…" and records where it was posted. No star-rating markup is generated (see `docs/SEO.md`).
- **Trust badges come only from data the business enters.** "Insured", "Emergency service", license numbers, "Serving since…" and similar badges appear only when those fields are filled in.
- **Demo mode** adds a visible banner and sets `noindex` plus `robots.txt: Disallow: /`, so search engines can never index sample content.

## Quick start

```bash
npm run demo          # creates clients/demo, prints an admin password, serves on :3000
```
- Site: http://localhost:3000/
- Admin: http://localhost:3000/admin

```bash
npm test              # end-to-end checks: pages, leads, auth, roles, escaping, suspend, sitectl
```

## Per-client workflow (duplicate in about 2 minutes)

```bash
npm run new-client -- northside-plumbing --name "Northside Plumbing" --phone "(312) 555-1234" \
  --email office@northside.com --city Chicago --region IL --industry plumbing --domain https://www.northsideplumbing.com
```
1. This copies the starter to `clients/northside-plumbing/` and prints a one-time **agency** login. `--industry plumbing` or `hvac` drops the other trade's services. Only the details you pass in flags are filled.
2. Create the business owner's login:
   `npm run user -- add maria --role client --dir clients/northside-plumbing`
3. Run it: `CLIENT_DIR=clients/northside-plumbing npm start`
4. In **/admin**, fill in business info, review every *Sample* item, upload the logo and photos, and set brand colors and tracking IDs.
5. Run `npm run check -- clients/northside-plumbing` until it says **READY**, then turn off demo mode.

To reuse a finished client's design and service list as the base for a new one:
`npm run new-client -- new-slug --from clients/northside-plumbing`. Identity, reviews, images and tracking are reset, and every item is marked sample again.

## Hosting many clients (AWS)

One Lightsail server runs every client, each with its own domain and automatic HTTPS. `sitectl` manages them all:

```bash
sudo sitectl add northside-plumbing --domain northsideplumbing.com --domain www.northsideplumbing.com --name "Northside Plumbing"
sudo sitectl suspend northside-plumbing --reason "Invoice unpaid"   # site shows "temporarily unavailable" (503)
sudo sitectl resume northside-plumbing                               # back online in seconds
```
Full guide: [docs/AWS-HOSTING.md](docs/AWS-HOSTING.md).

## Roles

| | Agency | Client (business owner) |
|---|---|---|
| Leads (view, status, notes, CSV) | ✓ | ✓ |
| Business info, hours, homepage, services, products, reviews, FAQs | ✓ | ✓ |
| Brand and theme, SEO, analytics, webhooks, demo mode | ✓ | – (locked on the server) |
| Restore earlier versions | ✓ | view only |

## Project layout

```
server.js               site + lead API + admin API (one process per client)
build.js                static export -> dist/<slug>/
src/render.js           all page templates (escaped; content never contains HTML)
src/seo.js              JSON-LD, sitemap, robots
src/content.js          content model defaults, normalization, role rules
src/check.js            launch checklist
src/store.js            JSON file storage, atomic writes, version history
src/auth.js             scrypt passwords, sessions, rate limiting
public/assets/          site.css (design tokens at top), site.js (forms, tracking, consent)
public/admin/           admin app (schema-driven forms in admin.js)
clients/_starter/       the template every client is copied from
clients/<slug>/         content.json, users.json, leads.json, uploads/, history/
scripts/sitectl.js      multi-client server management (add, suspend, resume, backup...)
ops/                    setup-server.sh, systemd unit, sitectl wrapper
docs/                   AWS-HOSTING, SUPABASE, PHOTOS, CUSTOMIZATION, SEO, ANALYTICS, DEPLOYMENT, LAUNCH-CHECKLIST
```

## Docs
- [Photos](docs/PHOTOS.md): stock photo slots and where to get free real photos
- [Supabase database + photo storage](docs/SUPABASE.md): store clients, users, leads and photos in Supabase; upload photos into named slots
- [Customization](docs/CUSTOMIZATION.md): brand, copy, adding fields, sections and pages
- [SEO](docs/SEO.md): what's built in and what to do per client
- [Analytics plan](docs/ANALYTICS.md): events, conversions, GTM setup and reporting
- [AWS hosting for many clients](docs/AWS-HOSTING.md): one Lightsail server, `sitectl`, suspend/resume, backups
- [Deployment](docs/DEPLOYMENT.md): other options (single site, Docker, static export)
- [Launch checklist](docs/LAUNCH-CHECKLIST.md)

Icons are adapted from Feather (MIT) and Lucide (ISC).
