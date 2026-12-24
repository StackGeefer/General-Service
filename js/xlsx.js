/* Pembaca Excel (.xlsx) ringkas untuk upload laporan bulanan. Hanya membaca nilai sel, isi file tidak dikirim ke mana pun. */
(function (root) {
  'use strict';
  var G = root.GS;
  function rusak() { return new Error('File ini tidak bisa dibaca. Pakai file Excel .xlsx, lalu coba lagi.'); }
  function arr(p, t) { return Array.prototype.slice.call(p.getElementsByTagNameNS('*', t)); }
  function xml(s) { var d = new DOMParser().parseFromString(s, 'application/xml'); if (!s || d.getElementsByTagName('parsererror').length) throw rusak(); return d; }

  // Daftar isi zip ada di ujung file. Yang dibaca hanya bagian yang dibutuhkan, jadi file besar berisi foto tetap ringan.
  async function zip(f) {
    var a = new DataView(await f.slice(Math.max(0, f.size - 66000)).arrayBuffer()), i = a.byteLength - 22, z = {}, td = new TextDecoder(), p = 0;
    while (i >= 0 && a.getUint32(i, true) !== 0x06054b50) i--;
    if (i < 0) throw rusak();
    var mulai = a.getUint32(i + 16, true), d = new DataView(await f.slice(mulai, mulai + a.getUint32(i + 12, true)).arrayBuffer());
    while (p + 46 <= d.byteLength && d.getUint32(p, true) === 0x02014b50) {
      var n = d.getUint16(p + 28, true);
      z[td.decode(new Uint8Array(d.buffer, p + 46, n))] = { cara: d.getUint16(p + 10, true), len: d.getUint32(p + 20, true), pos: d.getUint32(p + 42, true) };
      p += 46 + n + d.getUint16(p + 30, true) + d.getUint16(p + 32, true);
    }
    return async function (nama) {
      var e = z[nama]; if (!e) return '';
      var h = new DataView(await f.slice(e.pos, e.pos + 30).arrayBuffer()), s = e.pos + 30 + h.getUint16(26, true) + h.getUint16(28, true), b = f.slice(s, s + e.len);
      return e.cara ? new Response(b.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : b.text();
    };
  }

  // Hasil: [{ nama, sembunyi, sel: async () => ({ A1: nilai }) }]
  G.xlsx = async function (file) {
    var baca = await zip(file), rel = {}, teks, buku = xml(await baca('xl/workbook.xml'));
    arr(xml(await baca('xl/_rels/workbook.xml.rels')), 'Relationship').forEach(function (r) { rel[r.getAttribute('Id')] = r.getAttribute('Target').replace(/^\/?(xl\/)?/, 'xl/'); });
    async function isi(p) {
      if (!teks) { var s = await baca('xl/sharedStrings.xml'); teks = s ? arr(xml(s), 'si').map(function (x) { return arr(x, 't').filter(function (t) { return t.parentNode.localName !== 'rPh'; }).map(function (t) { return t.textContent; }).join(''); }) : []; }
      var o = {};
      arr(xml(await baca(p)), 'c').forEach(function (c) {
        var t = c.getAttribute('t'), v = c.getElementsByTagNameNS('*', t === 'inlineStr' ? 't' : 'v')[0]; if (!v || t === 'e') return;
        v = v.textContent; o[c.getAttribute('r')] = t === 's' ? teks[+v] : t === 'str' || t === 'inlineStr' ? v : t === 'b' ? v === '1' : +v;
      });
      return o;
    }
    return arr(buku, 'sheet').map(function (s) {
      var id = s.getAttribute('r:id') || s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
      return { nama: s.getAttribute('name').trim(), sembunyi: /hidden/i.test(s.getAttribute('state') || ''), sel: function () { return isi(rel[id]); } };
    });
  };
  // Nomor hari Excel menjadi YYYY-MM-DD
  G.xlsx.tgl = function (n) { return new Date(Math.round((n - 25569) * 864e5)).toISOString().slice(0, 10); };
  // "NOVEMBER 2026", "01 s/d 30 November 2026", "NOV-26" menjadi 2026-11. Tidak terbaca = ''
  G.xlsx.bln = function (s) {
    var m = String(s == null ? '' : s).toLowerCase().match(/(jan|feb|mar|apr|mei|may|jun|jul|agu|ags|aug|sep|okt|oct|nov|des|dec)[a-z]*[\s.\-']*(\d{4}|\d{2})(?!.*\d)/); if (!m) return '';
    var i = ['jan', 'feb', 'mar', 'apr', 'mei', 'jun', 'jul', 'agu', 'sep', 'okt', 'nov', 'des'].indexOf({ may: 'mei', ags: 'agu', aug: 'agu', oct: 'okt', dec: 'des' }[m[1]] || m[1]);
    return (m[2].length === 2 ? '20' + m[2] : m[2]) + '-' + ('0' + (i + 1)).slice(-2);
  };
  // Id tetap dari teksnya, supaya upload bulan berikutnya mengenali lokasi yang sama
  G.xlsx.id = function (p, s) { var h = 2166136261; s = G.norm(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return p + (h >>> 0).toString(36); };
  // Baris-baris satu sheet: fn(nomorBaris, ambil('C'))
  G.xlsx.baris = function (o, fn) {
    var mx = 0; Object.keys(o).forEach(function (k) { mx = Math.max(mx, +k.replace(/^[A-Z]+/, '')); });
    for (var r = 1; r <= mx; r++) if (fn(r, function (k) { var v = o[k + r]; return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : v == null ? '' : v; }) === false) break;
  };
})(typeof self !== 'undefined' ? self : this);
