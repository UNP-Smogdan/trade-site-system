'use strict';
/** Local-file database (default). Everything lives in clients/<slug>/. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Store, readJSON } = require('../store');

const PHOTO_DIR = path.join(__dirname, '..', '..', 'public', 'assets', 'photos');
const EXTS = ['jpg', 'jpeg', 'webp', 'png'];

class FileDb {
  constructor(clientDir) { this.kind = 'file'; this.dir = path.resolve(clientDir); this.store = new Store(this.dir); }
  async init() { return this; }
  content() { return this.store.content(); }
  async saveContent(content, user) { return this.store.saveContent(content, user); }
  async history() { return this.store.history().map((h) => ({ id: h.file, updatedAt: h.updatedAt, updatedBy: h.updatedBy })); }
  async readHistory(id) { return this.store.readHistory(String(id)); }

  async listLeads() { return this.store.leads(); }
  async addLead(rec) { const l = this.store.leads(); l.unshift(rec); this.store.saveLeads(l); return rec; }
  async updateLead(id, patch) {
    const l = this.store.leads(); const i = l.findIndex((x) => x.id === id);
    if (i < 0) return null; Object.assign(l[i], patch); this.store.saveLeads(l); return l[i];
  }
  async deleteLead(id) { const l = this.store.leads(); const n = l.filter((x) => x.id !== id); if (n.length === l.length) return false; this.store.saveLeads(n); return true; }

  async listUsers() { return this.store.users(); }
  async findUser(username) { return this.store.users().find((u) => u.username === username) || null; }
  async addUser(u) { const all = this.store.users(); all.push(u); this.store.saveUsers(all); }
  async updateUser(username, patch) { const all = this.store.users(); const u = all.find((x) => x.username === username); if (!u) return false; Object.assign(u, patch); this.store.saveUsers(all); return true; }
  async removeUser(username) { const all = this.store.users(); const n = all.filter((x) => x.username !== username); this.store.saveUsers(n); return n.length !== all.length; }

  async saveUpload(buf, ext) {
    const name = `${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
    fs.writeFileSync(path.join(this.store.uploads, name), buf);
    return `/uploads/${name}`;
  }
  uploadsDir() { return this.store.uploads; }

  /** slot -> URL of an existing local photo, or "" */
  photoUrl(slot) {
    for (const e of EXTS) if (fs.existsSync(path.join(PHOTO_DIR, `${slot}.${e}`))) return `/assets/photos/${slot}.${e}`;
    return '';
  }
  async refreshPhotos() { return false; }
  photoLibrary() {
    const files = fs.existsSync(PHOTO_DIR) ? fs.readdirSync(PHOTO_DIR).filter((f) => /^[a-z0-9-]+\.(jpe?g|png|webp)$/i.test(f)).sort() : [];
    return files.map((f) => ({ slot: f.replace(/\.\w+$/, ''), url: `/assets/photos/${f}` }));
  }

  async status() { return readJSON(path.join(this.dir, 'status.json'), {}) || {}; }
}

module.exports = { FileDb };
