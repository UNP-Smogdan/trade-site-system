# SEO basics

## Built in
| Item | Where |
|---|---|
| Unique `<title>` and meta description per page; templates use `{business}`, `{city}` | `seo` settings, plus per-service overrides |
| Canonical URLs from `site.baseUrl`, trailing-slash redirects | `server.js` |
| `LocalBusiness` JSON-LD (`Plumber` / `HVACBusiness`) with NAP, hours, area served and profile links | `src/seo.js` |
| `Service` + `BreadcrumbList` on each service page; `FAQPage` where FAQs exist | `src/seo.js` |
| `sitemap.xml` (published pages only), `robots.txt` (blocks /admin, /api, /thank-you) | `src/seo.js` |
| Open Graph and Twitter card tags | layout in `src/render.js` |
| Google and Bing verification meta tags | SEO settings |
| Semantic HTML, one H1 per page, breadcrumbs, descriptive links, fast system fonts, no render-blocking third-party code | templates |
| Demo mode = `noindex` + `Disallow: /` | automatic |
| Service-area businesses can hide the street address (matches Google Business Profile rules) | Business info → "Show street address" |

## Intentionally *not* included
- **Review and star-rating schema.** Google does not show self-serving review stars for LocalBusiness and Organization pages, and marking up reviews you host yourself can create policy risk. Real reviews are shown visually and link to their source.
- **Auto-generated city pages** ("Plumber in Town X" ×50). Thin, near-duplicate location pages are a spam risk. Create a city page only when there is genuinely unique content for it, such as real projects or specific local information.

## Per-client SEO checklist
1. Set `Live website address` and turn off demo mode.
2. Make sure the business name, phone and address **match the Google Business Profile exactly** (NAP consistency).
3. Write accurate homepage and service copy that includes the city and the services actually offered.
4. Add the Google Business Profile link under Business info → Profile links.
5. Verify the site in Google Search Console (meta code or DNS) and submit `/sitemap.xml`. Do the same in Bing Webmaster Tools.
6. Test a service page in Google's Rich Results Test.
7. Upload a compressed hero photo (WebP, under ~300 KB) and a 1200×630 share image.
8. Build citations (BBB, Yelp, Angi, Nextdoor and trade associations) using the same NAP.
9. Ask real customers for reviews on Google. Never offer incentives for reviews or write them for customers.
