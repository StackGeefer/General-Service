/*
 * Reservasi Tatap Muka. Satu reservasi menyimpan dua daftar konsumsi yang selalu berdampingan:
 *  - riil   : pesanan sebenarnya (dimsum, sandwich, kopi ...) -> PDF Permintaan Konsumsi
 *  - blanko : hasil konversi ke paket kontrak (Snack Box, Paket Makan ...) -> PDF Form Permohonan
 */
(function (root) {
  'use strict';
  var G = root.GS, esc = G.esc, $ = G.$;
  var KAT = [['Snack Box', 'Box'], ['Paket Makan Box', 'Box'], ['Paket Makan Prasmanan', 'Paket'], ['Paket Buah - Porsi Regular', 'Paket'], ['Paket Buah - Porsi VIP', 'Paket']];
  var WAKTU = ['', 'Pagi', 'Siang', 'Sore', 'Malam'];
  var R = { f: null, edit: null, th: '', flt: { bln: '', fungsi: '', st: '', q: '' }, lim: 60 };

  function set() { return (DB.peek('master') || {}).rapat || {}; }
  function menu() { return ((DB.peek('master') || {}).menu || []).filter(function (m) { return m.aktif !== false; }); }
  function menuOf(n) { return menu().filter(function (m) { return m.n.toLowerCase() === String(n).toLowerCase(); })[0]; }
  // Satuan yang bisa dipilih untuk satu menu, ditulis "Duzz/Botol" di Pengaturan. Yang pertama bawaannya
  function satuanMenu(n) { var m = menuOf(n); return m ? String(m.s || '').split('/').map(function (s) { return s.trim(); }).filter(Boolean) : []; }
  function satuan(k) { return (KAT.filter(function (x) { return x[0] === k; })[0] || ['', 'Paket'])[1]; }
  function th(t) { return 'rapat-' + t.slice(0, 4); }
  // File tempat data tersimpan. Data lama tanpa tanggal rapat tetap berada di file tahun yang sedang dibuka.
  function fileOf(r) { return r.tgl ? th(r.tgl) : R.th; }
  function semua(t) { return DB.peek(t || R.th) || []; }
  // Tahun lalu sampai tahun depan, supaya rapat Januari yang diajukan Desember tetap muncul di kedua sisi pergantian tahun
  function dekat() { var y = +G.today().slice(0, 4); return [y - 1, y, y + 1].map(function (n) { return 'rapat-' + n; }); }
  function muat() { return Promise.all(dekat().map(function (n) { return DB.get(n); })); }
  function terdekat() { return dekat().reduce(function (a, n) { return a.concat(semua(n)); }, []); }
  function namaBlanko(b) { return b.k + (b.w ? ' ' + b.w : ''); }
  function menit(s) { var p = String(s).split(':'); return +p[0] * 60 + +p[1]; }
  function durasi(r) { if (!r.jam1 || !r.jam2) return 0; var m = menit(r.jam2) - menit(r.jam1); return (m < 0 ? m + 1440 : m) / 60; }
  function txtRiil(r) { return r.riil.map(function (x) { return x.n + ' ' + G.nf(x.q) + ' ' + x.s; }).join(', '); }
  function txtBlanko(r) { return r.blanko.map(function (b) { return namaBlanko(b) + ' ' + G.nf(b.q) + ' ' + b.s; }).join(', '); }

  // ---------- Konversi harga riil ke paket kontrak ----------
  // Harga tetap per paket yang berlaku di bulan rapatnya. b kosong = bulan ini
  function pagu(k, b) { return +(G.atur('rapat', b).pagu || {})[k] || 0; }
  function bulan(r) { return (r.tgl || '').slice(0, 7); }
  /*
   * Fee (%) ditambahkan ke harga satuan sebelum dikonversi, jadi harga per paket sudah termasuk fee.
   * Bawaannya dari Pengaturan, atau dari reservasi terakhir bila Pengaturan belum diisi. null = belum pernah diisi.
   * Persennya ikut tersimpan di reservasi. Reservasi lama tidak punya fee, jadi hitungannya tidak berubah.
   */
  function feeBawaan(b) {
    var s = G.atur('rapat', b).fee, t = ''; if (s != null && s !== '') return +s; s = null;
    terdekat().forEach(function (r) { if (r.fee != null && (r.at || '') >= t) { s = +r.fee; t = r.at || ''; } }); return s;
  }
  // fee null = ikut bawaan bulan rapatnya, angka = diisi sendiri di form
  function feeOf(f) { return !f || f.fee === undefined ? 0 : f.fee === null ? feeBawaan(bulan(f)) : +f.fee; }
  function rp(n) { return 'Rp' + new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(n || 0); }
  // "36.000", "36000", "36k", "36rb", dan "22,5rb" dibaca sebagai rupiah
  function uang(s) {
    var m = String(s).trim().toLowerCase().match(/^(?:rp\.?\s*)?([\d.,]+)\s*(k|rb|ribu)?$/); if (!m) return '';
    return Math.round(m[2] ? parseFloat(m[1].replace(',', '.')) * 1000 : +m[1].replace(/,\d{1,2}$/, '').replace(/\D/g, '')) || '';
  }
  /*
   * Jatah konsumsi menurut matriks SE (butir 4), dari jam mulai dan jam selesai:
   *  - di bawah 3 jam : tidak ada.
   *  - 3 jam ke atas  : makanan ringan. Kalau rapatnya melewati istirahat siang sampai lewat pukul 13.00 (mis. 10.00 - 14.00), makanan utama.
   *  - 7 jam ke atas  : makanan ringan dan makanan utama.
   */
  function jatah(f) {
    var d = durasi(f), a = d && menit(f.jam1) / 60, siang = d >= 3 && d < 7 && a <= 12 && a + d > 13;
    return { d: d, ringan: d >= 3 && !siang, utama: d >= 7 || siang };
  }
  // Pilihan konversi untuk seluruh pesanan. auto = mengikuti jatah di atas
  var KONV = [['auto', 'Otomatis dari jam rapat'], ['snack', 'Snack (Snack Box)'], ['makan', 'Makan siang (Paket Makan Box)'], ['pras', 'Makan siang (Prasmanan)'], ['buah', 'Paket Buah - Porsi Regular'], ['vip', 'Paket Buah - Porsi VIP'], ['menu', 'Campuran, menurut jenis pesanan']];
  var KE = { snack: 'Snack Box', makan: 'Paket Makan Box', pras: 'Paket Makan Prasmanan', buah: 'Paket Buah - Porsi Regular', vip: 'Paket Buah - Porsi VIP' };
  // Cara konversi yang berlaku. Reservasi lama tidak punya konv, jadi tetap menurut jenis pesanannya. '' = jam belum diisi
  function cara(f) { if (!f || !f.konv) return 'menu'; if (f.konv !== 'auto') return f.konv; var j = jatah(f); return !j.d ? '' : j.utama ? 'makan' : j.ringan ? 'snack' : 'menu'; }
  function paketMenu(x) { var m = menuOf(x.n); return m ? m.ke || '' : x.g === 'Perlengkapan' ? '' : 'Snack Box'; }
  // Paket tujuan: pilihan per pesanan (kx), lalu cara konversinya, lalu pengaturan menu. Buah tetap Paket Buah saat dikonversi ke snack
  function paketOf(x, c) {
    if (x.kx && x.ke != null) return x.ke;
    if (KE[c]) { var k = paketMenu(x); return x.g === 'Perlengkapan' || !k || (c === 'snack' && /^Paket Buah/.test(k)) ? k : KE[c]; }
    return x.ke != null ? x.ke : paketMenu(x);
  }
  /*
   * Harga paket tetap menurut kontrak, jadi yang dihitung hanya jumlah paketnya:
   *   nilai  = harga riil x jumlah, ditambah fee
   *   jumlah = nilai semua pesanan di paket itu dibagi harga paket, dibulatkan ke atas
   * Nilai Blanko tidak pernah kurang dari nilai pesanan. Selisihnya ditampilkan sebagai "Lebih".
   */
  function hitung(x, b, c, fee) {
    var k = paketOf(x, c);
    if (!k) return { k: '', st: 'tidak' };
    if (!(x.h > 0)) return { k: k, st: 'harga' };
    if (!pagu(k, b)) return { k: k, st: 'pagu' };
    return { k: k, st: 'ok', v: Math.round(x.q * x.h * (100 + (fee || 0))) / 100 };
  }
  // 1e-6: supaya hasil bagi yang pas tidak bertambah satu paket karena pembulatan komputer
  function naik(n) { return Math.ceil(n - 1e-6); }
  // blanko: jumlah per paket + waktu; rinci: hasil tiap pesanan; total: nilai semua pesanan yang dikonversi. f = reservasinya, untuk jam, cara konversi, dan fee
  function konversi(riil, b, f) {
    var o = {}, urut = [], rinci = [], total = 0, cr = cara(f), fee = feeOf(f);
    riil.forEach(function (x, i) {
      if (!x.n || !x.q) return;
      var c = cr || x.kx ? hitung(x, b, cr, fee) : { k: '', st: 'jam' }; rinci.push(Object.assign({ i: i, x: x }, c)); if (c.st !== 'ok') return;
      // Satu rapat cukup satu baris makan siang, apa pun waktu tiap pesanannya
      var w = /^Paket Buah/.test(c.k) ? '' : !x.kx && (cr === 'makan' || cr === 'pras') ? (x.w === 'Malam' ? 'Malam' : 'Siang') : x.w || '', k = c.k + '|' + w;
      if (!o[k]) { o[k] = { k: c.k, w: w, v: 0 }; urut.push(k); }
      o[k].v += c.v; total += c.v;
    });
    return { blanko: urut.map(function (k) { var z = o[k]; return { k: z.k, w: z.w, q: naik(z.v / pagu(z.k, b)), s: satuan(z.k) }; }), rinci: rinci, total: total };
  }

  // ---------- Simulasi: nilai pesanan dibagi ke beberapa paket ----------
  function jumlahkan(p, q) { return p.reduce(function (s, h, i) { return s + h * q[i]; }, 0); }
  // Terbagi rata: jumlah tiap paket hampir sama. Dari semua susunan di sekitarnya dipilih yang lebihnya paling kecil, minimal satu tiap paket
  function rata(p, v) {
    var n = Math.max(0, Math.floor(v / jumlahkan(p, p.map(function () { return 1; })) + 1e-9)), d = p.length > 5 ? 0 : Math.min(3, Math.floor(n / 10)), best = null;
    (function coba(q) {
      if (q.length < p.length) { for (var i = Math.max(1, n - d); i <= n + d + 1; i++) coba(q.concat(i)); return; }
      var l = jumlahkan(p, q) - v, j = Math.max.apply(0, q) - Math.min.apply(0, q); if (l < -0.01) return;
      if (!best || l < best.l - 0.01 || (l < best.l + 0.01 && j < best.j)) best = { q: q, l: l, j: j };
    })([]);
    return best.q;
  }
  // Susunan yang ditawarkan untuk paket di Blanko. Paket pertama dianggap paket utama
  function simulasi(f) {
    var b = bulan(f), v = konversi(f.riil, b, f).total, p = f.blanko.map(function (x) { return pagu(x.k, b); }), l = [], n = +f.peserta || 0;
    if (!v || !p.length || p.some(function (h) { return !h; })) return [];
    function usul(id, nama, q) { if (!l.some(function (z) { return z.q.join() === q.join(); })) l.push({ id: id, nama: nama, q: q, lebih: jumlahkan(p, q) - v }); }
    if (p.length === 1) { usul('rata', 'Satu paket', [naik(v / p[0])]); return l; }
    usul('rata', 'Terbagi rata', rata(p, v));
    var sisa = p.slice(1), min = jumlahkan(sisa, sisa.map(function () { return 1; })), nama = f.blanko[0].k;
    // Paket utama sesuai jumlah peserta, sisanya ke paket lain
    if (n && n * p[0] + min <= v) usul('peserta', nama + ' sesuai peserta', [n].concat(rata(sisa, v - n * p[0])));
    // Paket utama sebanyak mungkin, paket lain hanya untuk menutup sisanya
    for (var m = Math.floor((v - min) / p[0]), best = null, i = Math.max(1, m - 2); i <= Math.max(1, m + 1); i++) {
      var q = [i].concat(v - i * p[0] > min ? rata(sisa, v - i * p[0]) : sisa.map(function () { return 1; })), z = jumlahkan(p, q) - v;
      if (z > -0.01 && (!best || z < best.z)) best = { q: q, z: z };
    }
    if (best) usul('utama', 'Utamakan ' + nama, best.q);
    return l;
  }
  // Jumlah di Blanko mengikuti susunan yang dipilih (f.sim), dan ikut berubah saat pesanannya berubah
  function terapkan(f) {
    var l = f.sim ? simulasi(f) : [], s = l.filter(function (z) { return z.id === f.sim; })[0] || l[0];
    if (s) f.blanko.forEach(function (x, i) { x.q = s.q[i]; });
    return l;
  }
  function isiBlanko(f) { if (!f.auto) terapkan(f); else f.blanko = konversi(f.riil, bulan(f), f).blanko; }

  // Nilai Blanko dibanding nilai pesanan. null = belum ada pesanan yang bisa dihitung
  function banding(r) {
    var b = bulan(r), v = konversi(r.riil, b, r).total, n = r.blanko.reduce(function (s, x) { return s + (+x.q || 0) * pagu(x.k, b); }, 0);
    return v ? { riil: v, blanko: n, lebih: Math.round(n - v) } : null;
  }
  function selisih(l) { return l < 0 ? 'Kurang ' + rp(-l) : l ? 'Lebih ' + rp(l) : 'Pas'; }
  function ringkas(r) {
    var z = banding(r), b = bulan(r), fee = feeOf(r); if (!z) return '';
    return '<ul class="lst ringkas">' + r.blanko.filter(function (x) { return x.k && +x.q; }).map(function (x) { return '<li><span>' + esc(namaBlanko(x)) + '<br><span class="small muted">' + G.nf(x.q) + ' x ' + rp(pagu(x.k, b)) + '</span></span><b>' + rp(x.q * pagu(x.k, b)) + '</b></li>'; }).join('') +
      '<li><span>Nilai Blanko</span><b>' + rp(z.blanko) + '</b></li><li><span>Pesanan riil' + (fee ? ' + fee ' + G.nf(fee) + '%' : '') + '</span><b>' + rp(z.riil) + '</b></li></ul><div class="note ' + (z.lebih < 0 ? 'warn' : 'ok') + '"><b>' + selisih(z.lebih) + '</b>' + (z.lebih < 0 ? ' dari pesanan riil. Tambah paketnya atau tekan Simulasikan.' : z.lebih ? ' dari pesanan riil.' : ', sama dengan pesanan riil.') + '</div>';
  }
  function hargaLalu(n, s) {
    var h = '', t = ''; terdekat().forEach(function (r) { r.riil.forEach(function (x) { if (x.h && x.n.toLowerCase() === n.toLowerCase() && x.s === s && (r.at || '') >= t) { h = x.h; t = r.at || ''; } }); });
    return h;
  }

  // Rapat lain di ruang dan jam yang sama. Ruang bawaan dari Pengaturan berarti ruangnya belum ditentukan
  function bentrok(f) {
    var n = G.norm(f.ruang), z = f.tgl2 || f.tgl; if (!f.tgl || !n || n === G.norm(set().ruang)) return [];
    return terdekat().filter(function (r) {
      return r.id !== R.edit && r.status !== 'Batal' && r.tgl && G.norm(r.ruang) === n && r.tgl <= z && (r.tgl2 || r.tgl) >= f.tgl && (!f.jam1 || !f.jam2 || !r.jam1 || !r.jam2 || (f.jam1 < r.jam2 && r.jam1 < f.jam2));
    });
  }
  // Ketentuan SE rapat tatap muka: hanya mengingatkan, tidak memblokir.
  function aturan(f) {
    var w = [], ok = [], h = f.tgl && f.tglMinta ? G.diffDays(f.tglMinta, f.tgl) : null, j = jatah(f), d = j.d;
    if (h !== null) { if (h < 0) w.push('Tanggal rapat lebih dulu dari tanggal permintaan.'); else if (h < 2) w.push('Permintaan H-' + h + '. Batas mendesak di SE adalah H-2.'); else if (h < 5) w.push('Permintaan H-' + h + '. Normalnya H-5.'); else ok.push('Permintaan H-' + h + ', sesuai SE.'); }
    bentrok(f).slice(0, 2).forEach(function (r) { w.push(r.ruang + ' sudah dipakai "' + r.judul + '", ' + G.fmtShort(r.tgl) + (r.jam1 ? ' pukul ' + pukul(r) : '') + '.'); });
    var ringan = f.blanko.some(function (b) { return /Snack|Buah/.test(b.k) && b.q; }), utama = f.blanko.some(function (b) { return /Makan/.test(b.k) && b.q; });
    if (d) {
      if (d < 3) { if (ringan || utama) w.push('Durasi ' + G.nf(d) + ' jam. SE tidak menyediakan konsumsi untuk rapat di bawah 3 jam.'); }
      else if (d >= 7) ok.push('Durasi ' + G.nf(d) + ' jam: makanan ringan dan makanan utama.');
      else if (j.utama) ok.push('Durasi ' + G.nf(d) + ' jam melewati makan siang: makanan utama.');
      else { ok.push('Durasi ' + G.nf(d) + ' jam: makanan ringan.'); if (utama) w.push('Jam rapat ini hanya mendapat makanan ringan menurut SE.'); }
    }
    return (w.length ? '<div class="note warn"><ul>' + w.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>' : '') + (ok.length ? '<div class="note ok"><ul>' + ok.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>' : '') || '<p class="muted small" style="margin:0">Isi tanggal dan jam rapat untuk memeriksa ketentuan SE.</p>';
  }

  // ---------- Teks Copy ----------
  // Tanpa harga, supaya aman diteruskan ke penyedia konsumsi dan petugas ruangan
  function pukul(r) { return r.jam1 ? r.jam1.replace(':', '.') + (r.jam2 ? ' - ' + r.jam2.replace(':', '.') : '') : ''; }
  function teks(r) {
    var p = r.riil.map(function (x) { return ' - ' + x.n + (x.ket ? ' ' + x.ket : '') + ', ' + G.nf(x.q) + ' ' + x.s + (x.w ? ' (' + x.w + ')' : ''); }), fs = [r.infocus ? 'Infocus & Screen' : '', r.vip ? 'VIP Arrangement' : '', r.lain].filter(Boolean).join(', ');
    return 'Reservasi Tatap Muka' + (r.no ? ' No. ' + r.no : '') + '\nTgl ' + G.dmy(r.tgl) + (r.tgl2 ? ' sd ' + G.dmy(r.tgl2) : '') + (r.jam1 ? ' Pukul ' + pukul(r) + ' wib' : '') + '\n\n' +
      [['Kegiatan', r.judul], ['Ruang', [r.ruang, r.layout].filter(Boolean).join(', ')], ['Peserta', G.jmlOrang(r.peserta)], ['Pemohon', r.pemohon + (r.fungsi ? ' (' + r.fungsi + ')' : '')], ['Fasilitas', fs], ['Catatan', r.catatan]].filter(function (a) { return a[1]; }).map(function (a) { return a[0] + ' : ' + a[1]; }).join('\n') +
      (p.length ? '\n\nPesanan :\n' + p.join('\n') : '');
  }

  // ---------- Form ----------
  function kosongRiil(g) { return { g: g || 'Makan', n: '', q: '', s: '', w: '', h: '' }; }
  function baru() { var s = set(); return { tglMinta: G.today(), tgl: '', tgl2: '', jam1: '', jam2: '', fungsi: '', pemohon: '', manual: false, jabatan: '', dari: '', kepada: s.kepada || '', perihal: s.perihal || '', judul: '', peserta: '', ruang: s.ruang || '', layout: s.layout || 'Round Table', infocus: false, vip: false, lain: '', cc: s.cc || '', gl: s.gl || '', wbs: '', kota: s.kota || 'Rantau', catatan: '', nomorKons: '', riil: [kosongRiil()], blanko: [], auto: true, konv: 'auto', sim: '', fee: null, setuju: { nama: '', jab: '' }, proses: Object.assign({}, s.proses) }; }
  function baca() {
    var f = R.f;
    ['tglMinta', 'tgl', 'tgl2', 'jam1', 'jam2', 'jabatan', 'dari', 'judul', 'peserta', 'ruang', 'layout', 'infocus', 'vip', 'lain', 'cc', 'gl', 'wbs', 'catatan', 'nomorKons', 'kepada', 'perihal'].forEach(function (k) { if ($('#r_' + k)) f[k] = G.val('r_' + k); });
    if (f.manual && $('#r_pemohonm')) f.pemohon = G.val('r_pemohonm');
    if ($('#r_setuju')) f.setuju = { nama: G.val('r_setuju'), jab: G.val('r_setujuj') };
    if ($('#r_proses')) f.proses = { nama: G.val('r_proses'), jab: G.val('r_prosesj') };
    G.$$('[data-ri]').forEach(function (tr) { var x = f.riil[+tr.getAttribute('data-ri')]; if (!x) return; G.$$('[data-k]', tr).forEach(function (e) { var k = e.getAttribute('data-k'); x[k] = k === 'q' ? +e.value || '' : k === 'h' ? uang(e.value) : e.value.trim(); }); });
    G.$$('[data-bi]').forEach(function (tr) { var x = f.blanko[+tr.getAttribute('data-bi')]; if (!x) return; G.$$('[data-k]', tr).forEach(function (e) { var k = e.getAttribute('data-k'); x[k] = k === 'q' ? +e.value || '' : e.value; }); x.s = satuan(x.k); });
    isiBlanko(f);
    return f;
  }
  function cellSel(k, opts, cur, chg, label) { return '<select class="select sm" data-k="' + k + '" data-chg="' + chg + '" aria-label="' + label + '">' + G.opts(opts, cur) + '</select>'; }
  // Seberapa sering tiap pesanan dipakai di reservasi yang sudah ada, beserta isian terakhirnya
  function kebiasaan() { var o = {}; terdekat().forEach(function (r) { r.riil.forEach(function (x) { var k = String(x.n).toLowerCase(), z = o[k] = o[k] || { n: 0, t: '', x: x }; z.n++; if ((r.at || '') >= z.t) { z.t = r.at || ''; z.x = x; } }); }); return o; }
  /*
   * Menu yang cocok dengan jam rapatnya: makanan ringan, makanan utama, atau keduanya mengikuti jatah(), ditambah minuman.
   * Yang paling sering dipesan didahulukan, dan yang sudah ada di pesanan tidak ditawarkan lagi.
   */
  function saran(f) {
    var j = jatah(f), a = j.d && menit(f.jam1) / 60, z = a + j.d, o = kebiasaan(), ada = {}; if (!j.ringan && !j.utama) return [];
    f.riil.forEach(function (x) { ada[String(x.n).toLowerCase()] = 1; });
    var l = menu().filter(function (m) { return !ada[m.n.toLowerCase()] && (!/sarapan/i.test(m.n) || a < 8) && (!/malam/i.test(m.n) || z > 18) && (!/siang/i.test(m.n) || a < 13); }).sort(function (p, q) { function k(m) { return (o[m.n.toLowerCase()] || { n: 0 }).n; } return k(q) - k(p); });
    function utama(m) { return /^Paket Makan/.test(m.ke); }
    return [['Makanan utama', j.utama && l.filter(function (m) { return m.g === 'Makan' && utama(m); })], ['Makanan ringan', j.ringan && l.filter(function (m) { return m.g === 'Makan' && !utama(m); })], ['Minuman', l.filter(function (m) { return m.g === 'Minum'; })]].filter(function (g) { return g[1] && g[1].length; });
  }
  function hSaran(f) {
    var d = durasi(f), l = saran(f), n = 0, MAX = 6;
    return '<div id="rSaran" class="saran">' + (!d ? '<p class="muted small">Isi jam mulai dan jam selesai untuk melihat rekomendasi menu yang cocok.</p>' : !l.length ? '<p class="muted small">Rapat ' + G.nf(d) + ' jam tidak mendapat konsumsi menurut SE. Kalau tetap perlu, tulis pesanannya di bawah.</p>' :
      '<h5>Rekomendasi untuk rapat ' + G.nf(d) + ' jam</h5>' + l.map(function (g) { n = Math.max(n, g[1].length); return '<div class="saran-b"><span class="small muted">' + g[0] + '</span><div class="fleet-acts">' + g[1].slice(0, R.semuaMenu ? 99 : MAX).map(function (m) { return G.btn('+ ' + esc(m.n), 'rapat.pilih', { cls: 'sm', v: m.id }); }).join('') + '</div></div>'; }).join('') +
      (n > MAX ? G.btn(R.semuaMenu ? 'Tampilkan sebagian' : 'Tampilkan semua menu', 'rapat.saranSemua', { cls: 'sm' }) : '')) + '</div>';
  }
  // Menu dengan beberapa satuan memakai pilihan, yang lain diketik
  function selSatuan(x) {
    var l = satuanMenu(x.n); if (l.length > 1) return cellSel('s', x.s && l.indexOf(x.s) < 0 ? l.concat(x.s) : l, x.s, 'rapat.riilSat', 'Satuan');
    return '<input class="input sm sat" data-k="s" data-chg="rapat.riil" list="ml_sat" value="' + esc(x.s) + '" placeholder="Satuan" aria-label="Satuan" autocomplete="off">';
  }
  function tabelRiil(f) {
    var ed = ['Makan', 'Minum', 'Perlengkapan'], o = kebiasaan(), lm = Object.keys(o).filter(function (k) { return k && !menuOf(k); }).map(function (k) { return o[k].x; });
    return '<div id="rRiil">' + f.riil.map(function (x, i) {
      return '<div class="item-row" data-ri="' + i + '">' + cellSel('g', ed, x.g, 'rapat.riil', 'Jenis') + '<input class="input sm" data-k="n" data-chg="rapat.riilNama"' + (x.bebas ? '' : ' list="ml_' + x.g + '"') + ' value="' + esc(x.n) + '" placeholder="' + (x.bebas ? 'Ketik nama pesanan' : 'Pilih atau ketik pesanan') + '" aria-label="Nama pesanan" autocomplete="off">' +
        cellSel('w', WAKTU.map(function (w) { return [w, w || 'Waktu']; }), x.w, 'rapat.riil', 'Waktu') + '<input class="input sm num" data-k="q" data-chg="rapat.riil" data-inp="rapat.ketik" type="number" min="0" inputmode="numeric" value="' + esc(x.q) + '" placeholder="Qty" aria-label="Jumlah">' + selSatuan(x) +
        '<input class="input sm num" data-k="h" data-chg="rapat.harga" data-inp="rapat.ketik" inputmode="numeric" value="' + (x.h ? G.nf(x.h) : '') + '" placeholder="Harga satuan" aria-label="Harga satuan (Rp)" autocomplete="off">' +
        '<button type="button" class="icon-btn" data-act="rapat.riilHapus" data-v="' + i + '" aria-label="Hapus baris">×</button></div>';
    }).join('') + ed.map(function (g) { return '<datalist id="ml_' + g + '">' + menu().slice().sort(function (a, b) { return (b.g === g) - (a.g === g); }).concat(lm).map(function (m) { return '<option value="' + esc(m.n) + '">'; }).join('') + '</datalist>'; }).join('') + '<datalist id="ml_sat">' + G.uniq(menu().reduce(function (a, m) { return a.concat(satuanMenu(m.n)); }, [])).sort().map(function (s) { return '<option value="' + esc(s) + '">'; }).join('') + '</datalist>' +
      '<div class="fleet-acts">' + G.btn('+ Pilih dari menu', 'rapat.riilTambah', { cls: 'sm' }) + G.btn('+ Tambahan, ketik sendiri', 'rapat.riilTambah', { cls: 'sm', v: 'bebas' }) + '</div></div>';
  }
  // Kenapa pesanannya masuk ke paket itu
  function alasan(f) {
    var c = cara(f), j = jatah(f), t = 'Rapat ' + G.nf(j.d) + ' jam: ';
    if (!c) return 'Isi jam mulai dan jam selesai dulu.';
    if (f.konv !== 'auto') return KE[c] ? 'Semua pesanan masuk ' + KE[c] + '.' : 'Tiap pesanan masuk paket menurut pengaturan menunya.';
    return t + (c === 'makan' ? 'dapat makan siang, jadi semua masuk Paket Makan Box.' : c === 'snack' ? 'dapat snack, jadi masuk Snack Box.' : 'di bawah 3 jam, SE tidak menyediakan konsumsi. Dihitung menurut jenis pesanan.');
  }
  function tabelBlanko(f) {
    var fe = feeOf(f), fb = feeBawaan(bulan(f)), sm = terapkan(f), c = konversi(f.riil, bulan(f), f), ke = [['', 'Tidak dikonversi']].concat(KAT.map(function (k) { return k[0]; }));
    return '<div id="rBlanko"><div class="konv">' + G.fld('Konversi ke', G.sel('r_konv', KONV, f.konv || 'menu', 'rapat.konv')) + G.fld('Fee (%)', G.inp('r_fee', fe == null ? '' : G.nf(fe), { mode: 'decimal', chg: 'rapat.fee' })) + '<p class="small muted">' + esc(alasan(f)) + (fe == null ? ' <span class="kurang">Isi fee dulu.</span>' : fe ? ' Harga riil ditambah fee ' + G.nf(fe) + '% sebelum dikonversi.' : ' Belum ditambah fee.') + (f.fee !== null && fb != null && fb !== fe ? ' Fee di Pengaturan ' + G.nf(fb) + '%. ' + G.btn('Pakai ' + G.nf(fb) + '%', 'rapat.feeBawaan', { cls: 'sm' }) : '') + '</p></div>' + (c.rinci.length ? '<div class="rinci">' + c.rinci.map(function (r) {
      return '<div class="rinci-row"><span><b>' + esc(r.x.n) + '</b><br><span class="small muted">' + esc(G.nf(r.x.q) + ' ' + r.x.s + (r.x.h ? ' x ' + rp(r.x.h) + (fe ? ' + fee' : '') : '')) + '</span></span><select class="select sm" data-chg="rapat.ke" data-v="' + r.i + '" aria-label="Paket untuk ' + esc(r.x.n) + '">' + G.opts(ke, r.k) + '</select><span class="hsl">' +
        ({ ok: '<b>' + rp(r.v) + '</b>' + (fe ? '<br><span class="small muted">termasuk fee</span>' : ''), jam: '<span class="small kurang">Isi jam rapat</span>', harga: '<span class="small kurang">Isi harga satuan</span>', pagu: '<span class="small kurang">Harga paket belum diatur</span>', tidak: '<span class="small muted">-</span>' })[r.st] + '</span></div>';
    }).join('') + '</div>' : '') + (f.blanko.length ? f.blanko.map(function (b, i) {
      return '<div class="item-row bl" data-bi="' + i + '">' + cellSel('k', KAT.map(function (k) { return k[0]; }), b.k, 'rapat.blk', 'Paket') + cellSel('w', WAKTU.map(function (w) { return [w, w || 'Waktu']; }), b.w, 'rapat.blk', 'Waktu') + '<input class="input sm num" data-k="q" data-chg="rapat.blk" type="number" min="0" inputmode="numeric" value="' + esc(b.q) + '" aria-label="Jumlah"><span class="muted small sat">' + esc(b.s) + '</span><button type="button" class="icon-btn" data-act="rapat.blkHapus" data-v="' + i + '" aria-label="Hapus baris">×</button></div>';
    }).join('') : '<p class="muted small">Terisi otomatis setelah pesanan dan harga satuan diisi.</p>') +
      '<div class="tambah"><span class="small muted">Tambah paket, langsung dibagi</span><div class="fleet-acts">' + KAT.map(function (k) { return G.btn('+ ' + esc(k[0].replace('Paket Makan ', 'Makan ').replace('Paket Buah - Porsi', 'Buah')), 'rapat.blkTambah', { cls: 'sm', v: k[0] }); }).join('') + '</div></div>' +
      (sm.length > 1 ? '<div class="sim" role="group" aria-label="Pilihan pembagian">' + sm.map(function (z, i) { var on = z.id === f.sim || (!i && !sm.some(function (y) { return y.id === f.sim; })); return '<button type="button" class="sim-o" data-act="rapat.simPilih" data-v="' + z.id + '" aria-pressed="' + on + '"><span><b>' + esc(z.nama) + '</b><br><span class="small">' + esc(z.q.map(function (q, j) { return G.nf(q) + ' ' + f.blanko[j].k; }).join(' + ')) + '</span></span><b>' + selisih(Math.round(z.lebih)) + '</b></button>'; }).join('') + '</div>' : '') +
      ringkas(f) +
      '<div class="toolbar">' + G.btn('Simulasikan', 'rapat.simulasi', { cls: 'sm primary', dis: !f.blanko.length }) + (f.auto ? '<span class="small muted">Dihitung otomatis</span>' : G.btn('Kembali ke otomatis', 'rapat.auto', { cls: 'sm' }) + '<span class="small muted">' + (f.sim ? 'Dibagi lewat simulasi' : 'Jumlah diubah manual') + '</span>') + '</div></div>';
  }
  // Data lama dari Excel tidak punya jam, jadi boleh tetap kosong saat diubah
  function wajibJam() { return !(R.edit && !(cari(R.edit) || {}).jam1); }
  function form() {
    var f = R.f, jam = wajibJam() ? 'required' : '';
    return '<form id="rapatForm" data-sub="rapat.simpan"><div class="card card-pad"><h4 class="section-title">' + (R.edit ? 'Ubah reservasi ' + (f.no ? 'No. ' + f.no : '') : 'Permohonan') + '</h4><div class="fleet-form">' +
      G.fld('Tanggal permintaan', G.inp('r_tglMinta', f.tglMinta, { type: 'date', chg: 'rapat.ubah', attr: 'required' })) + G.fld('Fungsi pemohon', G.sel('r_fungsi', [['', 'Pilih fungsi…']].concat(G.fungsiList([f.fungsi])), f.fungsi, 'rapat.fungsi')) +
      G.fld('Diajukan oleh', f.manual ? '<span class="combo">' + G.inp('r_pemohonm', f.pemohon, { ph: 'Ketik nama', chg: 'rapat.ubah' }) + G.btn('Pilih dari daftar', 'rapat.daftar', { cls: 'sm' }) + '</span>' : G.sel('r_pemohon', G.userOpts(f.fungsi), f.pemohon, 'rapat.pemohon')) +
      G.fld('Jabatan', G.inp('r_jabatan', f.jabatan, { chg: 'rapat.jabatan' })) +
      G.fld('Judul kegiatan', G.inp('r_judul', f.judul, { attr: 'required', chg: 'rapat.ubah' }), 'wide') +
      G.fld('Tanggal rapat', G.inp('r_tgl', f.tgl, { type: 'date', chg: 'rapat.ubah', attr: 'required' })) + G.fld('Sampai tanggal', G.inp('r_tgl2', f.tgl2, { type: 'date', chg: 'rapat.ubah' }), '', 'Kosongkan bila satu hari') +
      G.fld('Jam mulai', G.inp('r_jam1', f.jam1, { type: 'time', chg: 'rapat.ubah', attr: jam })) + G.fld('Jam selesai', G.inp('r_jam2', f.jam2, { type: 'time', chg: 'rapat.ubah', attr: jam }), '', 'Menentukan snack atau makan siang') +
      G.fld('Jumlah peserta', G.inp('r_peserta', f.peserta, { attr: 'required', chg: 'rapat.ubah', ph: 'Mis. 25' })) + G.fld('Ruang rapat', G.inp('r_ruang', f.ruang, { chg: 'rapat.ubah', list: 'r_rl' }) + '<datalist id="r_rl">' + G.uniq([set().ruang].concat(terdekat().map(function (r) { return r.ruang; }))).slice(0, 40).map(function (n) { return '<option value="' + esc(n) + '">'; }).join('') + '</datalist>') +
      G.fld('Layout ruangan', G.sel('r_layout', ['U-Shape', 'Round Table', 'Class Room'], f.layout, 'rapat.ubah')) +
      '<div class="fleet-fld"><span>Fasilitas tambahan</span><div class="cekrow"><label class="cekbox"><input type="checkbox" id="r_infocus" data-chg="rapat.ubah"' + (f.infocus ? ' checked' : '') + '> Infocus &amp; Screen</label><label class="cekbox"><input type="checkbox" id="r_vip" data-chg="rapat.ubah"' + (f.vip ? ' checked' : '') + '> VIP Arrangement</label></div></div>' +
      G.fld('Fasilitas lainnya', G.inp('r_lain', f.lain, { chg: 'rapat.ubah' }), 'wide') + '</div></div>' +
      '<div class="card card-pad"><h4 class="section-title">Pesanan riil</h4><p class="muted small ket">Tulis pesanan dan harga satuan yang sebenarnya. Contoh: Bakso, 25 Porsi, harga 36.000.</p>' + hSaran(f) + tabelRiil(f) + '</div>' +
      '<div class="card card-pad"><h4 class="section-title">Blanko (hasil konversi)</h4><p class="muted small ket">Dihitung dari jam rapat, harga satuan, dan harga tetap tiap paket. Jumlah paket ini yang tercetak di Form Permohonan.</p>' + tabelBlanko(f) + '</div>' +
      '<details class="card set-sec"' + (R.buka ? ' open' : '') + '><summary><span class="set-t">Pembebanan dan tanda tangan</span><span class="set-chev" aria-hidden="true"></span></summary><div class="set-body"><div class="fleet-form">' +
      G.fld('Kepada', G.inp('r_kepada', f.kepada), 'wide') + G.fld('Dari', G.inp('r_dari', f.dari)) + G.fld('Perihal', G.inp('r_perihal', f.perihal)) +
      G.fld('Cost Center', G.inp('r_cc', f.cc)) + G.fld('G/L Account', G.inp('r_gl', f.gl)) + G.fld('WBS / Internal Order', G.inp('r_wbs', f.wbs)) + G.fld('Nomor form konsumsi', G.inp('r_nomorKons', f.nomorKons), '', 'Angka di depan /' + esc(set().kode || 'PHR60520')) +
      G.fld('Disetujui oleh (opsional)', G.inp('r_setuju', f.setuju && f.setuju.nama)) + G.fld('Jabatan penyetuju', G.inp('r_setujuj', f.setuju && f.setuju.jab)) +
      G.fld('Diproses oleh', G.inp('r_proses', f.proses && f.proses.nama)) + G.fld('Jabatan pemroses', G.inp('r_prosesj', f.proses && f.proses.jab)) + G.fld('Catatan', G.inp('r_catatan', f.catatan), 'wide') + '</div></div></details>' +
      '<div class="toolbar formfoot"><button class="btn primary" type="submit">' + (R.edit ? 'Simpan perubahan' : 'Simpan reservasi') + '</button>' + G.btn(R.edit ? 'Batal ubah' : 'Kosongkan', 'rapat.kosong', { cls: 'ghost' }) + '</div></form>';
  }
  function samping() {
    var hari = G.today(), l = terdekat().filter(function (r) { return r.status !== 'Batal' && (r.tgl2 || r.tgl) >= hari; }).sort(function (a, b) { return (a.tgl + a.jam1).localeCompare(b.tgl + b.jam1); });
    return '<div class="card card-pad"><h4 class="section-title">Ketentuan SE</h4><div id="rAturan">' + aturan(R.f) + '</div></div>' +
      '<div class="card card-pad"><h4 class="section-title">Rapat mendatang (' + l.length + ')</h4>' + (l.length ? '<div class="fleet-day">' + l.slice(0, 12).map(function (r) { return G.barisDekat({ id: r.id, act: 'rapat.buka', copy: 'rapat.copy', judul: r.judul, ket: [r.pemohon, G.jmlOrang(r.peserta)].filter(Boolean).join(' · '), tgl: G.fmtShort(r.tgl) }); }).join('') + '</div>' : '<p class="muted small" style="margin:0">Belum ada reservasi untuk hari ini dan seterusnya.</p>') + '</div>';
  }
  async function view(v) {
    await muat(); R.f = R.f || baru();
    v.innerHTML = '<div class="fleet-grid">' + (G.canEdit() ? form() : '') + '<div class="fleet-side lekat" id="rSisi">' + samping() + '</div></div>';
  }
  function segar(bagian) {
    var f = R.f;
    if (bagian === 'form') { var e = $('#rapatForm'); if (e) { var d = $('details.set-sec', e); R.buka = d && d.open; G.tukar(e, form()); } }
    if (bagian === 'riil') G.tukar($('#rRiil'), tabelRiil(f));
    // Tidak digambar ulang bila isinya sama, supaya kolom yang baru diklik (mis. Fee) tidak hilang fokusnya
    var b = $('#rBlanko'), h = b && tabelBlanko(f); if (b && b.isi !== h) { b.outerHTML = h; $('#rBlanko').isi = h; }
    if ($('#rAturan')) $('#rAturan').innerHTML = aturan(f);
    var s = $('#rSaran'), t = s && hSaran(f); if (s && s.isi !== t) { s.outerHTML = t; $('#rSaran').isi = t; }
  }
  function isiPemohon(f, nama) {
    var p = G.orang(nama, f.fungsi), s = set(); f.pemohon = nama; if (!p) return;
    f.jabatan = p.jabatan; f.dari = p.jabatan;
    // Pemroses tidak boleh orang yang sama dengan pemohon
    if (s.proses && nama === s.proses.nama && s.proses2) f.proses = Object.assign({}, s.proses2); else if (s.proses2 && f.proses.nama === s.proses2.nama) f.proses = Object.assign({}, s.proses);
  }

  async function simpan() {
    var f = baca(), riil = f.riil.filter(function (x) { return x.n && x.q; }), bl = f.blanko.filter(function (x) { return x.k && x.q; });
    if (!f.fungsi || !f.pemohon) return G.toast('Pilih fungsi dan nama pemohon', true);
    if (!f.judul || !f.tgl || !f.peserta) return G.toast('Lengkapi judul, tanggal rapat, dan jumlah peserta', true);
    if (wajibJam() && !durasi(f)) return G.toast(f.jam1 && f.jam2 ? 'Jam selesai sama dengan jam mulai' : 'Isi jam mulai dan jam selesai rapat', true);
    if (feeOf(f) == null && riil.some(function (x) { return x.h; })) { $('#r_fee').focus(); return G.toast('Isi fee (%) dulu. Isi 0 kalau tanpa fee', true); }
    if (f.tgl2 && f.tgl2 < f.tgl) return G.toast('Sampai tanggal tidak boleh sebelum tanggal rapat', true);
    if (f.riil.some(function (x) { return !x.n !== !x.q; })) return G.toast('Ada pesanan yang nama atau jumlahnya masih kosong', true);
    var tanpa = konversi(riil, bulan(f), f).rinci.filter(function (r) { return r.st === 'harga'; }).map(function (r) { return r.x.n; });
    if (tanpa.length && f.auto && !(await G.ask('Harga satuan belum diisi', '<p>Pesanan ini belum ikut dikonversi ke Blanko: <b>' + esc(tanpa.join(', ')) + '</b>.</p>', 'Tetap simpan'))) return;
    if (!riil.length && !bl.length && !(await G.ask('Tanpa konsumsi?', 'Reservasi ini belum berisi pesanan makan atau minum.', 'Tetap simpan'))) return;
    var bd = banding({ riil: riil, blanko: bl, tgl: f.tgl, jam1: f.jam1, jam2: f.jam2, konv: f.konv, fee: f.fee });
    if (bd && bd.lebih < 0 && !(await G.ask('Nilai Blanko masih kurang', '<p>Nilai Blanko <b>' + rp(bd.blanko) + '</b>, pesanan riil <b>' + rp(bd.riil) + '</b>. Kurang <b>' + rp(-bd.lebih) + '</b>.</p>', 'Tetap simpan'))) return;
    var lama = R.edit ? cari(R.edit) : null, id = R.edit || G.uid('R'), rec = {}, hasil = null, ch = {};
    ['tglMinta', 'tgl', 'tgl2', 'jam1', 'jam2', 'fungsi', 'pemohon', 'jabatan', 'dari', 'kepada', 'perihal', 'judul', 'peserta', 'ruang', 'layout', 'infocus', 'vip', 'lain', 'cc', 'gl', 'wbs', 'kota', 'catatan', 'nomorKons', 'setuju', 'proses', 'auto', 'konv', 'sim'].forEach(function (k) { rec[k] = f[k]; });
    if (f.fee !== undefined && feeOf(f) != null) rec.fee = feeOf(f);
    rec.dari = rec.dari || rec.jabatan; rec.riil = riil.map(function (x) { return Object.assign({}, x, { ke: paketOf(x, cara(f)), bebas: undefined }); }); rec.blanko = bl;
    G.loading('Menyimpan reservasi…');
    try {
      if (lama && fileOf(lama) !== th(rec.tgl)) ch[fileOf(lama)] = function (l) { return l.filter(function (r) { return r.id !== id; }); };
      ch[th(rec.tgl)] = function (l) {
        var no = l.reduce(function (a, r) { return Math.max(a, r.no || 0); }, 0) + 1, ada = false;
        l = l.map(function (r) { if (r.id !== id) return r; ada = true; return (hasil = G.cap(Object.assign({}, r, rec, { no: r.no || no }))); });
        if (!ada) l.push(hasil = G.cap(Object.assign({}, lama || { status: 'Diajukan', dibuat: new Date().toISOString() }, rec, { id: id, no: no })));
        return l;
      };
      await DB.save(ch, 'reservasi tatap muka');
      R.f = baru(); R.edit = null; R.buka = false; G.toast('Reservasi No. ' + hasil.no + ' tersimpan'); G.render(); buka(hasil);
    } catch (e) { G.toast('Belum tersimpan. ' + e.message, true); } finally { G.loading(false); }
  }
  function cari(id) { return (R.th ? semua() : []).concat(terdekat()).filter(function (r) { return r.id === id; })[0]; }
  function buka(r) {
    function kv(k, v) { return '<dt>' + k + '</dt><dd>' + (esc(v) || '-') + '</dd>'; }
    function lst(a, kosong) { return a.length ? '<ul class="lst">' + a.map(function (x) { return '<li><span>' + esc(x[0]) + '</span><b>' + esc(x[1]) + '</b></li>'; }).join('') + '</ul>' : '<p class="muted small" style="margin:0">' + kosong + '</p>'; }
    var ed = G.canEdit();
    G.drawer(r.judul, (r.no ? 'Reservasi No. ' + r.no : 'Belum bernomor') + ' ' + G.badge(r.status, stCls(r.status)),
      '<div class="toolbar">' + G.btn('PDF Form Permohonan', 'rapat.pdf1', { cls: 'primary', id: r.id, dis: !r.blanko.length }) + G.btn('PDF Permintaan Konsumsi', 'rapat.pdf2', { cls: 'primary', id: r.id, dis: !r.riil.length }) + G.btn('Copy', 'rapat.copy', { id: r.id }) + '</div>' +
      '<dl class="kv2">' + kv('Tanggal permintaan', G.fmtDate(r.tglMinta)) + kv('Tanggal rapat', r.tgl ? G.fmtHari(r.tgl) + (r.tgl2 ? ' sampai ' + G.fmtDate(r.tgl2) : '') : '') + kv('Jam', r.jam1 ? pukul(r) + ' WIB' : '') + kv('Pemohon', r.pemohon + ', ' + r.jabatan) + kv('Fungsi', r.fungsi) + kv('Peserta', r.peserta) + kv('Ruang dan layout', r.ruang + ', ' + r.layout) + kv('Diproses oleh', r.proses ? r.proses.nama : '') + (r.catatan ? kv('Catatan', r.catatan) : '') + (r.info ? kv('Info data', r.info) : '') + '</dl>' +
      '<div class="dua"><div><h4 class="section-title">Pesanan riil</h4>' + lst(r.riil.map(function (x) { return [x.n + (x.ket ? ' ' + x.ket : '') + (x.w ? ' (' + x.w + ')' : ''), G.nf(x.q) + ' ' + x.s + (x.h ? ' @ ' + rp(x.h) : '')]; }), 'Belum ada data riil.') + '</div><div><h4 class="section-title">Blanko</h4>' + lst(r.blanko.map(function (b) { return [namaBlanko(b), G.nf(b.q) + ' ' + b.s]; }), 'Blanko belum dibuat.') + '</div></div>' +
      (r.riil.some(function (x) { return x.h; }) ? '<div><h4 class="section-title">Nilai Blanko</h4>' + ringkas(r) + '</div>' : '') +
      (ed ? '<div class="toolbar">' + G.btn('Ubah', 'rapat.ubahData', { id: r.id }) + G.btn('Pakai lagi', 'rapat.salin', { id: r.id, title: 'Buat reservasi baru dengan isi yang sama' }) + (r.status === 'Diajukan' ? G.btn('Tandai selesai', 'rapat.selesai', { id: r.id }) : '') + (r.status === 'Batal' ? G.btn('Aktifkan lagi', 'rapat.aktif', { id: r.id }) : G.btn('Batalkan', 'rapat.batal', { id: r.id })) + G.btn('Hapus', 'rapat.hapus', { id: r.id, cls: 'danger' }) + '</div>' : '') +
      G.sejarah(r) + (r.sumber && !r.at ? '<p class="small muted" style="margin:0">Data dari Excel Blanko dan Reservasi November.</p>' : ''));
  }
  // Atas permintaan pengguna, reservasi bisa dihapus dari daftar. Isinya masih ada di riwayat commit data/
  async function hapus(id) {
    var r = cari(id), ch = {}; if (!r) return;
    if (!(await G.ask('Hapus reservasi ini?', '<p><b>' + esc((r.no ? 'No. ' + r.no + ', ' : '') + r.judul) + '</b>' + (r.tgl ? '<br>' + esc(G.fmtDate(r.tgl)) : '') + '</p><p class="muted small">Reservasi hilang dari daftar, rekap, dan Excel, dan tidak bisa dikembalikan dari website. Kalau rapatnya hanya tidak jadi, cukup dibatalkan.</p>', 'Hapus', true))) return;
    ch[fileOf(r)] = function (l) { return l.filter(function (x) { return x.id !== id; }); };
    G.loading('Menghapus…');
    try { await DB.save(ch, 'reservasi tatap muka'); G.bacaIsian(G.route()); if (R.edit === id) { R.edit = null; R.f = baru(); } G.closeDrawer(); G.toast('Reservasi dihapus'); G.render(); } catch (e) { G.toast('Belum terhapus. ' + e.message, true); } finally { G.loading(false); }
  }
  function stCls(s) { return { Selesai: 'ok', Batal: 'bad' }[s] || 'ro'; }
  async function status(id, st) {
    var r = cari(id); if (!r) return;
    if (st === 'Batal' && !(await G.ask('Batalkan reservasi ini?', '<p>' + esc(r.judul) + '</p><p class="muted small">Reservasi tidak dihapus dan bisa diaktifkan lagi.</p>', 'Batalkan reservasi', true))) return;
    var ch = {}; ch[fileOf(r)] = function (l) { return l.map(function (x) { return x.id === id ? G.cap(Object.assign({}, x, { status: st })) : x; }); };
    G.loading('Menyimpan…');
    try { await DB.save(ch, 'reservasi tatap muka'); G.closeDrawer(); G.toast('Status diubah: ' + st); G.bacaIsian(G.route()); G.render(); } catch (e) { G.toast('Belum tersimpan. ' + e.message, true); } finally { G.loading(false); }
  }

  // Rapat yang tanggalnya sudah lewat ditandai selesai sekaligus
  function lewat(l) { var t = G.today(); return l.filter(function (r) { return r.status === 'Diajukan' && r.tgl && (r.tgl2 || r.tgl) < t; }); }
  async function selesaikan(l) {
    if (!l.length || !(await G.ask('Tandai ' + l.length + ' rapat selesai?', '<p>' + l.slice(0, 5).map(function (r) { return esc(r.judul + ', ' + G.fmtShort(r.tgl)); }).join('<br>') + (l.length > 5 ? '<br>dan ' + (l.length - 5) + ' lainnya' : '') + '</p><p class="muted small">Kalau ada yang tidak jadi, batalkan dulu di Riwayat.</p>', 'Tandai selesai'))) return;
    G.loading('Menyimpan…');
    try { await DB.save(G.ubahBanyak(l, fileOf, { status: 'Selesai' }), 'reservasi tatap muka'); G.toast(l.length + ' rapat ditandai selesai'); await G.render(); } catch (e) { G.toast('Belum tersimpan. ' + e.message, true); } finally { G.loading(false); }
  }

  // ---------- Riwayat ----------
  function saring() {
    var x = R.flt, lw = lewat(semua());
    return semua().filter(function (r) {
      return (!x.bln || (r.tgl || '').slice(0, 7) === x.bln) && (!x.fungsi || r.fungsi === x.fungsi) && (!x.st || (x.st === 'lewat' ? lw.indexOf(r) >= 0 : x.st === 'noblanko' ? !r.blanko.length && r.riil.length : x.st === 'noriil' ? !r.riil.length : r.status === x.st)) &&
        (!x.q || G.match(x.q, [r.no, r.judul, r.pemohon, r.fungsi, txtRiil(r), txtBlanko(r)]));
    }).sort(function (a, b) { return (b.tgl || '').localeCompare(a.tgl || '') || b.no - a.no; });
  }
  function jumlah(l) { var o = {}; l.forEach(function (r) { if (r.status !== 'Batal') r.blanko.forEach(function (b) { o[b.k] = (o[b.k] || 0) + (+b.q || 0); }); }); return o; }
  // Bagian Rapat Tatap Muka di menu Riwayat. R.per = 'bln' (awalnya) atau 'th' (setahun), bulannya sama dengan bagian lain
  function pasangPeriode() { R.bln = R.bln || G.today().slice(0, 7); R.per = R.per || 'bln'; R.th = 'rapat-' + R.bln.slice(0, 4); R.flt.bln = R.per === 'bln' ? R.bln : ''; }
  function hitungR() { pasangPeriode(); var l = semua().filter(function (r) { return !R.flt.bln || (r.tgl || '').slice(0, 7) === R.flt.bln; }); return { n: l.length, b: l.filter(function (r) { return r.status === 'Diajukan'; }).length, t: R.per === 'th' ? ' di ' + R.th.slice(6) : '' }; }
  function navTh() { function b(n, t, l) { return '<button type="button" class="icon-btn" data-act="rapat.bln" data-v="' + G.blnTambah(R.bln, n) + '" aria-label="' + l + '">' + t + '</button>'; } return '<div class="harih">' + b(-12, '‹', 'Tahun sebelumnya') + '<div class="harit"><b>Tahun ' + R.th.slice(6) + '</b><span class="muted small">semua bulan</span></div>' + b(12, '›', 'Tahun berikutnya') + '</div>'; }
  async function riwayat() {
    var all = semua(), x = R.flt, l = saring(), j = jumlah(l), lw = lewat(all);
    return { nav: R.per === 'th' ? navTh() : '', tab: G.chips([['bln', 'Per bulan'], ['th', 'Setahun']], R.per, 'rapat.rPer') + '<span class="spacer"></span>' + (G.canEdit() ? '<a class="btn" href="#/rapat">Buat reservasi</a>' : '') + G.btn('Export Excel', 'rapat.excel', { cls: 'primary', dis: !l.length }), isi: '<div class="card card-pad toolbar filt">' + G.filt('rr_f', 'Semua fungsi', G.uniq(all.map(function (r) { return r.fungsi; })).sort(), x.fungsi, 'rapat.rF') +
      G.filt('rr_s', 'Semua status', ['Diajukan', ['lewat', 'Lewat tanggal, belum selesai'], 'Selesai', 'Batal', ['noblanko', 'Blanko belum dibuat'], ['noriil', 'Tanpa data riil']], x.st, 'rapat.rS') +
      '<input class="input grow" id="rr_q" data-inp="rapat.rQ" placeholder="Cari judul, pemohon, menu…" value="' + esc(x.q) + '"></div>' +
      (G.canEdit() && lw.length ? '<div class="note kepala"><span>' + lw.length + ' rapat sudah lewat tanggalnya dan masih Diajukan.</span><span class="fleet-acts">' + G.btn(x.st === 'lewat' ? 'Tampilkan semua' : 'Lihat', 'rapat.rLewat', { cls: 'sm' }) + G.btn('Tandai selesai', 'rapat.rSelesai', { cls: 'sm primary' }) + '</span></div>' : '') +
      '<div class="kpis">' + G.kpi('Reservasi', G.nf(l.length), x.bln ? G.monthName(x.bln) : 'Tahun ' + R.th.slice(6)) + KAT.filter(function (k) { return j[k[0]] || !/Regular/.test(k[0]); }).map(function (k) { return G.kpi(k[0].replace('Paket Buah - Porsi', 'Buah'), G.nf(j[k[0]]), k[1]); }).join('') + '</div>' +
      G.table(['No', 'Tanggal', 'Kegiatan', '#Peserta', 'Pesanan riil', 'Blanko', 'Status'], l.slice(0, R.lim).map(function (r) {
        return { act: 'rapat.buka', id: r.id, cls: 'clickable' + (r.status === 'Batal' ? ' redup' : ''), c: ['<b>' + (r.no || '-') + '</b>', '<span class="nowrap">' + (esc(G.fmtShort(r.tgl)) || G.badge('tanpa tanggal', 'warn')) + '</span>', '<b>' + esc(r.judul) + '</b><div class="small muted">' + esc(r.pemohon + ' · ' + r.fungsi) + '</div>', esc(r.peserta || '-'), '<span class="small">' + (esc(txtRiil(r)) || '<span class="muted">-</span>') + '</span>', '<span class="small">' + (esc(txtBlanko(r)) || G.badge('belum dibuat', 'warn')) + '</span>', G.badge(r.status, stCls(r.status)) + (r.status === 'Batal' && G.canEdit() ? ' ' + G.btn('Hapus', 'rapat.hapus', { cls: 'sm danger', id: r.id }) : '') + G.oleh(r)] };
      }), 'Tidak ada reservasi yang cocok') + (l.length > R.lim ? '<div class="center" style="padding:14px">' + G.btn('Tampilkan lebih banyak (' + (l.length - R.lim) + ' lagi)', 'rapat.lagi') + '</div>' : '') };
  }
  function paket(r, x) { var c = x.h ? hitung(x, bulan(r), cara(r), feeOf(r)) : {}; return c.st === 'ok' ? [Math.round(c.v), r.auto ? c.k : ''] : ['', '']; }
  async function excel() {
    var l = saring().slice().reverse(), nm = R.flt.bln ? G.monthName(R.flt.bln) : 'Tahun ' + R.th.slice(6);
    await G.excel('Reservasi Tatap Muka ' + nm, [
      { nama: 'Blanko', judul: 'MONITORING RESERVASI TATAP MUKA - ' + nm.toUpperCase(), kolom: [['No', 6], ['Tanggal Permintaan', 18], ['Kepada', 30], ['Dari', 28], ['Perihal', 30], ['Judul', 40], ['Jumlah Peserta', 14], ['Ruang Rapat', 14], ['Periode Rapat', 18], ['Layout Ruangan', 14], ['Fasilitas Tambahan', 18], ['Cost Center', 12], ['G/L Account', 13]].concat([1, 2, 3, 4, 5].map(function (n) { return ['Permintaan ' + n, 26]; }), [['Diajukan - Nama', 24], ['Diajukan - Jabatan', 28], ['Diproses - Nama', 20], ['Diproses - Jabatan', 28], ['Status', 11], ['Riil + Fee', 15, '#,##0'], ['Nilai Blanko', 15, '#,##0'], ['Lebih', 13, '#,##0']], G.olehK),
        baris: l.map(function (r) { var z = banding(r), p = r.blanko.map(function (b) { return namaBlanko(b) + ' ' + b.q + ' ' + b.s; }); if (p.length > 5) p = p.slice(0, 4).concat(p.slice(4).join(', ')); while (p.length < 5) p.push(''); return [r.no || '', G.tglX(r.tglMinta), r.kepada || set().kepada, r.dari, r.perihal || set().perihal, r.judul, /^\d+$/.test(r.peserta) ? +r.peserta : r.peserta, r.ruang, r.tgl2 ? G.fmtDate(r.tgl) + ' sd ' + G.fmtDate(r.tgl2) : G.tglX(r.tgl), r.layout, [r.infocus ? 'Infocus & Screen' : '', r.vip ? 'VIP Arrangement' : '', r.lain].filter(Boolean).join(', ') || 'Tidak Ada', r.cc, r.gl].concat(p, [r.pemohon, r.jabatan, r.proses ? r.proses.nama : '', r.proses ? r.proses.jab : '', r.status], z ? [Math.round(z.riil), z.blanko, z.lebih] : ['', '', ''], G.olehX(r)); }) },
      { nama: 'Pesanan Riil', judul: 'PESANAN KONSUMSI RIIL - ' + nm.toUpperCase(), kolom: [['No', 6], ['Tanggal', 18], ['Judul', 42], ['Fungsi', 11], ['Jenis', 13], ['Pesanan', 26], ['Waktu', 9], ['Qty', 8, '#,##0.##'], ['Satuan', 11], ['Harga Satuan', 14, '#,##0'], ['Total', 15, '#,##0'], ['Fee (%)', 9, '#,##0.##'], ['Total + Fee', 15, '#,##0'], ['Paket Blanko', 24], ['Keterangan', 18]], baris: l.reduce(function (a, r) { return a.concat(r.riil.map(function (x) { return [r.no || '', G.tglX(r.tgl), r.judul, r.fungsi, x.g, x.n, x.w || '', x.q, x.s, x.h || '', x.h ? x.q * x.h : '', (x.h && r.fee) || ''].concat(paket(r, x), [x.ket || '']); })); }, []) }]);
  }
  function lengkap(r) { var s = set(); return Object.assign({}, r, { kepada: r.kepada || s.kepada, perihal: r.perihal || s.perihal, kota: r.kota || s.kota }); }
  async function mulai(r, salin) {
    if (!(await G.bolehTimpa('rapat'))) return;
    R.edit = salin ? null : r.id; R.f = Object.assign(baru(), JSON.parse(JSON.stringify(lengkap(r))), { manual: !G.orang(r.pemohon), auto: !!r.auto && (!r.blanko.length || r.riil.some(function (x) { return x.h; })) });
    R.f.fee = salin ? null : r.fee == null ? 0 : r.fee;
    R.f.konv = r.konv || (salin ? 'auto' : 'menu'); if (r.konv || salin) R.f.riil.forEach(function (x) { if (!x.kx) delete x.ke; });
    R.f.setuju = R.f.setuju || { nama: '', jab: '' }; R.f.proses = R.f.proses || Object.assign({}, set().proses);
    if (salin) { ['id', 'no', 'at', 'by', 'dibuat', 'sumber', 'info', 'status'].forEach(function (k) { delete R.f[k]; }); Object.assign(R.f, { tglMinta: G.today(), tgl: '', tgl2: '', nomorKons: '' }); }
    if (!R.f.riil.length) R.f.riil = [kosongRiil()];
    R.asal = JSON.parse(JSON.stringify(R.f)); G.closeDrawer(); if (G.route() === 'rapat') G.render(); else location.hash = '#/rapat';
  }

  function isian() {
    if ($('#rapatForm')) baca(); if (!R.f) return null;
    var ubah = !G.samaIsi(R.f, R.edit ? R.asal : baru()); return R.edit || ubah ? { f: R.f, edit: R.edit, asal: R.asal, ubah: ubah } : null;
  }
  G.formulir('rapat', {
    ambil: isian, pasang: function (d) { if (d.f.fee === undefined) d.f.fee = d.edit ? 0 : null; R.f = d.f; R.edit = d.edit; R.asal = d.asal; },
    segar: async function () { await muat(); if ($('#rSisi')) $('#rSisi').innerHTML = samping(); },
    hari: function (lama, kini) { isian(); if (R.f && !R.edit && R.f.tglMinta === lama) R.f.tglMinta = kini; }
  });
  G.routes.rapat = { t: 'Rapat Tatap Muka', s: 'Reservasi rapat, konsumsi, dan konversi Blanko', need: ['master'], view: function (v) { G.rsv.ingat('rapat'); return view(v); } };
  G.routes['rapat-riwayat'] = { t: 'Riwayat Reservasi', s: '', view: function () { location.replace('#/pelayanan-riwayat/rapat'); } };
  G.rsv.bulan(R, 'rapat');
  G.rsv.bagian({ id: 'rapat', nama: 'Rapat Tatap Muka', muat: async function () { pasangPeriode(); await Promise.all([muat(), DB.get(R.th)]); }, hitung: hitungR, riwayat: riwayat });
  G.mod.rapat = {
    jatah: jatah, cara: cara, susunan: simulasi, banding: banding,
    // Dipakai Beranda
    muat: muat, semua: terdekat, pukul: pukul, lewat: function () { return lewat(terdekat()); }, selesaiLewat: function () { return selesaikan(lewat(terdekat())); },
    hari: function (t) { return terdekat().filter(function (r) { return r.status !== 'Batal' && r.tgl && r.tgl <= t && (r.tgl2 || r.tgl) >= t; }).sort(function (a, b) { return (a.jam1 || '').localeCompare(b.jam1 || ''); }); },
    lihatLewat: function () { var l = lewat(terdekat()); R.per = 'th'; if (l.length) R.bln = l[0].tgl.slice(0, 7); R.lim = 60; R.flt = { bln: '', fungsi: '', st: 'lewat', q: '' }; location.hash = '#/pelayanan-riwayat/rapat'; },
    bln: function (el) { R.bln = el.getAttribute('data-v'); R.lim = 60; G.render(); }, rPer: function (el) { R.per = el.getAttribute('data-v'); R.lim = 60; G.render(); },
    copy: function (el) { return G.copy(teks(cari(el.getAttribute('data-id'))), 'Reservasi tersalin'); }, teks: teks,
    rLewat: function () { R.flt = { bln: '', fungsi: '', st: R.flt.st === 'lewat' ? '' : 'lewat', q: '' }; R.lim = 60; G.render(); }, rSelesai: function () { return selesaikan(lewat(semua())); },
    KAT: KAT, durasi: durasi, namaBlanko: namaBlanko, konversi: konversi, pagu: pagu, uang: uang, simpan: simpan, excel: excel,
    ubah: function () { baca(); segar(); },
    // Blanko ikut dihitung sambil mengetik, jadi halaman tidak bergeser saat tombol Simpan ditekan
    ketik: function () { clearTimeout(R.tk); R.tk = setTimeout(function () { if ($('#rapatForm')) { baca(); segar(); } }, 350); },
    fungsi: function (el) { var f = baca(); f.fungsi = el.value; f.pemohon = f.jabatan = f.dari = ''; f.manual = f.fungsi !== '' && !G.pekerja(f.fungsi).length; segar('form'); },
    pemohon: function (el) { var f = baca(); if (el.value === '*') { f.manual = true; f.pemohon = ''; segar('form'); $('#r_pemohonm').focus(); return; } isiPemohon(f, el.value); segar('form'); },
    jabatan: function () { var l = R.f.jabatan, f = baca(); if (!f.dari || f.dari === l) { f.dari = f.jabatan; if ($('#r_dari')) $('#r_dari').value = f.dari; } },
    daftar: function () { var f = baca(); f.manual = false; f.pemohon = ''; segar('form'); },
    riil: function (el) { baca(); segar(el.getAttribute('data-k') === 'g' ? 'riil' : ''); },
    riilNama: function (el) { var i = +el.closest('[data-ri]').getAttribute('data-ri'), f = baca(), m = menuOf(f.riil[i].n); delete f.riil[i].ke; delete f.riil[i].kx; if (m) { f.riil[i].n = m.n; f.riil[i].s = satuanMenu(m.n)[0] || ''; f.riil[i].g = m.g; if (!f.riil[i].w) f.riil[i].w = /siang/i.test(m.n) ? 'Siang' : /malam/i.test(m.n) ? 'Malam' : /sarapan/i.test(m.n) ? 'Pagi' : ''; } else { m = (kebiasaan()[f.riil[i].n.toLowerCase()] || {}).x; if (m) { f.riil[i].s = m.s || ''; f.riil[i].g = m.g; } } f.riil[i].h = hargaLalu(f.riil[i].n, f.riil[i].s); isiBlanko(f); segar('riil'); var q = $('[data-ri="' + i + '"] [data-k="q"]'); if (q && !q.value) q.focus(); },
    // Harga per dus dan per botol berbeda, jadi harga yang terisi otomatis ikut diganti. Harga yang diketik sendiri tetap
    riilSat: function (el) { var i = +el.closest('[data-ri]').getAttribute('data-ri'), l = R.f.riil[i].s, f = baca(), x = f.riil[i]; if (x.h && x.h === hargaLalu(x.n, l)) x.h = ''; if (!x.h) x.h = hargaLalu(x.n, x.s); isiBlanko(f); segar('riil'); },
    harga: function (el) { var h = uang(el.value); if (el.value.trim() && !h) G.toast('Harga satuan tidak terbaca. Contoh: 36.000', true); el.value = h ? G.nf(h) : ''; baca(); segar(); },
    // Pilihan untuk semua pesanan. Pilihan per pesanan dan jumlah yang diubah manual dihitung ulang
    konv: function (el) { var f = baca(); f.konv = el.value; f.auto = true; f.sim = ''; f.riil.forEach(function (x) { delete x.ke; delete x.kx; }); baca(); segar(); },
    // Dikosongkan = kembali ke bawaan
    fee: function (el) { var f = baca(), s = el.value.trim(), n = G.angka(s); if (s && !(n >= 0 && n <= 100)) G.toast('Fee diisi 0 sampai 100', true); else { f.fee = s ? n : null; baca(); } $('#rBlanko').isi = ''; segar(); },
    ke: function (el) { var f = baca(), x = f.riil[+el.getAttribute('data-v')]; x.ke = el.value; x.kx = true; isiBlanko(f); segar(); },
    // Dari rekomendasi: satuan, harga terakhir, dan jumlah sesuai peserta langsung terisi
    pilih: function (el) {
      var f = baca(), m = menu().filter(function (x) { return x.id === el.getAttribute('data-v'); })[0], x = m && f.riil.filter(function (z) { return !z.n && !z.q; })[0]; if (!m) return;
      if (!x) { x = kosongRiil(m.g); f.riil.push(x); }
      delete x.bebas; x.n = m.n; x.g = m.g; x.s = satuanMenu(m.n)[0] || ''; x.h = hargaLalu(m.n, x.s); x.q = m.g === 'Makan' ? +f.peserta || '' : ''; x.w = /sarapan/i.test(m.n) ? 'Pagi' : /malam/i.test(m.n) ? 'Malam' : /^Paket Makan/.test(m.ke) ? 'Siang' : '';
      isiBlanko(f); segar('riil'); if (!x.q) $('[data-ri="' + f.riil.indexOf(x) + '"] [data-k="q"]').focus();
    },
    saranSemua: function () { R.semuaMenu = !R.semuaMenu; baca(); segar(); },
    riilTambah: function (el) { var f = baca(), z = f.riil[f.riil.length - 1], bs = el.getAttribute('data-v') === 'bebas', b = kosongRiil(bs ? '' : z && z.g); if (bs) b.bebas = 1; f.riil.push(b); segar('riil'); var a = G.$$('[data-ri] [data-k="n"]'); a[a.length - 1].focus(); },
    riilHapus: function (el) { var f = baca(); f.riil.splice(+el.getAttribute('data-v'), 1); if (!f.riil.length) f.riil.push(kosongRiil()); isiBlanko(f); segar('riil'); },
    // Jumlah yang diketik sendiri menghentikan simulasi. Mengganti paket atau waktunya tidak
    blk: function (el) { R.f.auto = false; if (el.getAttribute('data-k') === 'q') R.f.sim = ''; baca(); segar(); },
    blkTambah: function (el) { var f = baca(), k = el.getAttribute('data-v'); f.auto = false; f.sim = f.sim || 'rata'; f.blanko.push({ k: k, w: /Makan/.test(k) ? 'Siang' : '', q: '', s: satuan(k) }); isiBlanko(f); segar(); },
    blkHapus: function (el) { var f = baca(); f.auto = false; f.blanko.splice(+el.getAttribute('data-v'), 1); isiBlanko(f); segar(); },
    auto: function () { R.f.auto = true; R.f.sim = ''; baca(); segar(); },
    simulasi: function () {
      var f = baca(); f.auto = false; f.sim = f.sim || 'rata'; var l = terapkan(f); segar();
      G.toast(!l.length ? 'Isi jam rapat, pesanan, dan harga satuannya dulu' : f.blanko.length < 2 ? 'Baru satu paket. Tambah paket lain supaya nilainya bisa dibagi' : 'Nilai pesanan dibagi ke ' + f.blanko.length + ' paket', !l.length);
    },
    simPilih: function (el) { var f = baca(); f.auto = false; f.sim = el.getAttribute('data-v'); isiBlanko(f); segar(); },
    feeBawaan: function () { R.f.fee = null; baca(); segar(); },
    kosong: function () { R.f = baru(); R.edit = null; segar('form'); },
    buka: function (el) { var r = cari(el.getAttribute('data-id')); if (r) buka(r); },
    pdf1: function (el) { return G.pdf('permohonan', lengkap(cari(el.getAttribute('data-id')))); }, pdf2: function (el) { return G.pdf('konsumsi', lengkap(cari(el.getAttribute('data-id')))); },
    ubahData: function (el) { return mulai(cari(el.getAttribute('data-id'))); }, salin: function (el) { return mulai(cari(el.getAttribute('data-id')), true); },
    hapus: function (el) { return hapus(el.getAttribute('data-id')); }, selesai: function (el) { return status(el.getAttribute('data-id'), 'Selesai'); }, batal: function (el) { return status(el.getAttribute('data-id'), 'Batal'); }, aktif: function (el) { return status(el.getAttribute('data-id'), 'Diajukan'); },
    rF: function (el) { R.flt.fungsi = el.value; R.lim = 60; G.render(); }, rS: function (el) { R.flt.st = el.value; R.lim = 60; G.render(); }, rQ: function (el) { R.flt.q = el.value; R.lim = 60; G.renderKeep(el); }, lagi: function () { R.lim += 120; G.renderKeep(); }
  };
})(typeof self !== 'undefined' ? self : this);
