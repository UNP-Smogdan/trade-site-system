'use strict';
/**
 * Photo slots used by the starter template. Each slot is a filename (without extension).
 * Add a photo by uploading <slot>.jpg (or .webp/.png) to:
 *   - Supabase Storage bucket "site-photos": shared/<slot>.jpg (all clients) or clients/<client-slug>/<slot>.jpg (one client)
 *   - or locally: public/assets/photos/<slot>.jpg
 * `search` is what to type into Unsplash/Pexels to find a fitting free photo.
 */
const PHOTO_SLOTS = [
  { slot: 'hero', label: 'Homepage hero background', search: 'plumber fixing pipe under kitchen sink', alt: 'HVAC technician servicing outdoor air conditioner', size: 'Landscape, 1920px wide or more. A dark overlay is applied, so busy photos are fine.' },
  { slot: 'tools', label: '"What to expect" section', search: 'plumbing tools pipe wrench on workbench', alt: 'technician tool bag with wrenches', size: 'Portrait or square, about 1200px.' },
  { slot: 'leak-repair', label: 'Leak Detection & Repair', search: 'copper pipe leak repair close up', alt: 'water leaking from pipe joint', size: 'Landscape, about 1200px.' },
  { slot: 'drain-cleaning', label: 'Drain Cleaning', search: 'bathroom sink drain close up', alt: 'shower drain water', size: 'Landscape, about 1200px.' },
  { slot: 'water-heater', label: 'Water Heater Repair & Installation', search: 'residential tank water heater in basement', alt: 'tankless water heater on wall', size: 'Landscape, about 1200px.' },
  { slot: 'faucet-fixtures', label: 'Faucet, Toilet & Fixture Service', search: 'modern kitchen faucet running water', alt: 'bathroom sink faucet', size: 'Landscape, about 1200px.' },
  { slot: 'sewer-line', label: 'Sewer Line Services', search: 'pvc sewer pipe installation trench', alt: 'underground drain pipes', size: 'Landscape, about 1200px.' },
  { slot: 'ac-repair', label: 'Air Conditioning Repair', search: 'technician checking air conditioner with gauges', alt: 'hvac technician repairing ac unit', size: 'Landscape, about 1200px.' },
  { slot: 'ac-installation', label: 'AC Installation & Replacement', search: 'new outdoor air conditioner condenser unit house', alt: 'central air conditioner beside home', size: 'Landscape, about 1200px.' },
  { slot: 'furnace', label: 'Furnace & Heating Repair', search: 'residential gas furnace utility room', alt: 'furnace burner blue flame', size: 'Landscape, about 1200px.' },
  { slot: 'heat-pump', label: 'Heat Pump Services', search: 'air source heat pump outside house', alt: 'mini split heat pump outdoor unit', size: 'Landscape, about 1200px.' },
  { slot: 'hvac-maintenance', label: 'HVAC Maintenance', search: 'smart thermostat on wall', alt: 'replacing hvac air filter', size: 'Landscape, about 1200px.' },
  { slot: 'air-quality', label: 'Indoor Air Quality', search: 'ceiling air vent register', alt: 'air purifier in living room', size: 'Landscape, about 1200px.' },
  { slot: 'renovation-hero', label: 'Homepage hero (renovation sites)', search: 'home renovation construction worker interior', alt: 'contractor building house concrete blocks', size: 'Landscape, 1920px wide or more. A dark overlay is applied.' },
  { slot: 'home-renovation', label: 'Home Renovation & Remodeling', search: 'house interior renovation in progress', alt: 'renovated modern living room', size: 'Landscape, about 1200px.' },
  { slot: 'construction', label: 'Building Construction & Additions', search: 'concrete block house construction', alt: 'construction worker laying blocks', size: 'Landscape, about 1200px.' },
  { slot: 'repairs-alterations', label: 'Repairs & Alterations', search: 'contractor repairing wall plaster', alt: 'carpenter measuring wood on site', size: 'Landscape, about 1200px.' },
  { slot: 'kitchen-renovation', label: 'Kitchen Renovation', search: 'modern kitchen remodel cabinets countertop', alt: 'kitchen renovation in progress', size: 'Landscape, about 1200px.' },
  { slot: 'bathroom-renovation', label: 'Bathroom Renovation', search: 'modern bathroom remodel tiles shower', alt: 'bathroom tiling work', size: 'Landscape, about 1200px.' },
  { slot: 'plumbing-installation', label: 'Plumbing Installation', search: 'new pvc plumbing pipes installation wall', alt: 'plumber installing pipes new construction', size: 'Landscape, about 1200px.' },
  { slot: 'plumbing-repairs', label: 'Plumbing Repairs', search: 'plumber repairing pipe under sink', alt: 'leaking pipe repair wrench', size: 'Landscape, about 1200px.' },
  { slot: 'water-tank', label: 'Water Tank & Pump Installation', search: 'black plastic water storage tank on roof', alt: 'water pump pressure tank installation', size: 'Landscape, about 1200px.' },
  { slot: 'about', label: 'About section (client only)', search: "Use the business's own photo: team, truck or shop. No stock photos.", alt: '', size: 'Landscape, about 1600px.', ownOnly: true },
];

/** "/assets/photos/ac-repair.jpg" -> "ac-repair" (any extension). Anything else -> "". */
const slotOf = (u) => { const m = /^\/assets\/photos\/([a-z0-9-]+)\.(?:jpe?g|png|webp)$/i.exec(String(u || '')); return m ? m[1].toLowerCase() : ''; };
const slotInfo = (slot) => PHOTO_SLOTS.find((s) => s.slot === slot) || null;

module.exports = { PHOTO_SLOTS, slotOf, slotInfo };
