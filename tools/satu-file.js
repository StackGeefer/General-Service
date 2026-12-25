/*
 * Gabungkan website menjadi satu file HTML yang bisa dibuka langsung di Chrome tanpa hosting.
 *   node tools/satu-file.js <keluaran.html> [data-awal.json]
 * Data awal yang ditanam TIDAK terenkripsi, jadi jangan simpan hasilnya di repo.
 */
'use strict';
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const [out, seed] = process.argv.slice(2);
if (!out) { console.error('Pakai: node tools/satu-file.js <keluaran.html> [data-awal.json]'); process.exit(1); }
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const uri = (f, m) => 'data:' + m + ';base64,' + fs.readFileSync(path.join(root, f)).toString('base64');
const aman = s => s.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
const VENDOR = ['exceljs.min.js', 'jspdf.umd.min.js', 'pdf.min.js', 'pdf.worker.min.js'].map(f => 'vendor/' + f);
// Aturan CSP, ikon, dan manifest hanya berlaku untuk versi yang tayang. Font ditanam di CSS
let html = read('index.html').replace(/\s*<!-- Hanya kode[^>]*-->\s*<meta http-equiv="Content-Security-Policy"[^>]*>/, '').replace(/\s*<link rel="(apple-touch-icon|manifest|preload)"[^>]*>/g, '');
html = html.replace(/<link rel="stylesheet" href="(css\/[^"?]+)[^"]*">/g, (m, f) => '<style>\n' + read(f).replace(/url\(\.\.\/(assets\/font\/[^)]+)\)/g, (x, u) => 'url(' + uri(u, 'font/woff2') + ')') + '</style>');
// Pustaka disimpan sebagai base64 dan baru dibuka saat dipakai
let head = VENDOR.map(f => '<script type="text/plain" id="' + f + '">' + Buffer.from(read(f)).toString('base64') + '</script>').join('\n');
head += '\n<script>window.GS_BUNDLE={};' + JSON.stringify(VENDOR) + '.forEach(function(f){GS_BUNDLE[f]=function(){return new TextDecoder().decode(Uint8Array.from(atob(document.getElementById(f).textContent),function(c){return c.charCodeAt(0)}))}});' +
  'window.GS_LOGO=' + JSON.stringify(uri('assets/logo-phr.png', 'image/png')) + ';window.GS_HERO=' + JSON.stringify(['pertamina-1-kilang.jpg', 'pertamina-2-gudang.jpg'].map(f => uri('assets/hero/' + f, 'image/jpeg'))) + ';' +
  (seed ? 'window.GS_SEED=' + JSON.stringify(JSON.parse(fs.readFileSync(seed, 'utf8'))).replace(/</g, '\\u003c') + ';' : '') + '</script>\n';
html = html.replace(/<script src="(js\/[^"?]+)[^"]*"><\/script>/g, (m, f) => (f === 'js/core.js' ? head : '') + '<script>\n' + aman(read(f)) + '</script>');
fs.writeFileSync(out, html);
console.log(out, Math.round(html.length / 1048576 * 10) / 10 + ' MB');
