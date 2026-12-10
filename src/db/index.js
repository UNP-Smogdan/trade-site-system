'use strict';
/** Picks the database: Supabase when SUPABASE_URL is set, otherwise local files in the client folder. */
const { FileDb } = require('./file');
const { SupabaseDb } = require('./supabase');

async function openDb({ clientDir, env = process.env } = {}) {
  const db = env.SUPABASE_URL
    ? new SupabaseDb({ url: env.SUPABASE_URL, key: env.SUPABASE_SERVICE_ROLE_KEY, slug: env.CLIENT_SLUG, bucket: env.SUPABASE_BUCKET || 'site-photos', clientDir })
    : new FileDb(clientDir);
  await db.init();
  return db;
}

module.exports = { openDb };
