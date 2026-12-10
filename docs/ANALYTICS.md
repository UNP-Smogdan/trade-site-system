# Analytics plan

## Goals
1. **Leads**: form submissions and phone calls, by channel, campaign, page and service
2. **Lead quality**: what happened next (contacted → scheduled → won), tracked in the admin's lead status
3. **Site health**: form errors and failed submissions

## Event taxonomy (already implemented in `public/assets/site.js`)
Every event is pushed to `dataLayer` and, when GA4 is configured directly, sent with `gtag`. Each event includes `page_path`.

| Event | Fired when | Key params | Mark as conversion? |
|---|---|---|---|
| `generate_lead` | Lead form submitted successfully | `form_location` (hero/service/contact), `service`, `urgency` | **Yes (primary)** |
| `phone_click` | Any tap-to-call link | `location` (header, hero, mobile_bar, footer, …), `link_url` | **Yes (primary)** |
| `form_start` | First input in a form | `form_location` | No (funnel) |
| `form_error` | Client-side validation failed | `form_location`, `fields` | No (diagnostic) |
| `form_submit_failed` | Network or server error on submit | `form_location` | No (alert if > 0) |
| `cta_click` | "Request Service" and similar buttons | `location` | No |
| `email_click` | mailto links | `location` | Optional |
| `outbound_click` | Google, Facebook and other profile links | `location` | No |
| `lead_thank_you_view` | `/thank-you/` viewed (after consent) | – | Backup for the lead conversion |

Meta Pixel: `generate_lead` → `Lead`, `phone_click` → `Contact`, plus `PageView`.

## Attribution
On a visitor's first landing, `site.js` stores the UTM parameters, `gclid`, `gbraid`, `wbraid`, `fbclid` and `msclkid`, along with the landing page and external referrer, in sessionStorage. Every lead is saved with them (see Lead → Campaign / Ad click in the admin, and the CSV export), so leads can be matched to campaigns even without GA.

**UTM convention** (keep it consistent across clients):
- Google Business Profile website link: `?utm_source=google&utm_medium=organic&utm_campaign=gbp`
- Google Ads: auto-tagging (gclid) on
- Local Services Ads, Facebook, mailers: `utm_source=<platform>&utm_medium=<cpc|social|print>&utm_campaign=<name>`

## Setup per client
**Option A, GA4 only (simplest):** enter the `G-` ID in SEO, analytics & launch. In GA4 → Admin → Events, mark `generate_lead` and `phone_click` as key events.

**Option B, GTM (recommended for ads):** enter the `GTM-` ID and leave GA4 blank, to avoid double counting. In GTM:
1. GA4 Configuration tag → All Pages
2. Custom Event triggers: `generate_lead`, `phone_click`, `form_start`
3. GA4 Event tags using Data Layer Variables `form_location`, `service`, `location`
4. Google Ads Conversion tags on `generate_lead` and `phone_click`, and Enhanced Conversions if desired
5. Update the CSP in `server.js` (`PUBLIC_CSP`) if you add tags from other domains

**Consent:** with "Ask for cookie consent" on, no tracking scripts load until the visitor clicks Accept. The choice is stored in localStorage. If you need Google Consent Mode v2 with cookieless pings, adapt `loadTracking()` to load GTM immediately with default-denied consent.

**Call tracking:** if the client uses a call-tracking provider, enter the tracking number as the main phone, or add the provider's number-swap script through GTM. The `phone_click` event fires either way.

## Monthly report (template)
| Metric | Source |
|---|---|
| Leads (forms + calls) by channel | GA4: key events by session source/medium |
| Leads by service and by page | GA4 `service`, `form_location`; admin CSV |
| Form conversion rate (`generate_lead` / `form_start`) | GA4 funnel |
| Lead → won rate | Admin lead statuses (CSV) |
| Search impressions, clicks and queries | Search Console |
| GBP calls, direction requests, website clicks | Google Business Profile insights |
| Errors (`form_submit_failed`) | GA4; should be 0 |
