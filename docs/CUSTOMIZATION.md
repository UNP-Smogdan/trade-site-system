# Customization

## 1. No code (admin dashboard)
Most per-client changes happen in **/admin**:
- **Business info**: name, phone, email, address (shown or hidden), service areas, hours, 24/7, emergency banner, licenses, insured/bonded, financing, profile links
- **Homepage**: hero text, "what to expect" points, how-it-works steps, about text and photo, closing call-to-action
- **Services**: add, remove, reorder, feature on homepage, per-service FAQs and SEO overrides. Each service gets its own page at `/services/<slug>/`.
- **Products & plans**: equipment, maintenance plans and offers. The page hides itself when the list is empty.
- **Brand & theme** (agency): three colors, font style, corner roundness, logo, hero photo, social share image

Text fields accept the tokens `{business}`, `{city}`, `{region}`, `{phone}` and `{year}`, so copy carries over between clients unchanged.

## 2. Design tokens (agency, one place)
`public/assets/site.css` starts with CSS variables. Per-client values for `--primary`, `--accent`, `--dark`, `--radius` and the fonts are injected from `content.json → theme`. Change global spacing, shadows or type scale in `:root`; avoid editing individual rules.

Font options (`system`, `humanist`, `geometric`, `classic`) are system font stacks, so no external font requests are made and pages load fast. To use a web font, self-host it in `public/assets/` and add a stack to `FONT_STACKS` in `src/render.js`.

## 3. Adding an editable field
1. Add the default to `clients/_starter/content.json`. Existing clients pick it up automatically through `normalize()`.
2. Add it to the matching array in `F` in `public/admin/admin.js`, e.g. `{ k: 'warrantyNote', label: 'Warranty note', type: 'textarea' }`.
   Field types: `text, textarea, email, tel, url, number, time, checkbox, select, color, image, tags, days, group, list, sample, verify, heading, note`.
3. Output it in `src/render.js`, **always through `esc()`** or `paragraphs()`.
4. If clients should not edit it, put it in a top-level section listed in `AGENCY_ONLY` (`src/content.js`).

## 4. Adding a page
Add a renderer to `src/render.js` and register it in the `pages` array, e.g.
`{ path: '/financing/', render: financingPage, sitemap: true, priority: '0.5' }`.
The server, static export and sitemap all read this one list.

## 5. Industry variants
- `site.industry` sets the structured-data type: `Plumber`, `HVACBusiness`, or both.
- Service `category` (`plumbing`, `hvac` or `other`) groups services on the services page and in the form dropdown.
- `new-client --industry plumbing|hvac` removes the other trade's starter services.

## 6. Making a "house template"
Customize `clients/_starter/` itself, with your agency's preferred copy, services and default colors. Keep `sample: true` on all starter items so the honesty safeguards stay active.
