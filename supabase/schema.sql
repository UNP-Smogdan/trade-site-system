-- Trade Site System: Supabase schema
-- Run once in Supabase: Dashboard -> SQL Editor -> New query -> paste all of this -> Run.
-- Safe to re-run (uses IF NOT EXISTS / ON CONFLICT).
--
-- Security model: Row Level Security is ON for every table with NO public policies,
-- so the anon/public key can read nothing. Only the server (service-role key) can access data.

create extension if not exists pgcrypto;

-- One row per client business / website
create table if not exists public.clients (
  id               uuid primary key default gen_random_uuid(),
  slug             text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{0,48}[a-z0-9]?$'),
  name             text not null default '',
  status           text not null default 'active' check (status in ('active', 'suspended')),
  suspended_reason text not null default '',   -- internal note, never shown publicly
  public_message   text not null default '',   -- optional text on the "temporarily unavailable" page
  plan             text not null default '',   -- e.g. starter / growth (for your billing)
  billing_email    text not null default '',
  notes            text not null default '',
  created_at       timestamptz not null default now()
);

-- Website content (business info, services, theme, SEO...) as one JSON document per client
create table if not exists public.site_content (
  client_id  uuid primary key references public.clients(id) on delete cascade,
  content    jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by text not null default ''
);

-- Previous versions of the content (every save keeps a copy)
create table if not exists public.content_versions (
  id         bigserial primary key,
  client_id  uuid not null references public.clients(id) on delete cascade,
  content    jsonb not null,
  saved_at   timestamptz not null default now(),
  saved_by   text not null default ''
);
create index if not exists content_versions_client_idx on public.content_versions (client_id, saved_at desc);

-- Admin logins (agency + business owners). Passwords are scrypt hashes, never plain text.
create table if not exists public.admin_users (
  id         uuid primary key default gen_random_uuid(),
  client_id  uuid not null references public.clients(id) on delete cascade,
  username   text not null,
  role       text not null check (role in ('agency', 'client')),
  salt       text not null,
  hash       text not null,
  created_at timestamptz not null default now(),
  unique (client_id, username)
);

-- Leads from the website form
create table if not exists public.leads (
  id         uuid primary key default gen_random_uuid(),
  client_id  uuid not null references public.clients(id) on delete cascade,
  created_at timestamptz not null default now(),
  status     text not null default 'new' check (status in ('new', 'contacted', 'scheduled', 'won', 'lost', 'spam')),
  name       text not null,
  phone      text not null,
  email      text not null default '',
  zip        text not null default '',
  service    text not null default '',
  urgency    text not null default '',
  message    text not null default '',
  notes      text not null default '',
  source     jsonb not null default '{}'::jsonb,   -- page, landing page, referrer, UTM, ad click IDs
  updated_at timestamptz,
  updated_by text
);
create index if not exists leads_client_created_idx on public.leads (client_id, created_at desc);

