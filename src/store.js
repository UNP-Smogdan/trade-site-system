'use strict';
/** File-based storage for one client folder. Atomic writes + content version history. */
const fs = require('fs');
const path = require('path');
const { normalize } = require('./content');

const HISTORY_LIMIT = 40;

function readJSON(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}
function writeJSON(file, data) {
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file);
}

class Store {
  constructor(dir) {
    this.dir = path.resolve(dir);
    if (!fs.existsSync(path.join(this.dir, 'content.json'))) {
      throw new Error(`No content.json in ${this.dir}. Create a client with: npm run new-client -- <slug>`);
    }
    this.uploads = path.join(this.dir, 'uploads');
    this.historyDir = path.join(this.dir, 'history');
    fs.mkdirSync(this.uploads, { recursive: true });
    fs.mkdirSync(this.historyDir, { recursive: true });
    this._content = null;
  }
  file(name) { return path.join(this.dir, name); }

  content() {
    if (!this._content) this._content = normalize(readJSON(this.file('content.json'), {}));
    return this._content;
  }
  saveContent(content, user) {
    const prev = readJSON(this.file('content.json'), null);
    if (prev) {
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      writeJSON(path.join(this.historyDir, `content-${stamp}.json`), prev);
      this.pruneHistory();
    }
    content.meta = { ...(content.meta || {}), schemaVersion: 1, updatedAt: new Date().toISOString(), updatedBy: user || '' };
    writeJSON(this.file('content.json'), content);
    this._content = normalize(content);
    return this._content;
  }
  history() {
    return fs.readdirSync(this.historyDir)
      .filter((f) => /^content-[\w-]+\.json$/.test(f))
      .sort().reverse()
      .map((f) => {
        const c = readJSON(path.join(this.historyDir, f), {});
        return { file: f, updatedAt: (c.meta && c.meta.updatedAt) || '', updatedBy: (c.meta && c.meta.updatedBy) || '' };
      });
  }
  readHistory(file) {
    if (!/^content-[\w-]+\.json$/.test(file)) return null;
    return readJSON(path.join(this.historyDir, file), null);
  }
  pruneHistory() {
    const files = fs.readdirSync(this.historyDir).filter((f) => f.startsWith('content-')).sort();
    while (files.length > HISTORY_LIMIT) fs.unlinkSync(path.join(this.historyDir, files.shift()));
  }

  leads() { return readJSON(this.file('leads.json'), []); }
  saveLeads(leads) { writeJSON(this.file('leads.json'), leads); }

  users() { return readJSON(this.file('users.json'), []); }
  saveUsers(users) { writeJSON(this.file('users.json'), users); }
}

module.exports = { Store, readJSON, writeJSON };
