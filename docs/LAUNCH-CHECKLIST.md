# Launch checklist

Run `npm run check -- clients/<slug>` (or use Admin → Launch checklist). Items marked ✗ block launch.

**Content accuracy (business signs off)**
- [ ] Business name, phone, email, city/state are real and match the Google Business Profile
- [ ] Placeholder service areas replaced with real towns
- [ ] Hours correct; emergency/24-7 toggles only on if true
- [ ] License numbers entered exactly as issued; insured/bonded only if true
- [ ] Every service, product, FAQ and homepage block reviewed and *Sample* unticked (or hidden)
- [ ] About text written by or approved by the business
- [ ] Reviews: only genuine ones, confirmed, with their source
- [ ] Photos are the business's own (or licensed)
- [ ] Privacy policy reviewed; "Privacy policy reviewed" ticked

**Technical**
- [ ] Live website address set; domain + HTTPS working
- [ ] Demo mode **off** (removes banner and noindex)
- [ ] Logo, favicon, share image uploaded
- [ ] Lead webhook/notifications tested end to end with a real submission
- [ ] GA4/GTM installed; `generate_lead` and `phone_click` marked as key events; test in DebugView
- [ ] Search Console verified; sitemap submitted
- [ ] Test on a real phone: tap-to-call, form, mobile menu, sticky bar
- [ ] Client "owner" login created and the agency password stored safely
- [ ] Nightly backup of `clients/<slug>/` configured
