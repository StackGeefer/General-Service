/*
 * Cetak: dua PDF reservasi tatap muka dan export Excel.
 *  - Form Permohonan  : susunan mengikuti lampiran SE rapat tatap muka (Rev02-15012025), isi konsumsi = hasil konversi (Blanko).
 *  - Permintaan Konsumsi : susunan mengikuti "Formulir Permintaan Konsumsi" Rantau Field, isi konsumsi = pesanan riil.
 */
(function (root) {
  'use strict';
  var G = root.GS, logoP;
  async function JsPDF() { await G.script('vendor/jspdf.umd.min.js'); return root.jspdf.jsPDF; }
  function logo() {
    return logoP || (logoP = new Promise(function (resolve, reject) {
      var i = new Image(); i.onload = function () { var c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d').drawImage(i, 0, 0); resolve({ d: c.toDataURL('image/png'), r: i.width / i.height }); };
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
    var p = r.proses && r.proses.nama ? m.proses || r.proses : m.proses || {}; ttd(d, 594, bot + 18, 206, 'Disetujui oleh,', '', p.nama, p.jab);
    d.setFontSize(7.8); y = bot + 128;
    ['- Permintaan bulanan (air mineral, teh/kopi) agar disampaikan setiap bulan.', '- Form permintaan konsumsi ditandatangani oleh Asman Fungsi.', '- Form yang sudah diisi disampaikan ke fungsi SCM cq. GS.'].forEach(function (s, i) { d.text(s, L + 6, y + i * 10.5); });
    return d;
  }
  function namaFile(p, r) { return t(p + (r.no ? ' ' + r.no : '') + ' ' + r.tgl + ' ' + r.judul).replace(/\s+/g, ' ').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 110).trim() + '.pdf'; }
  G.pdf = async function (jenis, r) {
    G.loading('Menyiapkan PDF…');
    try {
      var d = jenis === 'konsumsi' ? await konsumsi(r) : await permohonan(r);
      G.download(d.output('blob'), namaFile(jenis === 'konsumsi' ? 'Permintaan Konsumsi' : 'Form Reservasi', r));
      G.toast('PDF diunduh'); return true;
    } catch (e) { G.toast('PDF gagal dibuat. ' + e.message, true); return false; } finally { G.loading(false); }
  };

  // ---------- Excel ----------
  // sheets: [{ nama, judul, kolom: [[judul, lebar]], baris: [[...]] }]
  G.excel = async function (file, sheets) {
    G.loading('Menyiapkan Excel…');
    try {
      await G.script('vendor/exceljs.min.js');
      var wb = new root.ExcelJS.Workbook(), line = { style: 'thin', color: { argb: 'FFBFC8D4' } }, box = { top: line, left: line, bottom: line, right: line };
      sheets.forEach(function (s) {
        var ws = wb.addWorksheet(s.nama.slice(0, 31), { views: [{ state: 'frozen', ySplit: 3 }], pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
        ws.getCell('A1').value = s.judul; ws.getCell('A1').font = { bold: true, size: 13 };
        s.kolom.forEach(function (k, i) { ws.getColumn(i + 1).width = k[1]; var c = ws.getCell(3, i + 1); c.value = k[0]; c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0A5CC2' } }; c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }; c.border = box; });
        s.baris.forEach(function (r, i) { r.forEach(function (v, j) { var c = ws.getCell(4 + i, j + 1); c.value = v === '' || v == null ? null : v; c.border = box; c.alignment = { vertical: 'top', wrapText: true }; }); });
        if (s.baris.length) ws.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3 + s.baris.length, column: s.kolom.length } };
      });
      G.download(new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), file + '.xlsx');
      G.toast('Excel diunduh');
    } catch (e) { G.toast('Excel gagal dibuat. ' + e.message, true); } finally { G.loading(false); }
  };
})(typeof self !== 'undefined' ? self : this);
