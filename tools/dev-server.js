#!/usr/bin/env node
/* ============================================================
   tools/dev-server.js  –  A3M Print  –  سيرفر محلي للتجربة
   ------------------------------------------------------------
   الصفحات تستعمل ES modules و fetch() فما تشتغل من file://
   هذا السيرفر بدون أي مكتبة خارجية (Node فقط):
     node tools/dev-server.js          ← http://localhost:8000
     node tools/dev-server.js 3000     ← منفذ آخر
   ما يعرض الملفات السرية ولا المجلدات المخفية (نفس قواعد الاستضافة).
   ============================================================ */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.argv[2] || process.env.PORT || 8000);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.obj': 'text/plain; charset=utf-8',
  '.stl': 'model/stl',
  '.glb': 'model/gltf-binary',
  '.mp4': 'video/mp4',
  '.txt': 'text/plain; charset=utf-8'
};

// نفس ما يتجاهله firebase.json في الاستضافة: لا نعرضه هنا أيضاً
const BLOCKED = [
  /(^|\/)\./,                 // .git, .claude, .env ...
  /(^|\/)node_modules(\/|$)/,
  /^functions(\/|$)/,
  /^tools(\/|$)/,
  /^docs(\/|$)/,
  /service-account[^/]*\.json$/i,
  /\.rules$/,
  /^firebase\.json$/,
  /\.md$/i,
  /\.glb$/i
];

// نفس ترويسات الأمان اللي في firebase.json (CSP وغيرها) عشان نجرّبها محلياً قبل النشر
// بس بدون upgrade-insecure-requests و HSTS لأن السيرفر المحلي http
function globToRegex(glob) {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*' && glob[i + 1] === '*') { re += '.*'; i++; if (glob[i + 1] === '/') i++; }
    else if (c === '*') re += '[^/]*';
    else if (c === '@' && glob[i + 1] === '(') { const end = glob.indexOf(')', i); re += '(' + glob.slice(i + 2, end) + ')'; i = end; }
    else re += c.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp('^' + (re.startsWith('/') || re.startsWith('.*') ? '' : '/') + re + '$');
}
let HEADER_RULES = [];
try {
  const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'firebase.json'), 'utf8'));
  HEADER_RULES = (cfg.hosting && cfg.hosting.headers || []).map(r => ({ re: globToRegex(r.source), headers: r.headers }));
} catch (e) {
  console.warn('firebase.json: ما قدرت أقرا الترويسات (' + e.message + ')');
}
function hostingHeaders(urlPath) {
  const out = {};
  for (const r of HEADER_RULES) {
    if (!r.re.test(urlPath)) continue;
    for (const h of r.headers) out[h.key] = h.value;
  }
  delete out['Strict-Transport-Security'];
  if (out['Content-Security-Policy']) {
    out['Content-Security-Policy'] = out['Content-Security-Policy']
      .replace(/;\s*upgrade-insecure-requests/, '')
      // وضع "direct" للبوت (مفتاح Anthropic من المتصفح) مسموح محلياً فقط، فنفتحه هنا بس
      .replace(/connect-src /, 'connect-src https://api.anthropic.com ');
  }
  return out;
}

function send(res, code, body, type) {
  res.writeHead(code, { 'Content-Type': type || 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}

http.createServer((req, res) => {
  let rel;
  try {
    rel = decodeURIComponent(new URL(req.url, 'http://localhost').pathname).replace(/^\/+/, '');
  } catch {
    return send(res, 400, 'Bad request');
  }
  if (rel === '' || rel.endsWith('/')) rel += 'index.html';
  if (rel === 'admin') rel = 'pages/admin.html';

  const file = path.resolve(ROOT, rel);
  const inside = path.relative(ROOT, file).split(path.sep).join('/');
  if (inside.startsWith('..') || path.isAbsolute(inside) || BLOCKED.some(re => re.test(inside))) {
    return send(res, 404, 'Not found');
  }

  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, 'Not found: ' + inside);
    res.writeHead(200, Object.assign(hostingHeaders('/' + inside), {
      'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Content-Length': st.size,
      'Cache-Control': 'no-store'
    }));
    fs.createReadStream(file).pipe(res);
  });
}).listen(PORT, () => {
  console.log('A3M dev server: http://localhost:' + PORT);
});
