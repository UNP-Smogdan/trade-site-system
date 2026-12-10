'use strict';
const crypto = require('crypto');

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** HTML-escape any value. Every piece of client-editable text goes through this. */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

const slugify = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);

/** "(555) 555-0100" -> "tel:+15555550100" (assumes NANP for 10-digit numbers). */
function telHref(phone) {
  const raw = String(phone || '').trim();
  const d = raw.replace(/[^\d+]/g, '');
  if (!d) return '';
  if (d.startsWith('+')) return 'tel:' + d;
  if (d.length === 10) return 'tel:+1' + d;
  if (d.length === 11 && d[0] === '1') return 'tel:+' + d;
  return 'tel:' + d;
}

/** Plain text with blank-line paragraphs -> escaped <p> blocks. No HTML is ever accepted from content. */
const paragraphs = (text) =>
  String(text || '')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`)
    .join('\n');

/** JSON safe to embed inside a <script> data block. */
const jsonScript = (obj) =>
  JSON.stringify(obj).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');

const isHex = (c) => /^#[0-9a-fA-F]{6}$/.test(String(c || ''));
const uid = () => crypto.randomBytes(6).toString('hex');

/** Replace {business} {city} {region} {phone} tokens so copy is reusable across clients. */
function fill(str, content) {
  const b = (content && content.business) || {};
  const a = b.address || {};
  const map = {
    business: b.name || '',
    city: a.city || (b.serviceAreas && b.serviceAreas[0]) || '',
    region: a.region || '',
    phone: b.phone || '',
    year: String(new Date().getFullYear()),
  };
  return String(str ?? '').replace(/\{(business|city|region|phone|year)\}/g, (_, k) => map[k]);
}

const DAY_ORDER = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const DAY_NAME = { Mo: 'Mon', Tu: 'Tue', We: 'Wed', Th: 'Thu', Fr: 'Fri', Sa: 'Sat', Su: 'Sun' };
const DAY_SCHEMA = { Mo: 'Monday', Tu: 'Tuesday', We: 'Wednesday', Th: 'Thursday', Fr: 'Friday', Sa: 'Saturday', Su: 'Sunday' };

/** ["Mo","Tu","We","Fr"] -> "Mon–Wed, Fri" */
function daysLabel(days) {
  const idx = (days || []).map((d) => DAY_ORDER.indexOf(d)).filter((i) => i >= 0).sort((x, y) => x - y);
  const out = [];
  for (let i = 0; i < idx.length; i++) {
    let j = i;
    while (j + 1 < idx.length && idx[j + 1] === idx[j] + 1) j++;
    const a = DAY_NAME[DAY_ORDER[idx[i]]], z = DAY_NAME[DAY_ORDER[idx[j]]];
    out.push(j - i >= 2 ? `${a}–${z}` : j > i ? `${a}, ${z}` : a);
    i = j;
  }
  return out.join(', ');
}

/** "17:30" -> "5:30 PM" */
function time12(t) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || ''));
  if (!m) return String(t || '');
  let h = +m[1];
  const ap = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return m[2] === '00' ? `${h} ${ap}` : `${h}:${m[2]} ${ap}`;
}

module.exports = { esc, slugify, telHref, paragraphs, jsonScript, isHex, uid, fill, daysLabel, time12, DAY_ORDER, DAY_SCHEMA };
