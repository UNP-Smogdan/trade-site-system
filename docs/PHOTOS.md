# Photos

The site has photo slots for the hero, every service card and service page, and the "What to expect" section. **A slot with no photo falls back to the icon design**, so the site always looks finished.

Two kinds of photos:
1. **Shared stock photos** in `public/assets/photos/`. Every client can use them, and they're picked with **Stock photo** in the admin. The starter template points to the filenames below.
2. **A client's own photos**, uploaded with **Upload image** in the admin and stored in `clients/<slug>/uploads/`. Always better: real photos of the business's own work, trucks and team build the most trust.

> **Using Supabase?** Upload these same file names to the `site-photos` bucket instead (see [SUPABASE.md](SUPABASE.md)). The admin **Photos** page shows which slots are still empty.

## Honesty rules
- Use stock photos only for **generic subjects**: pipes, equipment, tools, fixtures. Don't use a stock photo of a person in a way that suggests they work for the client.
- The **About** photo must show the real business (the admin has no stock option there).
- Only use photos you have the right to use. Unsplash photos marked **"Free to use under the Unsplash License"** can be used commercially without attribution. Photos marked **Unsplash+** are paid; skip those.

## Stock photo slots (download once, reuse for every client)
For each row, open the link and choose a photo that shows **"Free to use under the Unsplash License"** (not Unsplash+). Click **Download → Medium size** and save it with the exact filename into `public/assets/photos/`.

| Filename | Used for | Suggested Unsplash photo |
|---|---|---|
| `hero.jpg` | Homepage hero background (dark overlay applied) | Plumber fixing a pipe under a sink: https://unsplash.com/s/photos/plumber |
| `tools.jpg` | "What to expect" section | Pipe wrench / plumbing tools: https://unsplash.com/s/photos/plumbing-tools |
| `leak-repair.jpg` | Leak Detection & Repair | Copper pipes: https://unsplash.com/photos/h5If_bg7898 |
| `drain-cleaning.jpg` | Drain Cleaning | https://unsplash.com/s/photos/drain-pipe |
| `water-heater.jpg` | Water Heater Repair & Installation | Water heater: https://unsplash.com/photos/EeGDWAm6z00 |
| `faucet-fixtures.jpg` | Faucet, Toilet & Fixture Service | Faucet running water: https://unsplash.com/photos/gVYc6LgLCm8 |
| `sewer-line.jpg` | Sewer Line Services | https://unsplash.com/s/photos/plumbing-pipes |
| `ac-repair.jpg` | Air Conditioning Repair | Technician servicing an outdoor AC unit: https://unsplash.com/photos/L5sEqpQukJI |
| `ac-installation.jpg` | AC Installation & Replacement | Outdoor AC unit: https://unsplash.com/photos/ocFQ9L4w0Tk |
| `furnace.jpg` | Furnace & Heating Repair | https://unsplash.com/s/photos/furnace |
| `heat-pump.jpg` | Heat Pump Services | https://unsplash.com/s/photos/air-source-heat-pump |
| `hvac-maintenance.jpg` | HVAC Maintenance | Thermostat: https://unsplash.com/photos/3_nf1qKJGf4 |
| `air-quality.jpg` | Indoor Air Quality | https://unsplash.com/s/photos/air-vent |

Then commit them: `git add public/assets/photos && git commit -m "Add stock photos"`. On GitHub's website you can instead open the `public/assets/photos` folder → **Add file → Upload files**.

To check which slots are filled:

```bash
npm run photos
```

## Tips
- Landscape photos work best. Cards crop to 16:10, the hero to the full width.
- Keep each file under ~400 KB. Unsplash's "Medium" size is usually fine; for smaller files, run them through https://squoosh.app (WebP, quality ~75).
- You can use `.webp` or `.png` instead of `.jpg`. Pick the file with **Stock photo** in the admin for each service, or update `clients/_starter/content.json`.
