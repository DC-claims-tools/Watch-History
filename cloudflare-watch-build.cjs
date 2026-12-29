// Build only Watch History for Cloudflare Pages. No dependencies or credentials.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = __dirname;
const output = path.join(root, 'watch-dist');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.webmanifest'), 'utf8'));
const files = new Set(['watch-app-v31.js', 'index.html', 'manifest.webmanifest', 'sw.js', 'icon-192.png', 'icon-512.png']);
for (const match of html.matchAll(/<(?:script|link|img)\b[^>]*\b(?:src|href)\s*=\s*["']([^"']+)["']/gi)) {
  const url = match[1];
  if (url.split(/[?#]/)[0] === './control/entry.js') continue;
  if (/^(?:https?:|data:|\/\/|#)/i.test(url)) continue;
  const file = url.split(/[?#]/)[0].replace(/^\.\//, '');
  if (!/^[A-Za-z0-9_-]+\.(?:js|css|png|jpg|jpeg|webp|svg|ico|webmanifest)$/i.test(file)) throw new Error('Unexpected local asset: ' + file);
  files.add(file);
}
for (const icon of manifest.icons || []) {
  const file = icon.src.replace(/^\.\//, '');
  if (!/^icon-[0-9]+\.png$/.test(file)) throw new Error('Unexpected manifest icon: ' + file);
  files.add(file);
}
for (const file of files) {
  if (!fs.statSync(path.join(root, file)).isFile()) throw new Error('Missing asset: ' + file);
}
fs.rmSync(output, {recursive: true, force: true});
fs.mkdirSync(output, {recursive: true});
for (const file of files) fs.copyFileSync(path.join(root, file), path.join(output, file));
fs.cpSync(path.join(root,'control'),path.join(output,'control'),{recursive:true});
fs.writeFileSync(path.join(output, '_headers'), '/\n  Cache-Control: no-cache\n/index.html\n  Cache-Control: no-cache\n/sw.js\n  Cache-Control: no-cache\n');
console.log('Watch History assets: ' + [...files].sort().join(', '));
