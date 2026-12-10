'use strict';
/**
 * Supabase database (Postgres + Storage) via its REST APIs. No SDK needed.
 * Uses the service-role key, so it must only ever run on the server. Never send the key to a browser.
 * Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, CLIENT_SLUG, SUPABASE_BUCKET (default "site-photos")
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { normalize, DEFAULTS } = require('../content');
const { readJSON } = require('../store');

const PHOTO_REFRESH_MS = 5 * 60 * 1000;
const STATUS_REFRESH_MS = process.env.DB_STATUS_TTL_MS !== undefined ? +process.env.DB_STATUS_TTL_MS : 15 * 1000;

class SupabaseDb {
  constructor({ url, key, slug, bucket = 'site-photos', clientDir }) {
    if (!url || !key || !slug) throw new Error('Supabase mode needs SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and CLIENT_SLUG.');
    this.kind = 'supabase';
    this.url = url.replace(/\/+$/, ''); this.key = key; this.slug = slug; this.bucket = bucket;
    this.dir = clientDir ? path.resolve(clientDir) : null; // optional: local status.json + first-run import
    this.client = null; this._content = null; this.photos = new Map(); this.photosAt = 0; this._status = { at: 0, v: {} };
  }

  async req(method, p, body, extra = {}) {
    const headers = { apikey: this.key, Authorization: `Bearer ${this.key}`, ...extra };
    let payload = body;
    if (body !== undefined && !(body instanceof Buffer)) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
    const r = await fetch(this.url + p, { method, headers, body: payload, signal: AbortSignal.timeout(15000) });
    const text = await r.text();
    if (!r.ok) throw new Error(`Supabase ${method} ${p.split('?')[0]} failed (${r.status}): ${text.slice(0, 300)}`);
    return text ? JSON.parse(text) : null;
  }
  rest(method, p, body, prefer) { return this.req(method, '/rest/v1/' + p, body, prefer ? { Prefer: prefer } : {}); }
  cid() { return `client_id=eq.${this.client.id}`; }

  async init() {
    const rows = await this.rest('GET', `clients?slug=eq.${encodeURIComponent(this.slug)}&select=*`);
    this.client = rows[0];
    if (!this.client) {
      // First run: create the client row, importing local files if this folder already has them.
      const local = this.dir ? readJSON(path.join(this.dir, 'content.json'), null) : null;
      const content = normalize(local || DEFAULTS);
      [this.client] = await this.rest('POST', 'clients', { slug: this.slug, name: content.business.name }, 'return=representation');
      await this.rest('POST', 'site_content', { client_id: this.client.id, content, updated_by: 'import' }, 'return=minimal');
      const users = this.dir ? readJSON(path.join(this.dir, 'users.json'), []) : [];
      for (const u of users) await this.addUser(u);
      console.log(`  Supabase: created client "${this.slug}"${local ? ' from local content.json' : ''}${users.length ? ` with ${users.length} user(s)` : ''}.`);
    }
    const c = await this.rest('GET', `site_content?${this.cid()}&select=content`);
    this._content = normalize((c[0] && c[0].content) || DEFAULTS);
    await this.refreshPhotos(true);
    this.timer = setInterval(() => this.refreshPhotos().catch((e) => console.error('[photos]', e.message)), PHOTO_REFRESH_MS);
    this.timer.unref();
    return this;
  }

  content() { return this._content; }
  async saveContent(content, user) {
    const prev = await this.rest('GET', `site_content?${this.cid()}&select=content,updated_at,updated_by`);
    if (prev[0]) await this.rest('POST', 'content_versions', { client_id: this.client.id, content: prev[0].content, saved_by: prev[0].updated_by || '' }, 'return=minimal');
    content.meta = { ...(content.meta || {}), schemaVersion: 1, updatedAt: new Date().toISOString(), updatedBy: user || '' };
    await this.rest('POST', 'site_content?on_conflict=client_id', { client_id: this.client.id, content, updated_at: content.meta.updatedAt, updated_by: user || '' }, 'resolution=merge-duplicates,return=minimal');
    if (content.business && content.business.name) { try { await this.rest('PATCH', `clients?id=eq.${this.client.id}`, { name: content.business.name }, 'return=minimal'); } catch (e) { console.error('[clients.name]', e.message); } }
    this._content = normalize(content);
    return this._content;
  }
  async history() {
    const rows = await this.rest('GET', `content_versions?${this.cid()}&select=id,content,saved_at,saved_by&order=saved_at.desc&limit=40`);
    return rows.map((r) => ({ id: String(r.id), updatedAt: (r.content && r.content.meta && r.content.meta.updatedAt) || r.saved_at, updatedBy: (r.content && r.content.meta && r.content.meta.updatedBy) || r.saved_by }));
  }
  async readHistory(id) {
    if (!/^\d+$/.test(String(id))) return null;
    const rows = await this.rest('GET', `content_versions?id=eq.${id}&${this.cid()}&select=content`);
    return rows[0] ? rows[0].content : null;
  }

  // ---- leads (snake_case in Postgres, camelCase in the app)
  static toLead(r) {
    return { id: r.id, createdAt: r.created_at, status: r.status, name: r.name, phone: r.phone, email: r.email, zip: r.zip, service: r.service, urgency: r.urgency, message: r.message, notes: r.notes || '', source: r.source || {}, updatedAt: r.updated_at || undefined, updatedBy: r.updated_by || undefined };
  }
  async listLeads() { return (await this.rest('GET', `leads?${this.cid()}&select=*&order=created_at.desc&limit=5000`)).map(SupabaseDb.toLead); }
  async addLead(l) {
    const [r] = await this.rest('POST', 'leads', { client_id: this.client.id, status: l.status, name: l.name, phone: l.phone, email: l.email, zip: l.zip, service: l.service, urgency: l.urgency, message: l.message, notes: l.notes || '', source: l.source || {} }, 'return=representation');
    return SupabaseDb.toLead(r);
  }
  async updateLead(id, patch) {
    if (!/^[0-9a-f-]{8,40}$/i.test(id)) return null;
    const row = {};
    if (patch.status !== undefined) row.status = patch.status;
    if (patch.notes !== undefined) row.notes = patch.notes;
    row.updated_at = patch.updatedAt || new Date().toISOString(); row.updated_by = patch.updatedBy || '';
    const r = await this.rest('PATCH', `leads?id=eq.${id}&${this.cid()}`, row, 'return=representation');
    return r[0] ? SupabaseDb.toLead(r[0]) : null;
  }
  async deleteLead(id) {
    if (!/^[0-9a-f-]{8,40}$/i.test(id)) return false;
    const r = await this.rest('DELETE', `leads?id=eq.${id}&${this.cid()}`, undefined, 'return=representation');
    return r.length > 0;
  }

  // ---- admin users
  static toUser(r) { return { username: r.username, role: r.role, salt: r.salt, hash: r.hash, createdAt: r.created_at }; }
  async listUsers() { return (await this.rest('GET', `admin_users?${this.cid()}&select=*&order=created_at.asc`)).map(SupabaseDb.toUser); }
  async findUser(username) { const r = await this.rest('GET', `admin_users?${this.cid()}&username=eq.${encodeURIComponent(username)}&select=*`); return r[0] ? SupabaseDb.toUser(r[0]) : null; }
  async addUser(u) { await this.rest('POST', 'admin_users', { client_id: this.client.id, username: u.username, role: u.role, salt: u.salt, hash: u.hash }, 'return=minimal'); }
  async updateUser(username, patch) {
    const row = {}; for (const k of ['role', 'salt', 'hash']) if (patch[k] !== undefined) row[k] = patch[k];
    const r = await this.rest('PATCH', `admin_users?${this.cid()}&username=eq.${encodeURIComponent(username)}`, row, 'return=representation');
    return r.length > 0;
  }
  async removeUser(username) { const r = await this.rest('DELETE', `admin_users?${this.cid()}&username=eq.${encodeURIComponent(username)}`, undefined, 'return=representation'); return r.length > 0; }

  // ---- storage
  publicUrl(p) { return `${this.url}/storage/v1/object/public/${this.bucket}/${p.split('/').map(encodeURIComponent).join('/')}`; }
  async saveUpload(buf, ext) {
    const type = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' }[ext];
    const p = `clients/${this.slug}/uploads/${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
    await this.req('POST', `/storage/v1/object/${this.bucket}/${p}`, buf, { 'Content-Type': type, 'x-upsert': 'true', 'Cache-Control': '604800' });
    return this.publicUrl(p);
  }
  uploadsDir() { return this.dir ? path.join(this.dir, 'uploads') : null; }

  async listFolder(prefix) {
    const items = await this.req('POST', `/storage/v1/object/list/${this.bucket}`, { prefix, limit: 1000, offset: 0, sortBy: { column: 'name', order: 'asc' } });
    return (items || []).filter((i) => i && i.id && /^[a-z0-9-]+\.(jpe?g|png|webp)$/i.test(i.name));
  }
  /** Re-reads the bucket: shared/<slot>.* then clients/<slug>/<slot>.* (client photos win). Returns true if anything changed. */
  async refreshPhotos(force) {
    if (!force && Date.now() - this.photosAt < 5000) return false;
    const next = new Map();
    for (const prefix of ['shared', `clients/${this.slug}`]) {
      for (const it of await this.listFolder(prefix)) {
        const v = crypto.createHash('sha1').update(String(it.updated_at || it.id)).digest('hex').slice(0, 8);
        next.set(it.name.replace(/\.\w+$/, '').toLowerCase(), `${this.publicUrl(`${prefix}/${it.name}`)}?v=${v}`);
      }
    }
    const changed = JSON.stringify([...next]) !== JSON.stringify([...this.photos]);
    this.photos = next; this.photosAt = Date.now();
    return changed;
  }
  photoUrl(slot) { return this.photos.get(slot) || ''; }
  photoLibrary() { return [...this.photos].map(([slot, url]) => ({ slot, url })).sort((a, b) => a.slot.localeCompare(b.slot)); }

  /** Suspended if clients.status = 'suspended' in Supabase OR the local status.json says so (sitectl). */
  async status() {
    if (Date.now() - this._status.at < STATUS_REFRESH_MS) return this._status.v;
    let v = this.dir ? readJSON(path.join(this.dir, 'status.json'), {}) || {} : {};
    try {
      const [row] = await this.rest('GET', `clients?id=eq.${this.client.id}&select=status,public_message,suspended_reason`);
      if (row && row.status === 'suspended') v = { ...v, suspended: true, publicMessage: v.publicMessage || row.public_message || '', reason: row.suspended_reason || v.reason };
    } catch (e) { console.error('[status]', e.message); }
    this._status = { at: Date.now(), v };
    return v;
  }
}

module.exports = { SupabaseDb };
