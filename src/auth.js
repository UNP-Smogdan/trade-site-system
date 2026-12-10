'use strict';
const crypto = require('crypto');

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(String(password), salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
  return { salt, hash };
}
function verifyPassword(password, user) {
  if (!user || !user.salt || !user.hash) return false;
  const { hash } = hashPassword(password, user.salt);
  const a = Buffer.from(hash, 'hex'), b = Buffer.from(user.hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function strongEnough(pw) {
  return typeof pw === 'string' && pw.length >= 10;
}
const randomPassword = () => crypto.randomBytes(12).toString('base64url');

/** In-memory sessions (restart = sign in again). */
class Sessions {
  constructor(ttlMs = 1000 * 60 * 60 * 12) { this.ttl = ttlMs; this.map = new Map(); }
  create(user) {
    const id = crypto.randomBytes(32).toString('hex');
    const s = { id, username: user.username, role: user.role, csrf: crypto.randomBytes(24).toString('hex'), exp: Date.now() + this.ttl };
    this.map.set(id, s);
    return s;
  }
  get(id) {
    const s = id && this.map.get(id);
    if (!s) return null;
    if (s.exp < Date.now()) { this.map.delete(id); return null; }
    s.exp = Date.now() + this.ttl;
    return s;
  }
  destroy(id) { this.map.delete(id); }
  destroyUser(username) { for (const [k, s] of this.map) if (s.username === username) this.map.delete(k); }
}

/** Simple fixed-window rate limiter keyed by IP. */
class RateLimiter {
  constructor(max, windowMs) { this.max = max; this.win = windowMs; this.hits = new Map(); }
  hit(key) {
    const now = Date.now();
    const h = this.hits.get(key);
    if (!h || h.reset < now) { this.hits.set(key, { n: 1, reset: now + this.win }); return true; }
    h.n++;
    if (this.hits.size > 5000) for (const [k, v] of this.hits) if (v.reset < now) this.hits.delete(k);
    return h.n <= this.max;
  }
}

module.exports = { hashPassword, verifyPassword, strongEnough, randomPassword, Sessions, RateLimiter };
