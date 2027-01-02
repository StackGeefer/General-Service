/*
 * Cetak: PDF reservasi, surat pekerjaan, laporan bertabel, dan export Excel.
 *  - Form Permohonan     : susunan mengikuti lampiran SE rapat tatap muka (Rev02-15012025), isi konsumsi = hasil konversi (Blanko).
 *  - Permohonan pekerjaan : Listrik dan AC, susunannya sama dengan Form Permohonan.
 *  - Permintaan Konsumsi : susunan mengikuti "Formulir Permintaan Konsumsi" Rantau Field, isi konsumsi = pesanan riil.
 *  - Surat Perintah, Permintaan Alat, SPK, dan Rincian Pekerjaan : susunan mengikuti lampiran tagihan Layanan Service, Cleaning Service, dan Babat.
 */
(function (root) {
  'use strict';
  var G = root.GS, logoP;
  async function JsPDF() { await G.script('vendor/jspdf.umd.min.js'); return root.jspdf.jsPDF; }
  function logo() {
    return logoP || (logoP = new Promise(function (resolve, reject) {
      var i = new Image(); i.onload = function () { var c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d').drawImage(i, 0, 0); var p = document.createElement('canvas'); p.width = Math.round(i.width * 0.325); p.height = Math.round(i.height * 0.79); p.getContext('2d').drawImage(i, 0, 0); resolve({ d: c.toDataURL('image/png'), r: i.width / i.height, l: p.toDataURL('image/png'), lr: p.width / p.height }); };
      i.onerror = function () { logoP = null; reject(new Error('Logo gagal dimuat')); }; i.src = root.GS_LOGO || 'assets/logo-phr.png';
    }));
  }
  // Font bawaan PDF hanya mengenal huruf Latin. Tanda baca tipografis diganti padanannya.
  function t(s) { return String(s == null ? '' : s).replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/\u2026/g, '...').replace(/[^\n\x20-\x7e\xa0-\xff]/g, ''); }
  function wrap(d, s, w, max) { var a = d.splitTextToSize(t(s) || '-', w); if (max && a.length > max) { a = a.slice(0, max); a[max - 1] = a[max - 1].replace(/.{3}$/, '...'); } return a; }
  function cek(d, x, y, on, label) { d.rect(x, y - 6.6, 7, 7); if (on) { d.setLineWidth(1.1); d.line(x + 1.4, y - 3.2, x + 3, y - 1.3); d.line(x + 3, y - 1.3, x + 5.8, y - 5.6); d.setLineWidth(0.6); } d.text(label, x + 11, y); }
  function jam(s) { return String(s || '').replace(':', '.'); }
  function periode(r) { return G.fmtDate(r.tgl) + (r.tgl2 && r.tgl2 !== r.tgl ? ' sd ' + G.fmtDate(r.tgl2) : ''); }
  function ttd(d, x, y, w, judul, sub, nama, jab) {
    d.setFont('helvetica', 'normal'); d.text(judul, x, y); if (sub) d.text(sub, x, y + 12.5);
    d.setFont('helvetica', 'bold'); var n = wrap(d, nama || ' ', w, 1)[0]; d.text(n, x, y + 72); if (nama) d.line(x, y + 73.6, x + d.getTextWidth(n), y + 73.6);
    d.setFont('helvetica', 'normal'); d.text(wrap(d, jab || ' ', w, 2), x, y + 84.5);
  }

  async function permohonan(r) {
    var J = await JsPDF(), lg = await logo(), d = new J({ unit: 'pt', format: 'a4' }), L = 54, R = 545, X = 146, y;
    d.setLineWidth(0.6);
    d.addImage(lg.d, 'PNG', R - 112, 44, 112, 112 / lg.r);
    d.setFont('helvetica', 'bold'); d.setFontSize(11.5); d.text('FORM PERMOHONAN PELAKSANAAN RAPAT TATAP MUKA', L, 58);
    d.setFontSize(10); d.text('DI LINGKUNGAN KANTOR', L, 72); d.text('PT. PERTAMINA HULU ROKAN ZONA 1 / FIELD / WILAYAH KERJA', L, 85);
    d.setFont('helvetica', 'normal'); d.setFontSize(9.8);
    if (r.no) { d.setFontSize(8.5); d.text('No. Reservasi: ' + r.no, R, 104, { align: 'right' }); d.setFontSize(9.8); }
    y = 108;
    [['Tanggal', G.fmtDate(r.tglMinta)], ['Kepada', r.kepada], ['Dari', r.dari]].forEach(function (a) { d.text(a[0], L, y); d.text(': ' + t(a[1]), 100, y); y += 14; });
    y -= 6; d.line(L, y, R, y); d.line(L, y + 1.8, R, y + 1.8); y += 20;
    d.text('Perihal', L, y); d.text(': ' + t(r.perihal), 100, y); y += 26;
    d.text('Dengan ini mengajukan permohonan dengan rincian :', L, y); y += 22;
    function baris(k, v) { d.text(k, L, y); d.text(':', X, y); var a = wrap(d, v, R - X - 8, 3); d.text(a, X + 6, y); y += 12 * (a.length - 1) + 16.5; }
    baris('Tanggal & Judul', G.fmtDate(r.tgl) + ' / ' + r.judul);
    baris('Jumlah peserta **', r.peserta ? r.peserta + (/orang|box/i.test(r.peserta) ? '' : ' Orang') : '-');
    baris('Ruang rapat', r.ruang);
    baris('Periode rapat', periode(r) + (r.jam1 ? ', pukul ' + jam(r.jam1) + (r.jam2 ? ' sd ' + jam(r.jam2) + ' WIB (' + G.nf(G.mod.rapat.durasi(r)) + ' Jam)' : ' WIB') : ''));
    d.text('Lay out ruangan', L, y); d.text(':', X, y); [['U-Shape', 0], ['Round Table', 88], ['Class Room', 190]].forEach(function (a) { cek(d, X + 6 + a[1], y, r.layout === a[0], a[0]); }); y += 16.5;
    d.text('Fasilitas tambahan', L, y); d.text(': Infocus & Screen', X, y); cek(d, X + 104, y, !!r.infocus, 'Ya'); cek(d, X + 150, y, !r.infocus, 'Tidak'); y += 15;
    d.text(': VIP Arrangement', X, y); cek(d, X + 104, y, !!r.vip, 'Ya'); cek(d, X + 150, y, !r.vip, 'Tidak'); y += 15;
    d.text(': Lainnya, sebutkan', X, y); d.text(wrap(d, r.lain || '-', R - X - 106, 1), X + 104, y); y += 16.5;
    baris('Cost Center', r.cc); baris('G/L. Account', r.gl);
    y += 8; d.text('Catatan untuk pelaksanaan :', L, y); y += 7;
    var b = r.blanko.filter(function (x) { return x.k && x.q; }), top = y, h = Math.max(74, b.length * 14 + 14 + (r.catatan ? 16 : 0));
    b.forEach(function (x, i) { d.text(t(G.mod.rapat.namaBlanko(x)) + '  ' + G.nf(x.q) + ' ' + t(x.s), L + 8, top + 17 + i * 14); });
    if (r.catatan) d.text(wrap(d, 'Catatan: ' + r.catatan, R - L - 16, 1), L + 8, top + 19 + b.length * 14);
    d.rect(L, top, R - L, h); y = top + h; d.rect(L, y, R - L, 158);
    d.text((r.kota || 'Rantau') + ', ' + G.fmtDate(r.tglMinta), L + 8, y + 18);
    var tiga = r.setuju && r.setuju.nama, xs = tiga ? [L + 8, L + 172, L + 336] : [L + 8, 0, L + 290], w = tiga ? 150 : 200;
    ttd(d, xs[0], y + 40, w, 'Diajukan oleh,', 'Fungsi Pemohon', r.pemohon, r.jabatan);
    if (tiga) ttd(d, xs[1], y + 40, w, 'Disetujui oleh,', 'Atasan Fungsi Pemohon', r.setuju.nama, r.setuju.jab);
    ttd(d, xs[2], y + 40, w, 'Diproses oleh,', '', r.proses && r.proses.nama, r.proses && r.proses.jab);
    d.setFont('helvetica', 'italic'); d.setFontSize(7); d.text('Rev02-15012025', R - 6, y + 152, { align: 'right' });
    return d;
  }

  async function konsumsi(r) {
    var J = await JsPDF(), lg = await logo(), d = new J({ unit: 'pt', format: 'a4', orientation: 'landscape' }), L = 36, R = 806, y;
    var m = (DB.peek('master') || {}).rapat || {};
    d.setLineWidth(0.6);
    d.addImage(lg.d, 'PNG', L + 6, 36, 104, 104 / lg.r);
    d.setFont('helvetica', 'bold'); d.setFontSize(13); d.text('FORMULIR PERMINTAAN KONSUMSI', 421, 52, { align: 'center' }); d.setFontSize(11); d.text('PERTAMINA HULU ROKAN RANTAU FIELD', 421, 67, { align: 'center' });
    d.setFontSize(9); d.setFont('helvetica', 'normal');
    [['Rantau', G.fmtDate(r.tglMinta)], ['Nomor', (r.nomorKons || '          ') + '/' + (m.kode || 'PHR60520') + '/' + r.tgl.slice(0, 4)], ['Kepada', m.kepadaKons || 'Jr. Officer Facilities'], ['Dari', r.dari]].forEach(function (a, i) { d.text(a[0], L + 6, 96 + i * 13); d.text(': ' + t(a[1]), L + 52, 96 + i * 13); });
    d.text('Pembebanan Biaya :', 486, 90);
    var bx = [486, 566, 646, 726, R], by = 95;
    ['GL Account', 'Fungsi', 'Cost Center', 'WBS / IO'].forEach(function (h, i) { d.rect(bx[i], by, bx[i + 1] - bx[i], 14); d.rect(bx[i], by + 14, bx[i + 1] - bx[i], 16); d.text(h, (bx[i] + bx[i + 1]) / 2, by + 10, { align: 'center' }); d.text(wrap(d, [r.gl, r.fungsi, r.cc, r.wbs || '-'][i], bx[i + 1] - bx[i] - 4, 1), (bx[i] + bx[i + 1]) / 2, by + 25, { align: 'center' }); });
    var c = [L, 62, 142, 252, 286, 330, 432, 466, 508, 594, 626, 664, R], T = 150, kol = ['Makan', 'Minum', 'Perlengkapan'].map(function (g) { return r.riil.filter(function (x) { return x.g === g && x.n && x.q; }); });
    d.setFont('helvetica', 'bold');
    d.rect(L, T, R - L, 30); d.line(c[2], T + 14, c[11], T + 14); d.text('No.', (c[0] + c[1]) / 2, T + 18, { align: 'center' }); d.text('Tanggal', (c[1] + c[2]) / 2, T + 18, { align: 'center' });
    d.text('Permintaan/Penyediaan Konsumsi', (c[2] + c[11]) / 2, T + 10, { align: 'center' }); d.text('Keterangan Kegiatan', (c[11] + c[12]) / 2, T + 18, { align: 'center' });
    ['Makan', 'Qty', 'Sat', 'Minuman', 'Qty', 'Sat', 'Perlengkapan', 'Qty', 'Sat'].forEach(function (h, i) { d.text(h, (c[i + 2] + c[i + 3]) / 2, T + 25, { align: 'center' }); });
    d.setFont('helvetica', 'normal');
    var n = Math.max(8, kol[0].length, kol[1].length, kol[2].length), rh = n > 11 ? 14 : 17, bot = T + 30 + n * rh;
    for (var i = 0; i < n; i++) {
      y = T + 30 + i * rh; d.line(c[2], y, c[11], y);
      kol.forEach(function (k, g) { var x = k[i], q = 2 + g * 3; if (!x) return; d.text(wrap(d, x.n + (x.ket ? ' ' + x.ket : ''), c[q + 1] - c[q] - 6, 1), c[q] + 4, y + rh - 5); d.text(G.nf(x.q), (c[q + 1] + c[q + 2]) / 2, y + rh - 5, { align: 'center' }); d.text(wrap(d, x.s, c[q + 3] - c[q + 2] - 2, 1), (c[q + 2] + c[q + 3]) / 2, y + rh - 5, { align: 'center' }); });
    }
    d.text('1', (c[0] + c[1]) / 2, T + 42, { align: 'center' }); d.text(wrap(d, periode(r), c[2] - c[1] - 6), c[1] + 4, T + 42);
    d.text(wrap(d, r.judul + (r.peserta ? '\nPeserta: ' + r.peserta : '') + (r.catatan ? '\n' + r.catatan : ''), c[12] - c[11] - 10, Math.floor(n * rh / 11)), c[11] + 5, T + 42);
    d.line(L, bot, R, bot); c.forEach(function (x, i) { d.line(x, i < 3 || i > 10 ? T : T + 14, x, bot); });
    d.setFontSize(9.5); ttd(d, L + 6, bot + 18, 260, 'Peminta,', '', r.pemohon, r.jabatan);
    var p = r.penyetuju || (r.proses && r.proses.nama ? m.proses || r.proses : m.proses || {}); ttd(d, 594, bot + 18, 206, 'Disetujui oleh,', '', p.nama, p.jab);
    d.setFontSize(7.8); y = bot + 128;
    ['- Permintaan bulanan (air mineral, teh/kopi) agar disampaikan setiap bulan.', '- Form permintaan konsumsi ditandatangani oleh Asman Fungsi.', '- Form yang sudah diisi disampaikan ke fungsi SCM cq. GS.'].forEach(function (s, i) { d.text(s, L + 6, y + i * 10.5); });
    return d;
  }
  function namaFile(p, r) { return t(p + (r.no ? ' ' + r.no : '') + ' ' + r.tgl + ' ' + r.judul).replace(/\s+/g, ' ').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 110).trim() + '.pdf'; }
  G.pdf = async function (jenis, r) {
    G.loading('Menyiapkan PDF…');
    try {
      var d = jenis === 'konsumsi' ? await konsumsi(r) : await permohonan(r);
      G.download(d.output('blob'), namaFile(jenis === 'konsumsi' ? 'Permintaan Konsumsi' : 'Form Reservasi', r), 'PDF diunduh'); return true;
    } catch (e) { G.toast('PDF gagal dibuat. ' + e.message, true); return false; } finally { G.loading(false); }
  };

  // ---------- Surat pekerjaan, A4 tegak ----------
  async function buat(file, isi, kertas, mentah) {
    G.loading('Menyiapkan PDF…');
    try {
      var J = await JsPDF(), lg = await logo(), d = new J(Object.assign({ unit: 'pt', format: 'a4' }, kertas)); d.setLineWidth(0.6); d.setFont('helvetica', 'normal'); isi(d, lg); if (mentah) return d.output('arraybuffer');
      G.download(d.output('blob'), t(file).replace(/[\\/:*?"<>|]+/g, '-') + '.pdf', 'PDF diunduh'); return true;
    } catch (e) { G.toast('PDF gagal dibuat. ' + e.message, true); return false; } finally { G.loading(false); }
  }
  // Batas kolom dari lebar relatif, dan teks yang rata kiri, tengah, atau kanan di kolomnya
  function batas(kolom, L, R) { var x = [L], n = kolom.reduce(function (s, k) { return s + k[1]; }, 0); kolom.forEach(function (k, i) { x.push(x[i] + k[1] * (R - L) / n); }); return x; }
  function sel(d, a, x1, x2, y, al) { if (al === 'c') d.text(a, (x1 + x2) / 2, y, { align: 'center' }); else if (al === 'r') d.text(a, x2 - 5, y, { align: 'right' }); else d.text(a, x1 + 5, y); }
  function tebal(d, on) { d.setFont('helvetica', on ? 'bold' : 'normal'); }

  // o: { file, no, kode, tgl, sub, vendor, untuk, info: [[label, isi]], kolom: [[judul, lebar, rata]], baris, total: [nilai, satuan, kolom], was, jab }
  G.pdfPerintah = function (o) {
    return buat(o.file, function (d, lg) {
      var L = 42, R = 553, T = 44, B = 790, a = L + 14, b = R - 14, x = batas(o.kolom, a, b), akhir = [], y;
      function kepala() { tebal(d, 1); d.setFontSize(9); o.kolom.forEach(function (k, i) { d.rect(x[i], y, x[i + 1] - x[i], 18); sel(d, t(k[0]), x[i], x[i + 1], y + 12.4, 'c'); }); tebal(d); y += 18; }
      function muat(h, judul) { if (y + h <= B) return; akhir.push(y + 10); d.addPage(); y = T + 14; if (judul) kepala(); }
      d.line(R - 154, T, R - 154, T + 62); d.addImage(lg.d, 'PNG', R - 138, T + 31 - 61 / lg.r, 122, 122 / lg.r); d.line(L, T + 62, R, T + 62);
      tebal(d, 1); d.setFontSize(12); d.text('SURAT PERINTAH PELAKSANAAN PEKERJAAN', (L + R - 154) / 2, T + 25, { align: 'center' }); d.setFontSize(10.5); d.text(wrap(d, o.sub.toUpperCase(), R - L - 174, 2), (L + R - 154) / 2, T + 42, { align: 'center' }); tebal(d);
      d.setFontSize(9.5); y = T + 80; d.text('Nomor', a, y); d.text(': ' + t(o.no + '/' + o.kode + '/' + o.tgl.slice(0, 4)), a + 104, y); d.text('Tanggal : ' + G.fmtDate(o.tgl), b, y, { align: 'right' }); y += 15;
      [['Diperintahkan kepada', o.vendor || '-']].concat(o.info).forEach(function (r) { d.text(t(r[0]), a, y); d.text(':', a + 104, y); var w = wrap(d, r[1], b - a - 114, 3); d.text(w, a + 110, y); y += w.length * 11.5 + 3; });
      d.text(t(o.untuk) + ' :', a, y + 2); y += 11; kepala(); d.setFontSize(9);
      o.baris.forEach(function (r) {
        var w = r.map(function (s, i) { return s === '' || s == null ? [''] : wrap(d, s, x[i + 1] - x[i] - 9); }), h = Math.max.apply(null, w.map(function (z) { return z.length; })) * 10.6 + 6; muat(h, true);
        w.forEach(function (z, i) { d.rect(x[i], y, x[i + 1] - x[i], h); sel(d, z, x[i], x[i + 1], y + 11.4, o.kolom[i][2]); }); y += h;
      });
      if (o.total) { muat(18); var q = o.total[2]; tebal(d, 1); d.text('Jumlah', x[q] - 8, y + 12.4, { align: 'right' }); [0, 1].forEach(function (i) { d.rect(x[q + i], y, x[q + i + 1] - x[q + i], 18); sel(d, t(o.total[i]), x[q + i], x[q + i + 1], y + 12.4, 'c'); }); tebal(d); y += 18; }
      y += 14; muat(116); d.line(L, y, R, y); y += 20; d.setFontSize(9.5);
      ttd(d, a, y, 220, 'Pelaksana,', o.vendor, '', ''); d.text('.'.repeat(44), a, y + 72); ttd(d, 360, y, b - 360, 'User,', o.jab, o.was, ''); akhir.push(y + 86);
      var n = d.getNumberOfPages(); for (var i = 1; i <= n; i++) { d.setPage(i); d.rect(L, T, R - L, akhir[i - 1] - T); if (n > 1) { d.setFontSize(7.5); d.text('Halaman ' + i + ' dari ' + n, R, 812, { align: 'right' }); } }
    });
  };

  // Form Permohonan pekerjaan, susunannya mengikuti Form Permohonan rapat.
  // o: { file, judul, no, minta, kepada, dari, perihal, kota, rinci: [[label, isi]], mendesak, beban: [[label, isi]], baris: [[pekerjaan, jumlah]], ket, pemohon, jab, setuju, setujuj, proses, prosesj }
  G.pdfMohon = function (o) {
    return buat(o.file, function (d, lg) {
      var L = 54, R = 545, X = 146, B = 800, y;
      d.addImage(lg.d, 'PNG', R - 112, 44, 112, 112 / lg.r); tebal(d, 1); d.setFontSize(11.5); d.text(wrap(d, 'FORM PERMOHONAN ' + o.judul.toUpperCase(), 360, 1), L, 58); d.setFontSize(10); d.text('DI LINGKUNGAN KANTOR DAN RUMAH DINAS', L, 72); d.text('PT. PERTAMINA HULU ROKAN ZONA 1 / FIELD / WILAYAH KERJA', L, 85); tebal(d);
      d.setFontSize(8.5); d.text('No. Reservasi: ' + o.no, R, 104, { align: 'right' }); d.setFontSize(9.8); y = 108;
      [['Tanggal', G.fmtDate(o.minta)], ['Kepada', o.kepada], ['Dari', o.dari]].forEach(function (a) { d.text(a[0], L, y); d.text(wrap(d, ': ' + (a[1] || '-'), R - 100, 1), 100, y); y += 14; });
      y -= 6; d.line(L, y, R, y); d.line(L, y + 1.8, R, y + 1.8); y += 20; d.text('Perihal', L, y); d.text(wrap(d, ': ' + (o.perihal || '-'), R - 100, 1), 100, y); y += 26; d.text('Dengan ini mengajukan permohonan dengan rincian :', L, y); y += 22;
      function isi(a) { d.text(a[0], L, y); d.text(':', X, y); var w = wrap(d, a[1], R - X - 8, 3); d.text(w, X + 6, y); y += 12 * (w.length - 1) + 16.5; }
      o.rinci.forEach(isi); d.text('Prioritas', L, y); d.text(':', X, y); cek(d, X + 6, y, !o.mendesak, 'Biasa'); cek(d, X + 94, y, o.mendesak, 'Mendesak'); y += 16.5; o.beban.forEach(isi);
      y += 8; d.text((o.harga ? 'Barang' : 'Pekerjaan') + ' yang diminta :', L, y); y += 7;
      // Permohonan barang memakai kolom harga dan total
      var x = o.harga ? [L, L + 30, R - 230, R - 160, R - 80, R] : [L, L + 30, R - 100, R], kol = x.slice(1);
      function baris(r, tb) { tebal(d, tb); var w = wrap(d, r[1], x[2] - x[1] - 12), h = w.length * 11.5 + 7; if (y + h > B) { d.addPage(); y = 54; } kol.forEach(function (z, i) { d.rect(x[i], y, z - x[i], h); if (i !== 1) sel(d, t(r[i]), x[i], z, y + 12.6, i > 2 && !tb ? 'r' : 'c'); }); d.text(w, x[1] + 6, y + 12.6); tebal(d); y += h; }
      baris(['No.', o.harga ? 'Nama barang' : 'Pekerjaan / material', 'Jumlah', 'Harga satuan', 'Total (Rp)'], 1); o.baris.forEach(function (r, i) { baris([i + 1].concat(r)); });
      if (o.harga) { if (y + 34 > B) { d.addPage(); y = 54; } tebal(d, 1); d.rect(L, y, x[4] - L, 18.5); d.rect(x[4], y, R - x[4], 18.5); d.text('Perkiraan total', x[4] - 6, y + 12.6, { align: 'right' }); sel(d, G.nf(o.total), x[4], R, y + 12.6, 'r'); tebal(d); y += 18.5; d.setFontSize(8.5); d.text('Harga perkiraan, belum termasuk PPN. Tanda - berarti harganya belum ada.', L, y + 11); d.setFontSize(9.8); y += 19; }
      var ct = o.ket ? wrap(d, 'Catatan: ' + o.ket, R - L - 16, 3) : [], hc = ct.length ? ct.length * 12 + 10 : 0; if (y + hc + 158 > B) { d.addPage(); y = 54; }
      if (hc) { d.rect(L, y, R - L, hc); d.text(ct, L + 8, y + 14); y += hc; }
      d.rect(L, y, R - L, 158); d.text(t(o.kota || 'Rantau') + ', ' + G.fmtDate(o.minta), L + 8, y + 18); var w = o.setuju ? 150 : 200;
      ttd(d, L + 8, y + 40, w, 'Diajukan oleh,', 'Fungsi Pemohon', o.pemohon, o.jab); if (o.setuju) ttd(d, L + 172, y + 40, w, 'Disetujui oleh,', 'Atasan Fungsi Pemohon', o.setuju, o.setujuj); ttd(d, o.setuju ? L + 336 : L + 290, y + 40, w, 'Diproses oleh,', '', o.proses, o.prosesj);
    });
  };

  // Surat Perintah Perjalanan KRP mengikuti blangko Bagian Angkutan tanpa tabel petugas. Jam kembali diisi driver, tanggalnya hanya terisi untuk pulang pergi.
  // Satu lembar A4 berisi dua surat dari dua request berbeda, atas dan bawah. Kalau jumlahnya ganjil, setengah lembar terakhir kosong. mentah: kembalikan isi PDF, tidak diunduh
  // l: [{ no, th, driver, nopol, unit, untuk, dari, ke, jam, tgl, kembali, user, petugas }]
  G.pdfJalan = function (file, l, mentah) {
    return buat(file, function (d, lg) { l.forEach(function (o, i) { if (i && i % 2 === 0) d.addPage(); jalan(d, lg, o, i % 2 ? 421 : 0); }); }, null, mentah);
  };
  function jalan(d, lg, o, dy) {
    var L = 24, T = 24 + dy, R = 571, B = 396 + dy, a = 46, X = 148, V = 156, b = 549, y = 140 + dy;
    d.setLineWidth(1.6); d.rect(L, T, R - L, B - T); d.setLineWidth(0.6); d.addImage(lg.l, 'PNG', a, 40 + dy, 40 * lg.lr, 40);
    tebal(d, 1); d.setFontSize(13); d.text('PERTAMINA EP', a + 40 * lg.lr + 8, 57 + dy); d.text('ZONA 1 RANTAU FIELD', a + 40 * lg.lr + 8, 73 + dy); d.text('SURAT PERINTAH PERJALANAN', b, 57 + dy, { align: 'right' }); d.setFontSize(11); d.text('No. ' + (o.no || '................/' + o.th), b, 73 + dy, { align: 'right' }); d.text('BAGIAN ANGKUTAN', a, 112 + dy); tebal(d); d.setFontSize(10.8);
    function label(s, yy) { d.text(s, a, yy); d.text(':', X, yy); }
    function isi(s, x1, x2, yy) { tebal(d, 1); d.text(s ? wrap(d, s, x2 - x1 - 6, 1) : '', x1 + 3, yy); tebal(d); d.line(x1, yy + 3.5, x2, yy + 3.5); }
    function waktu(s, j, g) { label(s, y); d.text('Jam :', V, y); isi(j, V + 30, V + 130, y); d.text('tgl :', V + 146, y); isi(g, V + 170, b, y); y += 23; }
    label('Kepada Pengemudi', y); isi(o.driver, V, b, y); y += 23;
    label('No. Polisi', y); isi(o.nopol, V, V + 170, y); d.text('No. Armada :', V + 186, y); isi(o.unit, V + 254, b, y); y += 23;
    tebal(d, 1); var u = wrap(d, o.untuk, b - V - 6, 2); tebal(d); label('Untuk', y); isi(u[0], V, b, y); y += 21; isi(u[1] || '', V, b, y); y += 23;
    label('Dari', y); isi(o.dari, V, b, y); y += 23; label('Ke', y); isi(o.ke, V, b, y); y += 23;
    waktu('Berangkat', jam(o.jam) + ' WIB', G.fmtDate(o.tgl)); waktu('Kembali', '', o.kembali ? G.fmtDate(o.kembali) : '');
    function tangan(x, j1, j2, n) { d.text(j1, x, y); d.text(j2, x, y + 13); tebal(d, 1); d.text(n ? wrap(d, n, 200, 1) : '', x, B - 16); tebal(d); d.line(x, B - 12.5, x + 200, B - 12.5); }
    y += 4; tangan(a, 'Ditandatangani oleh,', 'Si Pemakai', o.user); tangan(b - 200, 'Transportation Staff', 'Jr. Officer Facilities', o.petugas);
  }

  // Buka jendela print browser untuk isi PDF. Tiap halaman digambar dulu, karena PDF tidak boleh dibuka di dalam halaman ini (lihat CSP).
  // Gambarnya dibiarkan sampai halaman disentuh lagi, karena di HP jendela print masih membacanya sesudah print() selesai
  G.printPdf = async function (isi, judul) {
    var w = G.$('#cetak') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'cetak' })), lama = document.title;
    G.loading('Menyiapkan print…');
    try {
      var pdf = await (await G.pdfjs()).getDocument({ data: new Uint8Array(isi.slice(0)) }).promise, c = document.createElement('canvas'), i, pg, vp, im;
      w.innerHTML = '<style>@page { size: A4 portrait; margin: 0; }</style>';
      for (i = 1; i <= pdf.numPages; i++) {
        pg = await pdf.getPage(i); vp = pg.getViewport({ scale: 3 }); c.width = vp.width; c.height = vp.height; await pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
        im = new Image(); im.alt = ''; im.src = c.toDataURL('image/png'); await im.decode(); w.appendChild(im);
      }
      c.width = c.height = 0; pdf.destroy();
    } finally { G.loading(false); }
    document.documentElement.classList.add('mencetak'); document.title = judul;
    ['pointerdown', 'keydown'].forEach(function (k) { root.addEventListener(k, G.printSelesai, { capture: true, once: true }); });
    try { root.print(); } finally { document.title = lama; }
  };
  G.printSelesai = function () { document.documentElement.classList.remove('mencetak'); if (G.$('#cetak')) G.$('#cetak').innerHTML = ''; };

  // Formulir permintaan alat dan bahan Cleaning Service. o: { file, untuk, vendor, dir, minta, jabMinta, form: { plant, mv, cc, gl, wbs }, baris, ket }
  G.pdfAlat = function (o) {
    return buat(o.file, function (d, lg) {
      var L = 42, R = 553, T = 44, y = T, kol = [['No. Urut', 40, 'c'], ['Short Description (Cleaning)', 250], ['Qty', 50, 'c'], ['Satuan', 60, 'c'], ['Keterangan', 110]], x = batas(kol, L, R), f = o.form, w;
      d.addImage(lg.d, 'PNG', R - 128, y + 8, 114, 114 / lg.r); y += 52; d.line(L, y, R, y); tebal(d, 1); d.setFontSize(9.5); d.text('RESERVATION', L + 5, y + 12); d.text('Purpose', L + 200, y + 12); d.line(L + 194, y, L + 194, y + 17); y += 17; d.line(L, y, R, y);
      d.setFontSize(10); w = wrap(d, o.untuk, R - L - 20, 2); d.text(w, R - 10, y + 18, { align: 'right' }); y += w.length * 12 + 16; d.line(L, y, R, y); d.setFontSize(9);
      var X = [x[2], (x[2] + R) / 2, R], y0 = y; [[['Movement Type', f.mv], ['Cost Centre', f.cc]], [['GL. Account', f.gl], ['WBS Element', f.wbs]]].forEach(function (r) { r.forEach(function (c, i) { tebal(d); d.rect(X[i], y, X[i + 1] - X[i], 15); sel(d, t(c[0]), X[i], X[i + 1], y + 10.6, 'c'); d.rect(X[i], y + 15, X[i + 1] - X[i], 15); if (c[1]) sel(d, wrap(d, c[1], X[i + 1] - X[i] - 6, 1), X[i], X[i + 1], y + 25.6, 'c'); }); y += 30; });
      d.text('Dari', L + 5, y0 + 15); d.text(wrap(d, ': ' + (o.jabMinta || o.minta), x[2] - L - 60, 2), L + 48, y0 + 15); d.text('Kepada', L + 5, y0 + 34); d.text(wrap(d, ': ' + (o.vendor || '-'), x[2] - L - 60, 1), L + 48, y0 + 34); if (f.plant) d.text('Plant ' + t(f.plant), L + 5, y0 + 53);
      function kepala() { tebal(d, 1); kol.forEach(function (k, i) { d.rect(x[i], y, x[i + 1] - x[i], 19); sel(d, k[0], x[i], x[i + 1], y + 12.8, 'c'); }); tebal(d); y += 19; } kepala();
      var br = o.baris.slice(); while (br.length < 5) br.push(['', '', '', '', '']);
      br.forEach(function (r) { var c = r.map(function (s, i) { return s === '' ? [''] : wrap(d, s, x[i + 1] - x[i] - 9); }), h = Math.max.apply(null, c.map(function (z) { return z.length; })) * 10.6 + 6; if (y + h > 690) { d.rect(L, T, R - L, y - T); d.addPage(); y = T; kepala(); } c.forEach(function (z, i) { d.rect(x[i], y, x[i + 1] - x[i], h); sel(d, z, x[i], x[i + 1], y + 11.4, kol[i][2]); }); y += h; });
      w = wrap(d, 'Remarks : ' + (o.ket || ''), R - L - 10, 2); d.text(w, L + 5, y + 12); y += w.length * 11 + 6; d.line(L, y, R, y); y += 14;
      ttd(d, L + 5, y, 230, 'Diminta oleh,', o.jabMinta, o.minta, ''); ttd(d, 350, y, 195, 'Disetujui oleh,', 'Direktur ' + (o.vendor || ''), o.dir, ''); y += 86; d.rect(L, T, R - L, y - T);
    });
  };

  // Lampiran SPK. r: { tgl, kel: [[pekerjaan, [[lokasi atau jenis, volume, satuan]]]], vendor, was, jab, lap }
  function rincian(d, lg, r) {
    var L = 60, R = 536, y = 170, x = batas([['', 86], ['', 90], ['', 136], ['', 56], ['', 50], ['', 78]], L, R), y0, h = 21;
    d.addImage(lg.d, 'PNG', R - 146, 40, 146, 146 / lg.r); tebal(d, 1); d.setFontSize(10); d.text('RINCIAN PEKERJAAN :', L, 140); d.line(L, 141.6, L + d.getTextWidth('RINCIAN PEKERJAAN :'), 141.6);
    d.setFontSize(8.6); ['TANGGAL', 'RESERVASI', 'LOKASI / JENIS', 'VOLUME', 'SATUAN', 'KETERANGAN'].forEach(function (k, i) { d.rect(x[i], y, x[i + 1] - x[i], h); sel(d, k, x[i], x[i + 1], y + 13.6, 'c'); }); tebal(d); y += h; y0 = y;
    function tengah(s, i, a, b) { var w = wrap(d, s, x[i + 1] - x[i] - 6); d.rect(x[i], a, x[i + 1] - x[i], b - a); sel(d, w, x[i], x[i + 1], (a + b) / 2 - w.length * 5 + 8, 'c'); }
    r.kel.forEach(function (g) { var a = y; g[1].forEach(function (z) { var t2 = y + Math.max(h, wrap(d, z[0].toUpperCase(), x[3] - x[2] - 6).length * 10.4 + 8); tengah(z[0].toUpperCase(), 2, y, t2); tengah(G.nf(z[1]), 3, y, t2); tengah(z[2].toUpperCase(), 4, y, t2); y = t2; }); tengah(g[0].toUpperCase(), 1, a, y); });
    tengah(r.tgl.toUpperCase(), 0, y0, y); tengah('CALL OF ORDER', 5, y0, y); y += 26; d.setFontSize(9.5);
    ttd(d, L + 80, y, 180, 'USER,', r.jab, r.was, ''); ttd(d, L + 296, y, 180, 'PENGAWAS,', r.vendor, r.lap, '');
  }
  G.pdfRincian = function (o) { return buat(o.file, function (d, lg) { rincian(d, lg, o); }); };

  // Surat Perintah Kerja bulanan. o: { file, no, tgl, judul, acu, kpd, alm, awal, akhir, hari, dir, koor, was, nm, jab, kop, rinci }
  G.pdfSpk = function (o) {
    return buat(o.file, function (d, lg) {
      var L = 72, R = 532, y = 116, w, judul = o.judul;
      function kaki() {
        var k = ['Zona 1 Rantau Field'].concat(String(o.kop || '').split('\n').filter(Boolean)).slice(0, 6), z = 784 - k.length * 10.5; d.setFontSize(8); tebal(d, 1); d.text('PT PERTAMINA HULU ROKAN', 378, z - 14); d.text(k[0], 378, z); tebal(d); k.slice(1).forEach(function (s, i) { d.text(wrap(d, s, 190, 1), 378, z + (i + 1) * 10.5); });
        d.setFillColor(237, 28, 36); d.rect(14, 800, 490, 18, 'F'); d.triangle(504, 800, 504, 818, 516, 818, 'F');
      }
      d.addImage(lg.d, 'PNG', R - 146, 40, 146, 146 / lg.r); d.setFontSize(10.5); d.text('Rantau, ' + G.fmtDate(o.tgl), L, y); y += 17; d.text('No.  ' + t(o.no), L, y); y += 30;
      d.text('Perihal', L, y); d.text(':', L + 62, y); tebal(d, 1); w = wrap(d, 'Surat Perintah Kerja (SPK) ' + judul, R - L - 72, 4); d.text(w, L + 70, y); tebal(d); y += w.length * 13 + 16;
      d.text('Yang terhormat,', L, y); y += 13; tebal(d, 1); w = wrap(d, o.kpd || ' ', 320, 2); d.text(w, L, y); tebal(d); y += w.length * 13; String(o.alm || '').split('\n').filter(Boolean).slice(0, 4).forEach(function (s) { d.text(wrap(d, s, 320, 1), L, y); y += 13; }); y += 14;
      d.text('Dengan hormat,', L, y); y += 14; d.setFontSize(10);
      var br = [['Mengacu', o.acu], ['Perihal Pekerjaan', judul], ['Jangka Waktu', o.hari + ' Hari Kalender'], ['Tgl. Mulai Pekerjaan', G.fmtDate(o.awal)], ['Tgl. Selesai Pekerjaan', G.fmtDate(o.akhir)]].concat(o.rinci ? [['Rincian Pekerjaan', 'Terlampir']] : [], [['Direksi Pekerjaan', o.dir], ['Koordinator Pekerjaan', o.koor], ['Pengawas Pekerjaan', o.was]]);
      br.forEach(function (r, i) { w = wrap(d, r[1], R - L - 146, 4); var h = w.length * 12 + 12; d.rect(L, y, 126, h); d.rect(L + 126, y, R - L - 126, h); d.text((i + 1) + '.  ' + r[0], L + 5, y + 15.4); d.text(':', L + 131, y + 15.4); d.text(w, L + 138, y + 15.4); y += h; });
      y += 24; d.setFontSize(10.5); d.text('Demikian disampaikan, atas bantuan dan kerjasama yang baik diucapkan terima kasih.', L, y); y += 26; ttd(d, L, y, 300, o.jab || ' ', '', o.nm, ''); kaki();
      if (o.rinci) { d.addPage(); rincian(d, lg, o.rinci); kaki(); }
    });
  };

  // ---------- Laporan bertabel, A4 mendatar ----------
  // o: { file, judul: ['...'], info: [[label, isi]], kolom: [[judul, lebar, 'l|c|r']], baris: [[...]], total: [[label, nilai, nomor kolom]], ttd: [[judul, sub, nama, jabatan]], kota }
  // Baris berisi satu teks saja (['A. Rantau']) dicetak sebagai judul kelompok.
  G.pdfTabel = async function (o) {
    G.loading('Menyiapkan PDF…');
    try {
      var J = await JsPDF(), lg = await logo(), d = new J({ unit: 'pt', format: 'a4', orientation: 'landscape' }), L = 36, R = 806, B = 556, y = 0, xs = [L], pj = o.kolom.reduce(function (s, k) { return s + k[1]; }, 0);
      o.kolom.forEach(function (k, i) { xs.push(xs[i] + k[1] * (R - L) / pj); });
      var sel = function (s, i, yy, al) { d.text(s, al === 'r' ? xs[i + 1] - 4 : al === 'c' ? (xs[i] + xs[i + 1]) / 2 : xs[i] + 4, yy, al === 'r' ? { align: 'right' } : al === 'c' ? { align: 'center' } : undefined); };
      var lebar = function (i) { return xs[i + 1] - xs[i] - 8; };
      var kepala = function () {
        d.setFont('helvetica', 'bold'); d.setFontSize(7.8); var h = o.kolom.map(function (k, i) { return wrap(d, k[0], lebar(i)); }), t2 = Math.max.apply(null, h.map(function (a) { return a.length; })) * 9.4 + 7;
        d.setFillColor(232, 238, 247); d.rect(L, y, R - L, t2, 'F'); h.forEach(function (a, i) { d.rect(xs[i], y, xs[i + 1] - xs[i], t2); d.text(a, (xs[i] + xs[i + 1]) / 2, y + (t2 - a.length * 9.4) / 2 + 7.2, { align: 'center' }); }); y += t2; d.setFont('helvetica', 'normal');
      };
      var muat = function (h, tanpa) { if (y + h <= B) return; d.addPage(); y = 40; if (!tanpa) kepala(); };
      d.setLineWidth(0.5); d.setDrawColor(120); d.addImage(lg.d, 'PNG', R - 104, 32, 104, 104 / lg.r);
      d.setFont('helvetica', 'bold'); d.setFontSize(12.5); y = 48; o.judul.forEach(function (s, i) { d.text(t(s), L, y); y += 15; if (!i) d.setFontSize(10); });
      d.setFontSize(9); y += 4; (o.info || []).forEach(function (a) { d.setFont('helvetica', 'normal'); d.text(t(a[0]), L, y); d.text(':', L + 104, y); var w = wrap(d, a[1], R - L - 230, 2); d.text(w, L + 112, y); y += w.length * 11 + 2.5; });
      y += 4; kepala();
      o.baris.forEach(function (r) {
        if (r.length === 1) { muat(30); d.setFont('helvetica', 'bold'); d.setFillColor(246, 248, 251); d.rect(L, y, R - L, 14, 'FD'); d.text(wrap(d, r[0], R - L - 10, 1), L + 4, y + 9.8); d.setFont('helvetica', 'normal'); y += 14; return; }
        var w = r.map(function (s, i) { return s === '' || s == null ? [''] : wrap(d, s, lebar(i)); }), h = Math.max.apply(null, w.map(function (a) { return a.length; })) * 9.4 + 5; muat(h);
        w.forEach(function (a, i) { d.rect(xs[i], y, xs[i + 1] - xs[i], h); sel(a, i, y + 9.6, o.kolom[i][2]); }); y += h;
      });
      (o.total || []).forEach(function (r) { muat(15); d.setFont('helvetica', 'bold'); d.rect(L, y, R - L, 15); d.text(t(r[0]), xs[r[2]] - 6, y + 10.3, { align: 'right' }); sel(t(r[1]), r[2], y + 10.3, 'r'); d.setFont('helvetica', 'normal'); y += 15; });
      if ((o.ttd || []).length) {
        muat(122, true); y += 18; d.setFontSize(9); var n = o.ttd.length, w = (R - L) / n;
        d.text((o.kota || 'Rantau') + ', ' + G.fmtDate(G.today()), L + (n - 1) * w, y); y += 15;
        o.ttd.forEach(function (a, i) { ttd(d, L + i * w, y, w - 24, t(a[0]), t(a[1]), a[2], a[3]); });
      }
      var hal = d.getNumberOfPages(); for (var i = 1; i <= hal; i++) { d.setPage(i); d.setFont('helvetica', 'normal'); d.setFontSize(7.5); d.text('Halaman ' + i + ' dari ' + hal, R, 578, { align: 'right' }); }
      G.download(d.output('blob'), t(o.file).replace(/[\\/:*?"<>|]+/g, '-') + '.pdf', 'PDF diunduh');
    } catch (e) { G.toast('PDF gagal dibuat. ' + e.message, true); } finally { G.loading(false); }
  };

  // ---------- Excel ----------
  // Tanggal YYYY-MM-DD sebagai tanggal asli di Excel, supaya bisa diurutkan dan disaring
  G.tglX = function (s) { return s ? { tgl: s } : ''; };
  // sheets: [{ nama, judul, info: [[label, isi]], kolom: [[judul, lebar, format angka]], baris: [[...]], total: [...] }]
  G.excel = async function (file, sheets) {
    G.loading('Menyiapkan Excel…');
    try {
      await G.script('vendor/exceljs.min.js');
      var wb = new root.ExcelJS.Workbook(), line = { style: 'thin', color: { argb: 'FFBFC8D4' } }, box = { top: line, left: line, bottom: line, right: line }, pakai = {};
      sheets.forEach(function (s) {
        var nm = s.nama.slice(0, 31), n = 2, H = 3 + (s.info ? s.info.length : 0); while (pakai[nm.toLowerCase()]) nm = s.nama.slice(0, 27) + ' ' + n++; pakai[nm.toLowerCase()] = 1;
        var ws = wb.addWorksheet(nm, { views: [{ state: 'frozen', ySplit: H }], pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
        ws.getCell('A1').value = s.judul; ws.getCell('A1').font = { bold: true, size: 13 };
        (s.info || []).forEach(function (a, i) { ws.getCell(2 + i, 1).value = a[0] + ': ' + a[1]; });
        s.kolom.forEach(function (k, i) { ws.getColumn(i + 1).width = k[1]; var c = ws.getCell(H, i + 1); c.value = k[0]; c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0A5CC2' } }; c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }; c.border = box; });
        s.baris.concat(s.total ? [s.total] : []).forEach(function (r, i) { r.forEach(function (v, j) { var c = ws.getCell(H + 1 + i, j + 1), k = s.kolom[j]; c.value = v === '' || v == null ? null : v.tgl ? new Date(v.tgl + 'T00:00:00Z') : v; c.border = box; c.alignment = { vertical: 'top', wrapText: true, horizontal: v && v.tgl ? 'left' : undefined }; if (v && v.tgl) c.numFmt = '[$-421]d mmm yyyy'; else if (k && k[2] && typeof v === 'number') c.numFmt = k[2]; if (s.total && i === s.baris.length) c.font = { bold: true }; }); });
        if (s.baris.length) ws.autoFilter = { from: { row: H, column: 1 }, to: { row: H + s.baris.length, column: s.kolom.length } };
      });
      G.download(new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), file + '.xlsx', 'Excel diunduh');
    } catch (e) { G.toast('Excel gagal dibuat. ' + e.message, true); } finally { G.loading(false); }
  };
})(typeof self !== 'undefined' ? self : this);