-- Photo slots: where each photo appears on the site and what to search for.
-- Upload the file to Storage bucket "site-photos" as  shared/<slot>.jpg  (all clients)
-- or  clients/<client-slug>/<slot>.jpg  (one client only). It appears within ~5 minutes,
-- or immediately after clicking "Refresh photos" in the admin.
create table if not exists public.photo_slots (
  slot        text primary key,
  label       text not null,
  search_idea text not null,
  alt_idea    text not null default '',
  size_hint   text not null default '',
  own_only    boolean not null default false   -- true = must be the business's real photo, never stock
);
insert into public.photo_slots (slot, label, search_idea, alt_idea, size_hint, own_only) values
  ('hero', 'Homepage hero background', 'plumber fixing pipe under kitchen sink', 'HVAC technician servicing outdoor air conditioner', 'Landscape, 1920px wide or more. A dark overlay is applied, so busy photos are fine.', false),
  ('tools', '"What to expect" section', 'plumbing tools pipe wrench on workbench', 'technician tool bag with wrenches', 'Portrait or square, about 1200px.', false),
  ('leak-repair', 'Leak Detection & Repair', 'copper pipe leak repair close up', 'water leaking from pipe joint', 'Landscape, about 1200px.', false),
  ('drain-cleaning', 'Drain Cleaning', 'bathroom sink drain close up', 'shower drain water', 'Landscape, about 1200px.', false),
  ('water-heater', 'Water Heater Repair & Installation', 'residential tank water heater in basement', 'tankless water heater on wall', 'Landscape, about 1200px.', false),
  ('faucet-fixtures', 'Faucet, Toilet & Fixture Service', 'modern kitchen faucet running water', 'bathroom sink faucet', 'Landscape, about 1200px.', false),
  ('sewer-line', 'Sewer Line Services', 'pvc sewer pipe installation trench', 'underground drain pipes', 'Landscape, about 1200px.', false),
  ('ac-repair', 'Air Conditioning Repair', 'technician checking air conditioner with gauges', 'hvac technician repairing ac unit', 'Landscape, about 1200px.', false),
  ('ac-installation', 'AC Installation & Replacement', 'new outdoor air conditioner condenser unit house', 'central air conditioner beside home', 'Landscape, about 1200px.', false),
  ('furnace', 'Furnace & Heating Repair', 'residential gas furnace utility room', 'furnace burner blue flame', 'Landscape, about 1200px.', false),
  ('heat-pump', 'Heat Pump Services', 'air source heat pump outside house', 'mini split heat pump outdoor unit', 'Landscape, about 1200px.', false),
  ('hvac-maintenance', 'HVAC Maintenance', 'smart thermostat on wall', 'replacing hvac air filter', 'Landscape, about 1200px.', false),
  ('air-quality', 'Indoor Air Quality', 'ceiling air vent register', 'air purifier in living room', 'Landscape, about 1200px.', false),
  ('renovation-hero', 'Homepage hero (renovation sites)', 'home renovation construction worker interior', 'contractor building house concrete blocks', 'Landscape, 1920px wide or more. A dark overlay is applied.', false),
  ('home-renovation', 'Home Renovation & Remodeling', 'house interior renovation in progress', 'renovated modern living room', 'Landscape, about 1200px.', false),
  ('construction', 'Building Construction & Additions', 'concrete block house construction', 'construction worker laying blocks', 'Landscape, about 1200px.', false),
  ('repairs-alterations', 'Repairs & Alterations', 'contractor repairing wall plaster', 'carpenter measuring wood on site', 'Landscape, about 1200px.', false),
  ('kitchen-renovation', 'Kitchen Renovation', 'modern kitchen remodel cabinets countertop', 'kitchen renovation in progress', 'Landscape, about 1200px.', false),
  ('bathroom-renovation', 'Bathroom Renovation', 'modern bathroom remodel tiles shower', 'bathroom tiling work', 'Landscape, about 1200px.', false),
  ('plumbing-installation', 'Plumbing Installation', 'new pvc plumbing pipes installation wall', 'plumber installing pipes new construction', 'Landscape, about 1200px.', false),
  ('plumbing-repairs', 'Plumbing Repairs', 'plumber repairing pipe under sink', 'leaking pipe repair wrench', 'Landscape, about 1200px.', false),
  ('water-tank', 'Water Tank & Pump Installation', 'black plastic water storage tank on roof', 'water pump pressure tank installation', 'Landscape, about 1200px.', false),
  ('about', 'About section (client only)', 'Use the business''s own photo: team, truck or shop. No stock photos.', '', 'Landscape, about 1600px.', true)
on conflict (slot) do update set label = excluded.label, search_idea = excluded.search_idea,
  alt_idea = excluded.alt_idea, size_hint = excluded.size_hint, own_only = excluded.own_only;

-- Lock everything down: RLS on, no policies => only the service-role key (server) can access.
alter table public.clients          enable row level security;
alter table public.site_content     enable row level security;
alter table public.content_versions enable row level security;
alter table public.admin_users      enable row level security;
alter table public.leads            enable row level security;
alter table public.photo_slots      enable row level security;

-- Storage bucket for photos (public read so the website can show them; only the server can upload).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-photos', 'site-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

-- Handy view: lead counts per client (open in Table Editor)
create or replace view public.client_lead_summary with (security_invoker = true) as
select c.slug, c.name, c.status,
       count(l.id) filter (where l.status = 'new')                               as new_leads,
       count(l.id) filter (where l.created_at > now() - interval '30 days')     as leads_30d,
       count(l.id)                                                               as leads_total
from public.clients c left join public.leads l on l.client_id = c.id
group by c.id order by c.slug;
