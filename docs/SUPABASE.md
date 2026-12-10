# Supabase database + photo storage (optional)

By default each site stores its content, users and leads in JSON files in its client folder.
Set three environment variables and the same site uses **Supabase** (Postgres + Storage) instead:
clients, users, leads, content history **and photos** all live in one database you can see and edit
in the Supabase dashboard.

## 1. Create the project (once, for all clients)
1. Sign up at supabase.com and create a project (free tier is fine to start).
2. **SQL Editor → New query** → paste all of `supabase/schema.sql` → **Run**.
   This creates the tables (`clients`, `site_content`, `content_versions`, `admin_users`, `leads`,
   `photo_slots`) and a public storage bucket called **`site-photos`**.
3. **Project Settings → API**: copy the **Project URL** and the **service_role** key.
   The service_role key is a master key: keep it on the server only. Never put it in the website,
   GitHub, or a chat.

## 2. Point a site at Supabase
Set these for the site (on the AWS server they go in `/etc/trade-sites/<slug>.env`):
```
SUPABASE_URL=https://YOUR-PROJECT.supabase.co
SUPABASE_SERVICE_ROLE_KEY=...service role key...
CLIENT_SLUG=prestige-renovation-group
# SUPABASE_BUCKET=site-photos   (optional, this is the default)
```
On first start the site creates its row in `clients` and imports the local `content.json` and
`users.json`, so nothing is lost. Check it worked: `GET /healthz` returns `"db":"supabase"`.

## 3. Add photos (the placeholders on the site)
Every photo position on the site is a named **slot**. While a slot is empty, demo mode shows a grey
placeholder that names the slot and gives you a search idea. The live site falls back to the icon design.

**Storage → site-photos** → create folder `shared` (used by every client) and/or
`clients/<client-slug>` (that client only, wins over shared). Upload the file named **exactly like the
slot**, e.g. `shared/water-heater.jpg` (`.jpg`, `.png` or `.webp`, max 5 MB, ideally 1600px wide).
Then in the admin panel go to **Photos → Refresh photos** (sites also check every 5 minutes).

The admin **Photos** page lists every slot, whether it's filled, and the search idea. Full table with
search ideas: [PHOTOS.md](PHOTOS.md).

Licensing: only use photos marked free for commercial use (Unsplash, Pexels). Stock photos are for
pipes, tools and equipment. Photos of people or "our team / our work" must be real photos of the business.

## 4. Suspend a client from the database
Set `clients.status` to `suspended` (optionally fill `public_message`) in the Table Editor.
The site shows the "temporarily unavailable" page within ~15 seconds. Set it back to `active` to resume.
`sitectl suspend` still works too.

## Security notes
- Row Level Security is enabled on every table with **no** public policies, so only the server's
  service_role key can read or write. The public `anon` key can't read leads or passwords.
- Passwords are stored as scrypt hashes in `admin_users`.
- The `site-photos` bucket is public-read (it holds website images only). Don't put private files in it.
