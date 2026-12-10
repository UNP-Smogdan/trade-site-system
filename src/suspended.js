'use strict';
/** Neutral page shown while an account is suspended. Served with HTTP 503 so search engines treat it as temporary. */
const { esc, telHref } = require('./util');

function renderSuspended(content, status) {
  const b = (content && content.business) || {};
  const t = (content && content.theme) || {};
  const showPhone = status.showPhone !== false && b.phone;
  const msg = status.publicMessage || 'This website is temporarily unavailable. Please check back soon.';
  const color = /^#[0-9a-f]{6}$/i.test(t.primary) ? t.primary : '#0b5cad';
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(b.name || 'Website')} | Temporarily unavailable</title>
<style>
body{margin:0;min-height:100vh;display:grid;place-items:center;font:17px/1.6 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;background:#f5f7fa;color:#142033;padding:24px;box-sizing:border-box}
main{max-width:520px;text-align:center;background:#fff;border:1px solid #e3e8ef;border-radius:16px;padding:40px 32px;box-shadow:0 10px 30px -12px rgba(16,24,40,.2)}
h1{font-size:1.5rem;margin:0 0 10px;letter-spacing:-.01em}p{margin:0 0 18px;color:#44526a}
a.btn{display:inline-block;background:${color};color:#fff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:10px}
</style></head>
<body><main>
<h1>${esc(b.name || 'Temporarily unavailable')}</h1>
<p>${esc(msg)}</p>
${showPhone ? `<a class="btn" href="${esc(telHref(b.phone))}">Call ${esc(b.phone)}</a>` : ''}
</main></body></html>`;
}

module.exports = { renderSuspended };
