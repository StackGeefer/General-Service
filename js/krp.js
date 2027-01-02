/* Kendaraan KRP: request harian, Copy daftar harian, riwayat, dan data kendaraan + driver. */
(function (root) {
  'use strict';
  var G = root.GS, esc = G.esc, $ = G.$;
  var K = { hari: '', f: null, edit: null, bulan: '', file: [], rt: 'daftar', lim: 80, flt: { status: '', fungsi: '', unit: '', q: '' }, uf: { kond: '', q: '' }, tab: 'unit' };
  var AKTIF = function (r) { return r.status !== 'Batal'; };

  function bln(t) { return 'krp-' + t.slice(0, 7); }
  function bln0(t) { return 'krp-' + G.blnTambah(t.slice(0, 7), -1); }
  // Kebanyakan kendaraan dipakai satu hari. Yang lebih lama menyimpan hari terakhirnya di r.sampai
  function akhir(r) { return r.sampai > r.tgl ? r.sampai : r.tgl; }
  function inap(r) { return akhir(r) > r.tgl; }
  function units() { return DB.peek('unit') || []; }
  function unit(id) { return units().filter(function (u) { return u.id === id; })[0]; }
  function drivers() { return (DB.peek('master') || {}).driver || []; }
  function driver(n) { var a = drivers().filter(function (d) { return d.nama === n; }); return a.filter(function (d) { return d.aktif !== false; })[0] || a[0]; }
  // Driver tetap unit itu, tanpa yang sudah dinonaktifkan
  function driverUnit(u) { return u ? u.driver.filter(function (n) { return (driver(n) || {}).aktif !== false; }) : []; }
  // Request yang waktunya bersinggungan dengan tanggal a sampai b. Yang berangkat sebelum a dan sudah Selesai berarti sudah kembali
  function sela(a, b) { return gabung(G.uniq([bln0(a), bln(a), bln(b)])).filter(function (r) { return AKTIF(r) && r.tgl <= b && akhir(r) >= a && (r.tgl >= a || r.status === 'Terjadwal'); }).sort(function (p, q) { return (p.tgl + p.jam).localeCompare(q.tgl + q.jam); }); }
  function jalan(t) { return sela(t, t).filter(function (r) { return r.tgl < t; }); }
  function lain(f) { var a = f.tgl || G.today(); return sela(a, akhir({ tgl: a, sampai: f.sampai })).filter(function (r) { return r.id !== K.edit; }); }
  // Tugas lain di tanggal itu, per unit dan per driver: { 'RTU-51': '07.00, 13.00' }
  function tugas(f) {
    var o = {}; lain(f).forEach(function (r) { var w = inap(r) ? 'sampai ' + tglPdk(akhir(r)) : (r.tgl === f.tgl ? '' : tglPdk(r.tgl) + ' ') + r.jam.replace(':', '.'); [r.unit, r.driver].forEach(function (k) { if (k) o[k] = (o[k] ? o[k] + ', ' : '') + w; }); }); return o;
  }
  function tglPdk(t) { return G.fmtShort(t).slice(0, -5); }
  function sebutan(p, nama, fungsi) { return p && p.sebut ? p.sebut : nama ? nama + (fungsi ? ' (' + fungsi + ')' : '') : ''; }
  function rute(f) { var a = [f.asal, f.tujuan].concat(f.balik ? [f.asal] : []); return a.filter(Boolean).join(' - '); }
  function nopolOf(u) { return u ? (u.kondisi !== 'Operasi' && u.ganti ? u.ganti : u.nopol) : ''; }
  // Kendaraan atau driver yang berubah sesudah request disimpan, mis. lewat Perbarui dari Excel. t: keterangannya, b: isian penggantinya
  function basi(r) {
    var o = { r: r, t: [], b: {} }, sendiri = r.ketik || [], u, d, n; if (r.status !== 'Terjadwal' || akhir(r) < G.today()) return o;
    u = unit(r.unit); d = driver(r.driver); n = nopolOf(u);
    if (u && u.at > r.at) {
      if (u.aktif === false) o.t.push(u.id + ' sudah nonaktif');
      else if (u.kondisi !== 'Operasi' && !u.ganti) o.t.push(u.id + ' sekarang rusak dan belum ada mobil pengganti');
      else if (n !== r.nopol && sendiri.indexOf('nopol') < 0) { o.t.push(u.kondisi === 'Operasi' ? 'Nomor polisi ' + u.id + ' sekarang ' + n : u.id + ' sekarang rusak, mobil penggantinya ' + n); o.b.nopol = n; }
    }
    if (d && d.at > r.at) {
      if (d.aktif === false) o.t.push(d.nama + ' sudah nonaktif'); else if (d.hp && d.hp !== r.hp && sendiri.indexOf('hp') < 0) { o.t.push('Nomor HP ' + d.nama + ' sekarang ' + G.hp(d.hp)); o.b.hp = d.hp; }
    }
    o.bisa = o.t.length === Object.keys(o.b).length; return o;
  }
  function terdampak() { return termuat().map(basi).filter(function (z) { return z.t.length; }).sort(function (p, q) { return (p.r.tgl + p.r.jam).localeCompare(q.r.tgl + q.r.jam); }); }
  // Sesudah data kendaraan atau driver berubah, beri tahu kalau ada request mendatang yang ikut terpengaruh
  async function cekRequest() { await muatDekat(); var l = terdampak(); if (l.length) G.toast(l.length + ' request KRP mendatang perlu disesuaikan', false, { l: 'Lihat', fn: function () { K.hari = l[0].r.tgl; if (G.route() === 'krp') G.render(); else location.hash = '#/krp'; } }); }
  // Urutan input dipakai sebagai nomor, supaya nomor yang sudah dikirim tidak bergeser.
  function daftar(t) { return (DB.peek(bln(t)) || []).filter(function (r) { return r.tgl === t && AKTIF(r); }).sort(function (a, b) { return a.urut - b.urut; }); }

  // Tiga file terakhir ditambah bulan ini dan minggu depan
  async function muatDekat() {
    var t = G.today(), a = await DB.getSemua('krp-', 3); G.S.krpBulan = G.uniq(a.concat([bln(t), bln(G.addDays(t, 7))])).sort();
    await Promise.all(G.S.krpBulan.concat('unit').map(function (n) { return DB.get(n); }));
  }
  // Nomor surat jalan urut per tahun dan melekat di request (r.spj). Nomor request yang dihapus tidak dipakai lagi, batasnya di master.krpNo
  // Surat jalan yang sudah diprint mencatat isinya (ctk.s). Isi yang berubah sesudah itu perlu diprint lagi, isian yang tidak ada di surat tidak dihitung
  var SURAT = [['tgl', 'tanggal'], ['jam', 'jam'], ['driver', 'driver'], ['nopol', 'nomor polisi'], ['unit', 'unit'], ['sebut', 'yang dilayani'], ['keperluan', 'keperluan'], ['asal', 'asal'], ['tujuan', 'tujuan'], ['balik', 'pulang pergi'], ['user', 'pemakai'], ['kembali', 'tanggal kembali']];
  // Catatan print sebelum tanggal kembali ada di surat tidak memuat isian itu, jadi tidak dianggap berubah
  function isiSurat(r) { return SURAT.map(function (k) { return String((k[0] === 'kembali' ? r.balik && inap(r) && akhir(r) : r[k[0]]) || ''); }); }
  function berubah(r) { var s = isiSurat(r); return r.ctk ? SURAT.filter(function (k, i) { return r.ctk.s[i] !== undefined && s[i] !== r.ctk.s[i]; }).map(function (k) { return k[1]; }) : []; }
  // Tanggal yang sudah lewat tetap bisa diprint, juga yang kendaraannya sudah kembali
  function bisaCetak(r) { return r.status === 'Terjadwal' || r.tgl < G.today(); }
  function belumCetak(t) { return daftar(t).filter(function (r) { return bisaCetak(r) && (!r.ctk || berubah(r).length); }); }
  // Surat dari print terakhir di tanggal itu, untuk dibatalkan. Kosong kalau semuanya memang sudah harus diprint lagi
  function printAkhir(t) {
    var l = daftar(t).filter(function (r) { return bisaCetak(r) && r.ctk; }), at = l.reduce(function (a, r) { return r.ctk.at > a ? r.ctk.at : a; }, '');
    l = l.filter(function (r) { return r.ctk.at === at; }); return l.some(function (r) { return !berubah(r).length; }) ? l : [];
  }
  function noSurat(r) { return r.spj ? String(r.spj).padStart(4, '0') + '/' + r.tgl.slice(0, 4) : ''; }
  function spjMaks(l) { return l.reduce(function (a, r) { return Math.max(a, r.spj || 0); }, 0); }
  async function spjAkhir(th) { var ns = await DB.names('krp-' + th); await Promise.all(ns.map(function (n) { return DB.get(n); })); return Math.max(((DB.peek('master') || {}).krpNo || {})[th] || 0, spjMaks(gabung(ns))); }
  function nomori(l, dasar) { var n = Math.max(dasar, spjMaks(l)); l.filter(function (r) { return AKTIF(r) && !r.spj; }).sort(function (a, b) { return (a.dibuat || '').localeCompare(b.dibuat || '') || a.urut - b.urut; }).forEach(function (r) { r.spj = ++n; }); return l; }
  function gabung(ns) { return ns.reduce(function (a, n) { return a.concat(DB.peek(n) || []); }, []); }
  function termuat() { return gabung(G.uniq((G.S.krpBulan || []).concat(K.file, [bln(K.hari || G.today())]))); }
  function lewat(l) { var t = G.today(); return l.filter(function (r) { return r.status === 'Terjadwal' && akhir(r) < t; }); }

  // ---------- Teks Copy ----------
  function blok(r, i) {
    return i + '. Melayani ' + r.sebut + ' Pukul ' + r.jam.replace(':', '.') + ' wib. ' + r.rute + (inap(r) ? ' (sampai ' + G.dmy(akhir(r)) + ')' : '') + '\n\n' +
      ' Driver - ' + (r.driver || 'belum ditentukan') + (r.unit ? ' ' + r.unit.replace(/^RTU-?/i, 'Rtu.') : '') + (r.nopol ? '\n ' + r.nopol.replace(/\s+/g, '.') : '') +
      '\n\nHp No : ' + (G.hp(r.hp) || '-');
  }
  function teks(t) { return 'Tgl ' + G.dmy(t) + '\n\n' + daftar(t).map(function (r, i) { return blok(r, i + 1); }).join('\n\n'); }

  // ---------- Form request ----------
  function baru() { return { tgl: K.hari || G.today(), sampai: '', jam: '07:00', fungsi: '', user: '', manual: false, sebut: '', sebutAuto: true, keperluan: '', pax: '', asal: 'Rantau', tujuan: '', balik: false, unit: '', nopol: '', driver: '', hp: '', catatan: '' }; }
  function bacaForm() {
    var f = K.f;
    ['tgl', 'sampai', 'jam', 'keperluan', 'pax', 'asal', 'tujuan', 'catatan', 'hp', 'nopol'].forEach(function (k) { if ($('#k_' + k)) f[k] = G.val('k_' + k); });
    f.balik = G.val('k_balik'); f.unit = G.val('k_unit'); f.fungsi = G.val('k_fungsi');
    if (f.manual) f.user = G.val('k_userm');
    if ($('#k_sebut')) f.sebut = G.val('k_sebut');
    return f;
  }
  function unitOpts() {
    var a = units().filter(function (u) { return u.aktif !== false; }), s = tugas(K.f);
    function lab(u) { return [u.id, u.id + ' · ' + nopolOf(u) + ' · ' + u.jenis + (u.alokasi ? ' · ' + u.alokasi : '') + (s[u.id] ? ' · tugas ' + s[u.id] : '')]; }
    return [['', 'Belum ditentukan']].concat([
      { g: 'Siap jalan', o: a.filter(function (u) { return u.kondisi === 'Operasi' && !s[u.id]; }).map(lab) },
      { g: 'Sudah ada tugas', o: a.filter(function (u) { return u.kondisi === 'Operasi' && s[u.id]; }).map(lab) },
      { g: 'Rusak, pakai mobil pengganti', o: a.filter(function (u) { return u.kondisi !== 'Operasi' && u.ganti; }).map(lab) },
      { g: 'Rusak, tanpa pengganti', o: a.filter(function (u) { return u.kondisi !== 'Operasi' && !u.ganti; }).map(lab) }].filter(function (g) { return g.o.length; }));
  }
  function driverOpts(u) {
    var s = tugas(K.f), own = driverUnit(u), rest = drivers().filter(function (d) { return d.aktif !== false && own.indexOf(d.nama) < 0; }).map(function (d) { return d.nama; }).sort();
    function lab(n) { return [n, n + (s[n] ? ' · tugas ' + s[n] : '')]; }
    return [['', 'Belum ditentukan']].concat(own.length ? [{ g: 'Driver ' + u.id, o: own.map(lab) }] : [], [{ g: own.length ? 'Driver lain' : 'Semua driver', o: rest.map(lab) }]);
  }
  function pilihUnit(f, id) {
    var u = unit(id); f.unit = id; f.nopol = nopolOf(u);
    if (u) f.driver = driverUnit(u)[0] || (u.driver.length ? '' : f.driver); else f.driver = '';
    f.hp = (driver(f.driver) || {}).hp || '';
  }
  function warn(f) {
    var w = [], u = unit(f.unit), d = driver(f.driver);
    if (u && u.aktif === false) w.push(u.id + ' sudah nonaktif di Data Kendaraan.');
    else if (u && u.kondisi !== 'Operasi') w.push(u.ganti ? u.id + ' sedang rusak. Nomor polisi mobil pengganti (' + u.ganti + ') yang dipakai.' : u.id + ' tercatat rusak dan belum ada mobil pengganti.');
    lain(f).forEach(function (r) {
      var wk = inap(r) ? tglPdk(r.tgl) + ' sampai ' + G.fmtShort(akhir(r)) : (r.tgl === f.tgl ? '' : G.fmtShort(r.tgl) + ' ') + 'pukul ' + r.jam.replace(':', '.');
      if (r.tgl === f.tgl && f.user && f.tujuan && r.user === f.user && G.norm(r.tujuan) === G.norm(f.tujuan)) w.push('Sudah ada request ' + r.sebut + ' ke ' + r.tujuan + ' pukul ' + r.jam.replace(':', '.') + ' di tanggal ini.');
      if (f.unit && r.unit === f.unit) w.push(f.unit + ' sudah dipakai ' + wk + ' untuk ' + r.sebut + ' (' + r.rute + ').');
      else if (f.driver && r.driver === f.driver) w.push(f.driver + ' sudah bertugas ' + wk + ' dengan ' + (r.unit || 'unit lain') + '.');
    });
    if (d && d.aktif === false) w.push(d.nama + ' sudah nonaktif di daftar driver.');
    if (d && d.sim && d.sim < akhir({ tgl: f.tgl || G.today(), sampai: f.sampai })) w.push('SIM ' + d.nama + ' tercatat habis ' + G.fmtShort(d.sim) + '.');
    if (f.tgl && f.tgl < G.today() && !K.edit) w.push('Tanggal yang dipilih sudah lewat.');
    return w.length ? '<div class="note warn"><ul>' + w.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>' : '';
  }
  function tujuanList() {
    var a = []; ['Medan', 'Kuala Simpang', 'Langsa', 'Pangkalan Susu', 'Kualanamu'].forEach(function (x) { a.push(x); });
    G.S.krpBulan && G.S.krpBulan.forEach(function (m) { (DB.peek(m) || []).forEach(function (r) { a.push(r.tujuan); }); });
    return G.uniq(a);
  }
  function form() {
    var f = K.f, u = unit(f.unit);
    return '<form class="card card-pad" id="krpForm" data-sub="krp.simpan"><h4 class="section-title">' + (K.edit ? 'Ubah request' : 'Request kendaraan') + '</h4><div class="fleet-form">' +
      G.fld('Tanggal', G.inp('k_tgl', f.tgl, { type: 'date', chg: 'krp.ubah', attr: 'required' })) +
      G.fld('Pukul (WIB)', G.inp('k_jam', f.jam, { type: 'time', chg: 'krp.ubah', attr: 'required' })) +
      G.fld('Fungsi', G.sel('k_fungsi', [['', 'Pilih fungsi…']].concat(G.fungsiList([f.fungsi])), f.fungsi, 'krp.fungsi')) +
      G.fld('Nama user', f.manual ? '<span class="combo">' + G.inp('k_userm', f.user, { chg: 'krp.userm', ph: 'Ketik nama' }) + G.btn('Pilih dari daftar', 'krp.daftar', { cls: 'sm' }) + '</span>' : G.sel('k_user', G.userOpts(f.fungsi), f.user, 'krp.user')) +
      G.fld('Melayani', G.inp('k_sebut', f.sebut, { chg: 'krp.sebut', ph: 'Mis. Asst Man WS' }), 'wide', 'Teks ini yang muncul di hasil Copy. Bisa diubah.') +
      G.fld('Dari', G.inp('k_asal', f.asal, { chg: 'krp.ubah', attr: 'required' })) +
      G.fld('Tujuan', G.inp('k_tujuan', f.tujuan, { chg: 'krp.ubah', list: 'k_tj', ph: 'Mis. Medan', attr: 'required' }) + '<datalist id="k_tj">' + tujuanList().map(function (t) { return '<option value="' + esc(t) + '">'; }).join('') + '</datalist>') +
      '<label class="wide cekbox"><input type="checkbox" id="k_balik" data-chg="krp.ubah"' + (f.balik ? ' checked' : '') + '> <span>Pulang pergi</span> <b id="k_rute">' + esc(f.tujuan ? rute(f) : '') + '</b></label>' +
      G.fld('Kendaraan', G.sel('k_unit', unitOpts(), f.unit, 'krp.unit'), 'wide') +
      G.fld('Driver', G.sel('k_driver', driverOpts(u), f.driver, 'krp.driver')) +
      G.fld('No. HP driver', G.inp('k_hp', G.hp(f.hp), { chg: 'krp.ubah', mode: 'tel' })) +
      G.fld('No. polisi', G.inp('k_nopol', f.nopol, { chg: 'krp.ubah' })) +
      G.fld('Jumlah penumpang', G.inp('k_pax', f.pax, { mode: 'numeric', chg: 'krp.ubah' })) +
      G.fld('Keperluan', G.inp('k_keperluan', f.keperluan, { chg: 'krp.ubah', ph: 'Mis. Meeting Zona 1' }), 'wide') +
      G.fld('Dipakai sampai tanggal', G.inp('k_sampai', f.sampai, { type: 'date', chg: 'krp.ubah', attr: 'min="' + esc(f.tgl) + '"' }), '', 'Isi kalau lebih dari satu hari') +
      G.fld('Catatan', G.inp('k_catatan', f.catatan, { chg: 'krp.ubah' })) +
      '<div class="wide" id="k_warn">' + warn(f) + '</div>' +
      '<div class="fleet-actions"><button class="btn primary" type="submit">' + (K.edit ? 'Simpan perubahan' : 'Simpan request') + '</button>' + (K.edit ? G.btn('Batal ubah', 'krp.batalUbah') : G.btn('Kosongkan', 'krp.kosong', { cls: 'ghost' })) + '</div></div></form>';
  }
  function hBasi(r) { var z = basi(r); return z.t.length ? '<div class="note warn kepala"><span>' + esc(z.t.join('. ')) + '.</span>' + (z.bisa && G.canEdit() ? G.btn('Sesuaikan', 'krp.sesuaikan', { cls: 'sm', id: r.id }) : '') + '</div>' : ''; }
  // Kartu di samping form: request hari ini dan besok sekaligus. Dengan panah, tanggal lain dibuka satu per satu
  function besok() { return G.addDays(G.today(), 1); }
  function dekat() { return K.hari === G.today() || K.hari === besok(); }
  function kartuHari() {
    var t = G.today(), b = besok(), dua = dekat();
    function salin(h, l) { var n = daftar(h).length; return G.btn(l + ' (' + n + ')', 'krp.copyHari', { cls: 'success', v: h, dis: !n }); }
    return '<div class="card card-pad" id="krpHari"><div class="salin2">' + salin(t, 'Copy Hari Ini') + salin(b, 'Copy Besok') + (G.canEdit() ? tblPrint(t, 'Hari Ini') + tblPrint(tglP(), 'Tanggal') + tblBatal(t, ' k1') + pilihTgl() : '') + '</div><div class="harih"><button type="button" class="icon-btn" data-act="krp.geser" data-v="-1" aria-label="' + (dua ? 'Kemarin' : 'Hari sebelumnya') + '">‹</button><div class="harit"><b>' + (dua ? 'Hari ini dan besok' : esc(G.fmtHari(K.hari).split(',')[0])) + '</b><span class="muted">' + (dua ? esc(G.fmtShort(t) + ' dan ' + G.fmtShort(b)) : esc(G.fmtDate(K.hari))) + '</span></div><button type="button" class="icon-btn" data-act="krp.geser" data-v="1" aria-label="' + (dua ? 'Lusa' : 'Hari berikutnya') + '">›</button></div>' +
      (dua ? hHari(t, 'Hari ini') + hHari(b, 'Besok') : hHari(K.hari, '')) + '</div>';
  }
  // Hanya surat baru atau yang isinya berubah yang dihitung. Terbuka lagi begitu ada tambahan atau perubahan
  function tblPrint(t, nm, cls) { var n = belumCetak(t).length; return G.btn('Print ' + nm + ' (' + n + ')', 'krp.cetakHari', { cls: 'primary' + (cls || ''), v: t, dis: !n, title: 'Print surat jalan yang baru atau berubah' }); }
  function tblBatal(t, cls) { var n = printAkhir(t).length; return n ? G.btn('Batalkan Print', 'krp.cetakBatal', { cls: 'danger primary' + cls, v: t, title: 'Kembalikan ' + n + ' surat dari print terakhir menjadi belum diprint' }) : ''; }
  // Print untuk tanggal yang dipilih, misalnya SPJ kemarin yang belum sempat diprint. Selama belum dipilih, tanggalnya besok
  function tglP() { return !dekat() ? K.hari : K.tp === G.today() ? K.tp : besok(); }
  function pilihTgl() { return '<label class="k2 tgl-lain"><span>Tanggal yang diprint</span>' + G.inp('k_tglp', tglP(), { type: 'date', chg: 'krp.tglPrint' }) + '</label>' + (tglP() === G.today() ? '' : tblBatal(tglP(), ' k2')); }
  function hCetak(r) {
    var g = berubah(r); if (!G.canEdit() || !bisaCetak(r)) return '';
    return '<div class="krp-ctk small">' + (g.length ? G.badge('Print ulang', 'warn') + '<span>Berubah: ' + esc(g.join(', ')) + '</span>' : r.ctk ? G.badge('Sudah diprint', 'ok') + '<span class="muted">' + esc(G.stampTxt(r.ctk.at)) + '</span>' : G.badge('Belum diprint', 'ro')) +
      G.btn(r.ctk && !g.length ? 'Print lagi' : 'Print', 'krp.cetakSatu', { cls: 'sm', id: r.id }) + '</div>';
  }
  // Request satu tanggal. nama = 'Hari ini' atau 'Besok', kosong untuk tanggal lain
  function hHari(t, nama) {
    var l = daftar(t), j = nama === 'Besok' ? [] : jalan(t);
    return '<section class="krp-hari">' + (nama ? '<h4 class="section-title">' + nama + ', ' + esc(G.fmtHari(t)) + (l.length ? ' (' + l.length + ')' : '') + '</h4>' : l.length ? G.btn('Copy ' + G.fmtShort(t) + ' (' + l.length + ')', 'krp.copyHari', { cls: 'full', v: t }) : '') +
      (l.length ? '<div class="krp-list">' + l.map(function (r, i) {
        return '<div class="krp-it"><pre>' + esc(blok(r, i + 1)) + '</pre><div class="krp-meta small muted">' + esc([r.fungsi, r.user, r.keperluan, r.pax ? r.pax + ' orang' : '', r.status === 'Selesai' ? 'Selesai' : ''].filter(Boolean).join(' · ')) + '</div>' + G.oleh(r, 'krp.sejarah') + hCetak(r) + hBasi(r) + '<div class="fleet-acts">' +
          G.btn('Copy', 'krp.copy', { cls: 'sm', id: r.id }) + G.btn('Surat Jalan', 'krp.surat', { cls: 'sm', id: r.id, title: 'Unduh Surat Perintah Perjalanan' }) + (G.canEdit() ? G.btn('Ubah', 'krp.ubahData', { cls: 'sm', id: r.id }) + G.btn('Pakai lagi', 'krp.salin', { cls: 'sm', id: r.id, title: 'Buat request baru dengan isi yang sama' }) + G.btn('Hapus', 'krp.hapus', { cls: 'sm danger', id: r.id }) : '') + '</div></div>';
      }).join('') + '</div>' : nama ? '<p class="muted small" style="margin:0">Belum ada request ' + nama.toLowerCase() + '.</p>' : '<p class="muted center" style="margin:28px 0">Belum ada request untuk tanggal ini.</p>') +
      (j.length ? '<div class="krp-jalan"><h4 class="section-title">Masih dipakai dari hari sebelumnya (' + j.length + ')</h4><ul class="lst">' + j.map(function (r) { return '<li><span><b>' + esc(r.unit || r.nopol || 'Kendaraan belum ditentukan') + '</b><small class="muted">' + esc([r.sebut, r.rute, r.driver].filter(Boolean).join(' · ')) + '</small></span><span class="small muted">sampai ' + esc(tglPdk(akhir(r))) + (G.canEdit() ? G.btn('Sudah kembali', 'krp.selesai', { cls: 'sm', id: r.id }) : '') + '</span></li>'; }).join('') + '</ul></div>' : '') + '</section>';
  }
  // Bulan sebelumnya ikut dimuat, karena kendaraannya bisa berangkat di akhir bulan lalu. Besok bisa sudah bulan baru
  function muat(t) { return Promise.all(G.uniq([bln0(t), bln(t), bln(G.today()), bln(besok())]).map(function (n) { return DB.get(n); })); }
  async function view(v) {
    K.hari = K.hari || G.today(); K.f = K.f || baru();
    await Promise.all([muatDekat(), muat(K.hari), muatF()]);
    v.innerHTML = '<div class="fleet-grid">' + (G.canEdit() ? form() : '') + '<div class="fleet-side">' + kartuHari() + '</div></div>';
  }
  function muatF() { return Promise.all([muat(K.f.tgl || K.hari), muat(K.f.sampai || K.f.tgl || K.hari)]); }
  function segarHari() { var e = $('#krpHari'); if (e) e.outerHTML = kartuHari(); }
  // Tanda tugas di pilihan kendaraan dan driver mengikuti tanggal yang dipilih. Pilihan yang sedang dibuka tidak diganggu
  function segarPilihan() {
    [['#k_unit', unitOpts(), K.f.unit], ['#k_driver', driverOpts(unit(K.f.unit)), K.f.driver]].forEach(function (x) { var e = $(x[0]); if (e && e !== document.activeElement) e.innerHTML = G.opts(x[1], x[2]); });
    if ($('#k_warn')) $('#k_warn').innerHTML = warn(K.f);
  }
  function segarForm() { var e = $('#krpForm'); if (e) G.tukar(e, form()); }
  function cari(id) { return termuat().filter(function (r) { return r.id === id; })[0]; }

  async function simpan() {
    var f = bacaForm();
    if (!f.fungsi) return G.toast('Pilih fungsi dulu', true);
    if (!f.user) return G.toast('Isi nama user', true);
    if (!f.sebut) return G.toast('Isi kolom Melayani', true);
    if (!f.tgl || !f.jam || !f.asal || !f.tujuan) return G.toast('Lengkapi tanggal, jam, asal, dan tujuan', true);
    if (f.sampai && f.sampai < f.tgl) return G.toast('Tanggal sampai lebih awal dari tanggal berangkat', true);
    if (f.sampai && G.diffDays(f.tgl, f.sampai) > 28) return G.toast('Paling lama 28 hari. Untuk pemakaian tetap, isi Alokasi di Data Kendaraan', true);
    if (f.unit && !f.driver && !(await G.ask('Driver belum dipilih', 'Simpan request ini tanpa driver?', 'Simpan'))) return;
    var rec = { tgl: f.tgl, sampai: f.sampai > f.tgl ? f.sampai : '', jam: f.jam, fungsi: f.fungsi, user: f.user, sebut: f.sebut, keperluan: f.keperluan, pax: f.pax, asal: f.asal, tujuan: f.tujuan, balik: f.balik, rute: rute(f), unit: f.unit, nopol: f.nopol, driver: f.driver, hp: f.hp.replace(/\D/g, ''), catatan: f.catatan };
    // Nomor yang diketik sendiri dicatat, supaya tidak dianggap ketinggalan saat data kendaraan atau driver berubah
    rec.ketik = [rec.unit && rec.nopol !== nopolOf(unit(rec.unit)) ? 'nopol' : '', rec.driver && rec.hp !== (driver(rec.driver) || {}).hp ? 'hp' : ''].filter(Boolean);
    var lama = K.edit ? cari(K.edit) : null, id = K.edit || G.uid('K'), ch = {};
    G.loading('Menyimpan request…');
    try {
      var dasar = await spjAkhir(rec.tgl.slice(0, 4)); if (lama && lama.tgl.slice(0, 4) !== rec.tgl.slice(0, 4)) rec.spj = 0;
      if (lama && bln(lama.tgl) !== bln(rec.tgl)) ch[bln(lama.tgl)] = function (l) { return l.filter(function (r) { return r.id !== id; }); };
      ch[bln(rec.tgl)] = function (l) {
        var urut = l.reduce(function (a, r) { return r.tgl === rec.tgl ? Math.max(a, r.urut) : a; }, 0) + 1, ada = false;
        l = l.map(function (r) { if (r.id !== id) return r; ada = true; return G.cap(Object.assign({}, r, rec, { urut: r.tgl === rec.tgl ? r.urut : urut })); });
        if (!ada) l.push(G.cap(Object.assign({}, lama || { status: 'Terjadwal', dibuat: new Date().toISOString() }, rec, { id: id, urut: urut })));
        return nomori(l, dasar);
      };
      await DB.save(ch, 'kendaraan KRP');
      K.hari = rec.tgl; K.edit = null; K.f = baru();
      G.toast(lama ? 'Perubahan tersimpan' : 'Request tersimpan', false, { l: 'Surat Jalan', fn: function () { surat(id); } });
      await G.render();
      if (root.innerWidth <= 960 && $('#krpHari')) $('#krpHari').scrollIntoView({ block: 'start' });
    } catch (e) { G.toast('Belum tersimpan. ' + e.message, true); } finally { G.loading(false); }
  }
  async function status(id, st) {
    var r = cari(id); if (!r) return;
    var ch = {}; ch[bln(r.tgl)] = function (l) { return l.map(function (x) { return x.id === id ? G.cap(Object.assign({}, x, { status: st })) : x; }); };
    G.loading('Menyimpan…');
    try { await DB.save(ch, 'kendaraan KRP'); G.toast('Status diubah: ' + st); G.bacaIsian(G.route()); G.render(); } catch (e) { G.toast('Belum tersimpan. ' + e.message, true); } finally { G.loading(false); }
  }

  // Surat Perintah Perjalanan dari isi request. Request lama yang belum bernomor diberi nomor dulu
  async function bernomor(t) {
    G.loading('Menyiapkan nomor…');
    try { var dasar = await spjAkhir(t.slice(0, 4)), ch = {}; ch[bln(t)] = function (l) { return nomori(l, dasar); }; await DB.save(ch, 'kendaraan KRP'); G.bacaIsian(G.route()); await G.render(); return true; } catch (e) { G.toast('Nomor belum tersimpan. ' + e.message, true); return false; } finally { G.loading(false); }
  }
  async function surat(id) {
    var r = cari(id); if (!r) return;
    if (!r.spj && G.canEdit()) { if (!(await bernomor(r.tgl))) return; r = cari(id); if (!r) return; }
    return G.pdfJalan('Surat Jalan ' + (r.spj ? 'No ' + noSurat(r).slice(0, 4) + ' ' : '') + r.tgl + (r.driver ? ' ' + r.driver : ''), [dataSurat(r)]);
  }
  function dataSurat(r) {
    var p = ((DB.peek('master') || {}).pekerja || []).filter(function (x) { return x.aktif !== false && /officer facilities/i.test(x.jabatan || ''); })[0];
    return { no: noSurat(r), th: r.tgl.slice(0, 4), driver: r.driver, nopol: r.nopol, unit: r.unit, untuk: 'Melayani ' + r.sebut + (r.keperluan ? ', ' + r.keperluan : ''), dari: r.asal || r.rute.split(' - ')[0], ke: (r.tujuan || r.rute.split(' - ')[1] || '') + (r.balik ? ' (pulang pergi)' : ''), jam: r.jam, tgl: r.tgl, kembali: r.balik ? akhir(r) : '', user: r.user, petugas: p ? p.nama : '' };
  }
  // Print semua surat yang baru atau berubah di satu tanggal, atau satu surat saja (id) walau sudah pernah diprint.
  // Langsung dicatat sudah diprint begitu tombolnya diklik. Kalau print-nya tidak jadi, pengguna menekan Batalkan Print
  async function cetak(t, id) {
    function pilih() { return id ? [cari(id)].filter(Boolean) : belumCetak(t); }
    G.loading('Memeriksa perubahan…');
    try { if (await DB.cek()) { await muat(t); G.bacaIsian(G.route()); await G.render(); } } catch (e) { console.warn(e.message); } finally { G.loading(false); }
    var l = pilih(), isi; if (!l.length) return G.toast('Semua surat jalan sudah diprint');
    if (l.some(function (r) { return !r.spj; })) { if (!(await bernomor(t))) return; l = pilih(); }
    isi = l.map(function (r) { return { id: r.id, s: isiSurat(r) }; });
    var nm = 'Surat Jalan ' + t + (l.length === 1 ? ' No ' + noSurat(l[0]).slice(0, 4) : ''), pdf = await G.pdfJalan(nm, l.map(dataSurat), true); if (!pdf) return;
    isi = isi.filter(function (z) { var r = cari(z.id); return r && (!r.ctk || berubah(r).length); });
    if (isi.length) await tandai(t, isi);
    try { await G.printPdf(pdf, nm); } catch (e) { console.warn(e.message); G.printSelesai(); G.download(new Blob([pdf], { type: 'application/pdf' }), nm + '.pdf', 'Jendela print tidak terbuka. PDF diunduh, silakan print dari sana'); }
  }
  // Tanpa G.cap, supaya peringatan kendaraan atau driver yang berubah (basi) tidak ikut hilang. ctk.lalu = catatan print sebelumnya
  async function catatCetak(t, ubah, pesan) {
    var ch = {}; ch[bln(t)] = function (l) { return l.map(ubah); };
    G.loading('Menyimpan…');
    try { await DB.save(ch, 'kendaraan KRP'); G.bacaIsian(G.route()); G.toast(pesan); await G.render(); } catch (e) { G.toast('Status print belum tersimpan. ' + e.message, true); } finally { G.loading(false); }
  }
  function tandai(t, isi) {
    var at = new Date().toISOString(), by = G.me();
    return catatCetak(t, function (r) { var z = isi.filter(function (x) { return x.id === r.id; })[0]; return z ? Object.assign({}, r, { ctk: Object.assign({ s: z.s, at: at, by: by }, r.ctk ? { lalu: r.ctk } : {}) }) : r; }, isi.length + ' surat jalan dicatat sudah diprint');
  }
  async function batalCetak(t) {
    var l = printAkhir(t); if (!l.length) return;
    return catatCetak(t, function (r) { var z = l.filter(function (x) { return x.id === r.id && r.ctk && x.ctk.at === r.ctk.at; })[0]; if (!z) return r; r = Object.assign({}, r); if (r.ctk.lalu) r.ctk = r.ctk.lalu; else delete r.ctk; return r; }, 'Print dibatalkan. ' + l.length + ' surat jalan kembali belum diprint');
  }

  // Atas permintaan pengguna, request yang tidak jadi langsung dihapus, tanpa status batal. Isinya masih ada di riwayat commit data/
  async function hapus(id) {
    var r = cari(id); if (!r) return;
    if (!(await G.ask('Hapus request ini?', '<p>' + esc(r.sebut + ', ' + r.rute + ', ' + G.fmtDate(r.tgl) + '.') + '</p><p class="muted small">Request hilang dari Riwayat KRP, rekap, dan Export Excel, dan tidak bisa dikembalikan dari website.</p>', 'Hapus request', true))) return;
    var ch = {}; ch[bln(r.tgl)] = function (l) { return l.filter(function (x) { return x.id !== id; }); };
    G.loading('Menghapus…');
    try {
      var th = r.tgl.slice(0, 4); if (r.spj && r.spj === await spjAkhir(th)) ch.master = function (m) { m.krpNo = m.krpNo || {}; m.krpNo[th] = Math.max(m.krpNo[th] || 0, r.spj); return m; };
      await DB.save(ch, 'kendaraan KRP'); G.bacaIsian('krp'); if (K.edit === id) { K.edit = null; K.f = baru(); } G.toast('Request dihapus'); await G.render(); } catch (e) { G.toast('Belum terhapus. ' + e.message, true); } finally { G.loading(false); }
  }

  // Request yang tanggalnya sudah lewat ditandai selesai sekaligus
  async function selesaikan(l) {
    var t = l.map(function (r) { return r.tgl; }).sort(); if (!l.length) return;
    if (!(await G.ask('Tandai ' + l.length + ' request selesai?', '<p>Request yang masih Terjadwal dari ' + esc(G.fmtDate(t[0]) + (t[0] === t[t.length - 1] ? '' : ' sampai ' + G.fmtDate(t[t.length - 1]))) + '.</p><p class="muted small">Kalau ada yang tidak jadi berangkat, hapus dulu request itu di Riwayat KRP.</p>', 'Tandai selesai'))) return;
    G.loading('Menyimpan…');
    try { await DB.save(G.ubahBanyak(l, function (r) { return bln(r.tgl); }, { status: 'Selesai' }), 'kendaraan KRP'); G.toast(l.length + ' request ditandai selesai'); await G.render(); } catch (e) { G.toast('Belum tersimpan. ' + e.message, true); } finally { G.loading(false); }
  }

  // ---------- Riwayat ----------
  // K.bulan berisi satu bulan (krp-2026-12) atau satu tahun (krp-2026)
  function setahun() { return K.bulan.length === 8; }
  function nmBulan() { return setahun() ? 'Tahun ' + K.bulan.slice(4) : G.monthName(K.bulan.slice(4)); }
  function saring() {
    var x = K.flt, tl = lewat(gabung(K.file));
    return gabung(K.file).filter(function (r) { return (!x.status || (x.status === 'lewat' ? tl.indexOf(r) >= 0 : r.status === x.status)) && (!x.fungsi || r.fungsi === x.fungsi) && (!x.unit || r.unit === x.unit) && (!x.q || G.match(x.q, [noSurat(r), r.user, r.sebut, r.driver, r.unit, r.nopol, r.rute, r.keperluan, r.fungsi])); })
      .sort(function (a, b) { return (b.tgl + b.jam).localeCompare(a.tgl + a.jam); });
  }
  // Jumlah perjalanan menurut fungsi, kendaraan, driver, dan tujuan. Yang batal tidak dihitung
  var REKAP = [['Fungsi', 'fungsi'], ['Tujuan', 'tujuan'], ['Kendaraan', 'unit'], ['Driver', 'driver']], KOS = 'Belum diisi';
  function per(l, k) { var o = {}; l.forEach(function (r) { var n = r[k] || KOS; o[n] = (o[n] || 0) + 1; }); return Object.keys(o).map(function (n) { return [n, o[n]]; }).sort(function (a, b) { return (a[0] === KOS) - (b[0] === KOS) || b[1] - a[1] || a[0].localeCompare(b[0]); }); }
  function hRekap(l) {
    if (!l.length) return '<div class="card card-pad">' + G.empty('Belum ada yang bisa direkap', 'Rekap dihitung dari request yang tidak batal.') + '</div>';
    var bl = setahun() ? G.blnDaftar(K.bulan.slice(4) + '-01', K.bulan.slice(4) + '-12') : [];
    return (bl.length ? '<div class="card card-pad"><h4 class="section-title">Perjalanan per bulan</h4>' + G.kolom(bl.map(function (m) { var n = l.filter(function (r) { return r.tgl.slice(0, 7) === m; }).length; return { l: G.blnS(m), v: n, t: G.monthName(m) + '|' + n + ' perjalanan' }; }), 'Perjalanan per bulan ' + nmBulan(), G.nf) + '</div>' : '') +
      '<div class="rekap4">' + REKAP.map(function (z) {
        var a = per(l, z[1]), mx = Math.max.apply(null, a.map(function (x) { return x[1]; })), ks = a[a.length - 1][0] === KOS && a.length > 12 ? a.pop() : null;
        return '<div class="card card-pad"><h4 class="section-title">Per ' + z[0].toLowerCase() + '</h4><ul class="lst bar n">' + a.slice(0, 12).map(function (x) { return '<li><span>' + esc(x[0]) + G.meter(x[1] / mx, x[0] === KOS ? 'abu' : '', x[0] + ' ' + x[1] + ' perjalanan') + '</span><b>' + G.nf(x[1]) + '</b></li>'; }).join('') + '</ul>' + (a.length > 12 || ks ? '<p class="small muted ket2">' + [a.length > 12 ? a.length - 12 + ' lainnya ada di Export Excel.' : '', ks ? ks[1] + ' perjalanan belum diisi ' + z[0].toLowerCase() + 'nya.' : ''].filter(Boolean).join(' ') + '</p>' : '') + '</div>';
      }).join('') + '</div>';
  }
  async function riwayat(v) {
    var ms = await DB.names('krp-'), cur = bln(G.today()), th; if (ms.indexOf(cur) < 0) ms.push(cur); ms.sort().reverse(); th = G.uniq(ms.map(function (m) { return m.slice(0, 8); }));
    if (ms.concat(th).indexOf(K.bulan) < 0) K.bulan = cur;
    K.file = ms.filter(function (m) { return m.indexOf(K.bulan) === 0; }); await Promise.all(K.file.map(function (n) { return DB.get(n); }));
    var all = gabung(K.file), x = K.flt, l = saring(), ak = l.filter(AKTIF), lw = lewat(all), ct = function (s) { return all.filter(function (r) { return r.status === s; }).length; }, tu = per(all.filter(function (r) { return AKTIF(r) && r.unit; }), 'unit')[0];
    v.innerHTML = '<div class="card card-pad toolbar filt">' + G.sel('kr_b', [{ g: 'Per bulan', o: ms.map(function (m) { return [m, G.monthName(m.slice(4))]; }) }, { g: 'Satu tahun', o: th.map(function (t) { return [t, 'Tahun ' + t.slice(4)]; }) }], K.bulan, 'krp.rBulan', '', 'Pilih bulan atau tahun') +
      G.filt('kr_f', 'Semua fungsi', G.uniq(all.map(function (r) { return r.fungsi; })), x.fungsi, 'krp.rF') + G.filt('kr_u', 'Semua kendaraan', G.uniq(all.map(function (r) { return r.unit; })).sort(), x.unit, 'krp.rU') +
      '<input class="input grow" id="kr_q" data-inp="krp.rQ" placeholder="Cari user, driver, tujuan…" value="' + esc(x.q) + '">' + G.btn('Export Excel', 'krp.excel', { cls: 'primary', dis: !all.length }) + '</div>' +
      (G.canEdit() && lw.length ? '<div class="note kepala"><span>' + lw.length + ' request sudah lewat tanggalnya dan masih Terjadwal.</span><span class="fleet-acts">' + G.btn(x.status === 'lewat' ? 'Tampilkan semua' : 'Lihat', 'krp.rS', { cls: 'sm', v: x.status === 'lewat' ? '' : 'lewat' }) + G.btn('Tandai selesai', 'krp.rSelesai', { cls: 'sm primary' }) + '</span></div>' : '') +
      '<div class="kpis">' + G.kpi('Total request', all.length, nmBulan(), 'krp.rS', '', !x.status) + G.kpi('Terjadwal', ct('Terjadwal'), '', 'krp.rS', 'Terjadwal', x.status === 'Terjadwal') + G.kpi('Selesai', ct('Selesai'), '', 'krp.rS', 'Selesai', x.status === 'Selesai') + (ct('Batal') ? G.kpi('Batal', ct('Batal'), '', 'krp.rS', 'Batal', x.status === 'Batal') : '') +
      G.kpi('Sering dipakai', tu ? tu[0] : '-', tu ? tu[1] + ' perjalanan' : '') + '</div><div class="toolbar filt">' + G.chips([['daftar', 'Daftar', l.length], ['rekap', 'Rekap']], K.rt, 'krp.rTab') + '</div>' +
      (K.rt === 'rekap' ? hRekap(ak) : G.table(['Tanggal', 'User', 'Rute', 'Kendaraan', 'Driver', 'Status', ''], l.slice(0, K.lim).map(function (r) {
        return { cls: r.status === 'Batal' ? 'redup' : '', c: ['<b>' + esc(G.fmtShort(r.tgl)) + '</b><div class="small muted">' + esc(r.jam.replace(':', '.')) + ' WIB' + (inap(r) ? '<br>sampai ' + esc(tglPdk(akhir(r))) : '') + (r.spj ? '<br>No. ' + noSurat(r) : '') + '</div>', '<b>' + esc(r.sebut) + '</b><div class="small muted">' + esc(r.user + ' · ' + r.fungsi) + '</div>', esc(r.rute) + (r.keperluan ? '<div class="small muted">' + esc(r.keperluan) + '</div>' : ''), r.unit || r.nopol ? '<b>' + esc(r.unit || r.nopol) + '</b>' + (r.unit && r.nopol ? '<div class="small muted">' + esc(r.nopol) + '</div>' : '') : G.nol, r.driver ? esc(r.driver) + (r.hp ? '<div class="small muted">' + esc(G.hp(r.hp)) + '</div>' : '') : r.status === 'Terjadwal' ? G.badge('Belum ada driver', 'warn') : G.nol, G.badge(r.status, { Selesai: 'ok', Batal: 'bad' }[r.status] || 'ro') + G.oleh(r, 'krp.sejarah'),
          '<div class="fleet-acts">' + G.btn('Copy', 'krp.copy', { cls: 'sm', id: r.id }) + (AKTIF(r) ? G.btn('Surat Jalan', 'krp.surat', { cls: 'sm', id: r.id, title: 'Unduh Surat Perintah Perjalanan' }) : '') + (G.canEdit() ? (r.status === 'Terjadwal' ? G.btn('Selesai', 'krp.selesai', { cls: 'sm', id: r.id }) + G.btn('Ubah', 'krp.ubahData', { cls: 'sm', id: r.id }) : G.btn('Jadwalkan lagi', 'krp.jadwal', { cls: 'sm', id: r.id })) + G.btn('Pakai lagi', 'krp.salin', { cls: 'sm', id: r.id, title: 'Buat request baru dengan isi yang sama' }) + G.btn('Hapus', 'krp.hapus', { cls: 'sm danger', id: r.id }) : '') + '</div>'] };
      }), all.length ? 'Tidak ada request yang cocok dengan filter' : 'Belum ada request di ' + (setahun() ? 'tahun' : 'bulan') + ' ini') + (l.length > K.lim ? '<div class="center" style="padding:14px">' + G.btn('Tampilkan lebih banyak (' + (l.length - K.lim) + ' lagi)', 'krp.rLagi') + '</div>' : ''));
  }

  // ---------- Data kendaraan & driver ----------
  function dataUnit(v) {
    var a = units().filter(function (u) { return u.aktif !== false; }), x = K.uf, ok = a.filter(function (u) { return u.kondisi === 'Operasi'; }), rs = a.filter(function (u) { return u.kondisi !== 'Operasi'; });
    var plat = {}; a.forEach(function (u) { plat[u.nopol] = (plat[u.nopol] || 0) + 1; });
    var habis = drivers().filter(function (d) { return d.aktif !== false && d.sim && d.sim < G.today(); });
    var h = '<div class="toolbar filt">' + G.chips([['unit', 'Kendaraan', a.length], ['driver', 'Driver', drivers().filter(function (d) { return d.aktif !== false; }).length]], K.tab, 'krp.uTab') + '<span class="spacer"></span><input class="input grow" id="ku_q" data-inp="krp.uQ" placeholder="Cari…" value="' + esc(x.q) + '">' + G.btn('Export Excel', 'krp.uExcel', { dis: !a.length }) + (G.canEdit() ? '<label class="btn" tabindex="0" title="File data operasi kendaraan dari vendor, Form Data My Trucking, atau hasil Export Excel">Perbarui dari Excel<input type="file" data-chg="krp.uImpor" accept=".xlsx" hidden></label>' + G.btn(K.tab === 'unit' ? 'Tambah kendaraan' : 'Tambah driver', K.tab === 'unit' ? 'krp.uEdit' : 'krp.dEdit', { cls: 'primary' }) : '') + '</div>';
    if (K.tab === 'unit') {
      var am = (DB.peek('master') || {}).armada; if (am) h += '<p class="small muted ket2">Kondisi menurut file vendor ' + esc(am.tgl ? G.fmtDate(am.tgl) + ', ' : '') + 'dimasukkan ' + esc(G.stampTxt(am.at) + ' oleh ' + am.by) + '.</p>';
      h += '<div class="kpis">' + G.kpi('Semua', a.length, 'unit', 'krp.uK', '', !x.kond) + G.kpi('Siap jalan', ok.length, '', 'krp.uK', 'ok', x.kond === 'ok') + G.kpi('Rusak, ada pengganti', rs.filter(function (u) { return u.ganti; }).length, '', 'krp.uK', 'ganti', x.kond === 'ganti') + G.kpi('Rusak, tanpa pengganti', rs.filter(function (u) { return !u.ganti; }).length, '', 'krp.uK', 'rusak', x.kond === 'rusak') + '</div>';
      h += G.table(['Unit', 'No. polisi', 'Driver', 'Alokasi', 'Kondisi', 'Keterangan'], a.concat(x.kond ? [] : units().filter(function (u) { return u.aktif === false; })).filter(function (u) {
        var k = u.kondisi === 'Operasi' ? 'ok' : u.ganti ? 'ganti' : 'rusak';
        return (!x.kond || x.kond === k) && (!x.q || G.match(x.q, [u.id, u.nopol, u.jenis, u.driver.join(' '), u.alokasi, u.ganti, u.ket]));
      }).map(function (u) {
        return { act: G.canEdit() ? 'krp.uEdit' : '', id: u.id, cls: (G.canEdit() ? 'clickable' : '') + (u.aktif === false ? ' redup' : ''), c: ['<b>' + esc(u.id) + '</b>' + (u.aktif === false ? ' ' + G.badge('nonaktif') : '') + '<div class="small muted">' + esc(u.jenis) + '</div>', '<span class="nowrap">' + esc(u.nopol) + '</span>' + (plat[u.nopol] > 1 ? ' ' + G.badge('nomor ganda', 'warn') : '') + (u.ganti ? '<div class="small muted">Pengganti ' + esc(u.ganti) + '</div>' : ''), esc(u.driver.join(', ')) || G.nol, esc(u.alokasi) || G.nol, G.badge(u.kondisi === 'Operasi' ? 'Siap jalan' : u.rusak || 'Rusak', u.kondisi === 'Operasi' ? 'ok' : u.ganti ? 'warn' : 'bad'), u.ket ? '<span class="small">' + esc(u.ket) + '</span>' : ''] };
      }));
    } else {
      h += (habis.length ? '<div class="note warn">SIM ' + habis.length + ' driver sudah lewat masa berlaku menurut data My Trucking. Kalau SIM-nya sudah diperpanjang, pakai Perbarui dari Excel dengan file My Trucking yang terbaru.</div>' : '') +
        G.table(['Nama', 'No. HP', 'SIM berlaku sampai', 'Unit'], drivers().filter(function (d) { return !x.q || G.match(x.q, [d.nama, d.hp]); }).sort(function (p, q) { return (p.aktif === false) - (q.aktif === false) || p.nama.localeCompare(q.nama); }).map(function (d) {
          var u = a.filter(function (z) { return z.driver.indexOf(d.nama) >= 0; }).map(function (z) { return z.id; });
          return { act: G.canEdit() ? 'krp.dEdit' : '', id: d.id, cls: (G.canEdit() ? 'clickable' : '') + (d.aktif === false ? ' redup' : ''), c: ['<b>' + esc(d.nama) + '</b>' + (d.aktif === false ? ' ' + G.badge('nonaktif') : ''), esc(G.hp(d.hp)), d.sim ? esc(G.fmtShort(d.sim)) + (d.sim < G.today() ? ' ' + G.badge('habis', 'bad') : d.sim < G.addDays(G.today(), 60) ? ' ' + G.badge('segera habis', 'warn') : '') : '-', esc(u.join(', ') || '-')] };
        }));
    }
    v.innerHTML = h;
  }
  function uDrawer(id) {
    var u = unit(id) || { id: '', nopol: '', jenis: 'Double Cabin', driver: [], alokasi: '', kondisi: 'Operasi', rusak: '', ganti: '', ket: '' };
    G.drawer(id ? id : 'Tambah kendaraan', 'Data kendaraan', '<form data-sub="krp.uSimpan" data-id="' + esc(id || '') + '"><div class="fleet-form">' +
      G.fld('No. lambung', G.inp('u_id', u.id, { attr: 'required' + (id ? ' readonly' : ''), ph: 'RTU-51' })) + G.fld('No. polisi', G.inp('u_nopol', u.nopol, { attr: 'required' })) +
      G.fld('Jenis', G.inp('u_jenis', u.jenis, { list: 'u_jl' }) + '<datalist id="u_jl">' + G.uniq(units().map(function (z) { return z.jenis; })).map(function (j) { return '<option value="' + esc(j) + '">'; }).join('') + '</datalist>') + G.fld('Alokasi', G.inp('u_alokasi', u.alokasi)) +
      G.fld('Driver', '<textarea class="input" id="u_driver" rows="3">' + esc(u.driver.join('\n')) + '</textarea>', 'wide', 'Satu nama per baris. Nama paling atas dipilih otomatis saat request.') +
      G.fld('Kondisi', G.sel('u_kondisi', [['Operasi', 'Siap jalan'], ['Rusak', 'Rusak']], u.kondisi)) + G.fld('Jenis kerusakan', G.inp('u_rusak', u.rusak)) +
      G.fld('No. polisi mobil pengganti', G.inp('u_ganti', u.ganti)) + G.fld('Keterangan', G.inp('u_ket', u.ket)) +
      '<div class="fleet-actions"><button class="btn primary" type="submit">' + (u.aktif === false ? 'Simpan dan aktifkan lagi' : 'Simpan') + '</button>' + (id && u.aktif !== false ? G.btn('Nonaktifkan unit', 'krp.uNon', { cls: 'danger', id: id }) : '') + '</div></div></form>');
  }
  function dDrawer(id) {
    var d = drivers().filter(function (z) { return z.id === id; })[0] || { nama: '', hp: '', sim: '' };
    G.drawer(d.nama || 'Tambah driver', 'Data driver', '<form data-sub="krp.dSimpan" data-id="' + esc(id || '') + '"><div class="fleet-form">' + G.fld('Nama', G.inp('d_nama', d.nama, { attr: 'required' }), 'wide') + G.fld('No. HP', G.inp('d_hp', G.hp(d.hp), { mode: 'tel' })) + G.fld('SIM berlaku sampai', G.inp('d_sim', d.sim, { type: 'date' })) +
      '<div class="fleet-actions"><button class="btn primary" type="submit">' + (d.aktif === false ? 'Simpan dan aktifkan lagi' : 'Simpan') + '</button>' + (id && d.aktif !== false ? G.btn('Nonaktifkan driver', 'krp.dNon', { cls: 'danger', id: id }) : '') + '</div></div></form>');
  }
  async function simpanData(ch, msg) {
    G.loading('Menyimpan…');
    try { await DB.save(ch, 'data kendaraan'); G.closeDrawer(); G.toast(msg); G.render(); } catch (e) { return G.toast('Belum tersimpan. ' + e.message, true); } finally { G.loading(false); }
    return cekRequest();
  }
  async function excel() {
    var rows = saring().slice().reverse(); if (!rows.length) return G.toast('Tidak ada data untuk diexport', true);
    var nm = nmBulan(), ak = rows.filter(AKTIF);
    await G.excel('Request KRP ' + nm, [{ nama: 'Request KRP', judul: 'REQUEST KENDARAAN KRP - ' + nm.toUpperCase(), kolom: [['No', 5], ['Tanggal', 13], ['Sampai', 13], ['Pukul', 8], ['Fungsi', 11], ['Nama User', 28], ['Melayani', 22], ['Keperluan', 30], ['Rute', 30], ['Penumpang', 11], ['Unit', 10], ['No. Polisi', 13], ['Driver', 22], ['No. HP', 16], ['Status', 12], ['Catatan', 26], ['No. Surat Jalan', 15]].concat(G.olehK),
      baris: rows.map(function (r, i) { return [i + 1, G.tglX(r.tgl), inap(r) ? G.tglX(akhir(r)) : '', r.jam.replace(':', '.'), r.fungsi, r.user, r.sebut, r.keperluan, r.rute, +r.pax || '', r.unit, r.nopol, r.driver, G.hp(r.hp), r.status, r.catatan, noSurat(r)].concat(G.olehX(r)); }) }].concat(ak.length ? REKAP.map(function (z) {
      return { nama: 'Per ' + z[0], judul: 'PERJALANAN PER ' + z[0].toUpperCase() + ' - ' + nm.toUpperCase(), kolom: [['No', 5], [z[0], 30], ['Perjalanan', 13, '#,##0'], ['Porsi', 10, '0.0%']], baris: per(ak, z[1]).map(function (a, i) { return [i + 1, a[0], a[1], a[1] / ak.length]; }), total: ['', 'Jumlah', ak.length, ''] };
    }) : []));
  }

  function isian() {
    if ($('#krpForm')) bacaForm(); if (!K.f) return null;
    var ubah = !G.samaIsi(K.f, K.edit ? K.asal : Object.assign(baru(), { tgl: K.f.tgl })); return K.edit || ubah ? { f: K.f, edit: K.edit, asal: K.asal, hari: K.hari, ubah: ubah } : null;
  }
  G.formulir('krp', {
    ambil: isian, pasang: function (d) { K.f = d.f; K.edit = d.edit; K.asal = d.asal; K.hari = d.hari; },
    segar: async function () { await Promise.all([muat(K.hari), muatF()]); segarHari(); if ($('#krpForm')) segarPilihan(); },
    hari: function (lama, kini) { var ada = isian(); if (K.bulan === bln(lama)) K.bulan = bln(kini); if (K.hari !== lama) return; K.hari = kini; if (K.f && !ada) K.f = baru(); }
  });
  G.routes.krp = { t: 'Kendaraan KRP', s: 'Request kendaraan dan daftar harian', need: ['master', 'unit'], view: view };
  G.routes['krp-riwayat'] = { t: 'Riwayat KRP', s: 'Rekap request per bulan', need: ['master', 'unit'], view: riwayat };
  G.routes['krp-unit'] = { t: 'Data Kendaraan', s: 'Kondisi unit, alokasi, dan driver', need: ['master', 'unit'], view: dataUnit };
  G.mod.krp = {
    teks: teks, blok: blok, simpan: simpan, excel: excel,
    // Dipakai Beranda
    muat: muatDekat, basi: basi, terdampak: terdampak, cekRequest: cekRequest, hari: daftar, jalan: jalan, akhir: akhir, lewat: function () { return lewat(termuat()); }, nanti: function (a, b) { return termuat().filter(function (r) { return AKTIF(r) && r.tgl >= a && r.tgl <= b; }); }, simHabis: function (r) { var d = driver(r.driver); return d && d.sim && d.sim < akhir(r) ? d.sim : ''; },
    keHari: function (el) { K.hari = el.getAttribute('data-v') || G.today(); location.hash = '#/krp'; }, lihatLewat: function () { var l = lewat(termuat()).map(function (r) { return bln(r.tgl); }).sort(); K.bulan = G.uniq(l).length > 1 && l[0].slice(0, 8) === l[l.length - 1].slice(0, 8) ? l[0].slice(0, 8) : l[0]; K.rt = 'daftar'; K.flt = { status: 'lewat', fungsi: '', unit: '', q: '' }; location.hash = '#/krp-riwayat'; }, selesaiLewat: function () { return selesaikan(lewat(termuat())); },
    ubah: function (el) { var f = bacaForm(); $('#k_rute').textContent = f.tujuan ? rute(f) : ''; $('#k_warn').innerHTML = warn(f); if (el.id === 'k_tgl') $('#k_sampai').min = f.tgl; if (el.id === 'k_tgl' || el.id === 'k_sampai') muatF().then(function () { if ($('#krpForm')) segarPilihan(); }).catch(function (e) { G.toast(e.message, true); }); },
    fungsi: function (el) { var f = bacaForm(); f.fungsi = el.value; f.user = ''; if (f.sebutAuto) f.sebut = ''; f.manual = f.fungsi !== '' && !G.pekerja(f.fungsi).length; segarForm(); },
    user: function (el) {
      var f = bacaForm();
      if (el.value === '*') { f.manual = true; f.user = ''; segarForm(); $('#k_userm').focus(); return; }
      var p = G.orang(el.value, f.fungsi); f.user = el.value; f.sebut = sebutan(p, f.user, f.fungsi); f.sebutAuto = true;
      if (p && p.unit && !f.unit && (unit(p.unit) || { aktif: false }).aktif !== false) pilihUnit(f, p.unit);
      segarForm();
    },
    userm: function () { var f = bacaForm(); if (f.sebutAuto || !f.sebut) { f.sebut = sebutan(null, f.user, f.fungsi); $('#k_sebut').value = f.sebut; } },
    sebut: function (el) { K.f.sebut = el.value; K.f.sebutAuto = !el.value; },
    daftar: function () { var f = bacaForm(); f.manual = false; f.user = ''; segarForm(); },
    unit: function (el) { pilihUnit(bacaForm(), el.value); segarForm(); },
    driver: function (el) { var f = bacaForm(); f.driver = el.value; f.hp = (driver(f.driver) || {}).hp || ''; segarForm(); },
    kosong: function () { K.f = baru(); segarForm(); },
    batalUbah: function () { K.edit = null; K.f = baru(); segarForm(); },
    tglPrint: async function (el) { var t = el.value; if (t && !/^20\d\d-/.test(t)) return; K.tp = t; K.hari = t || G.today(); await muat(K.hari); segarHari(); },
    geser: async function (el) { var n = +el.getAttribute('data-v'); K.hari = G.addDays(dekat() ? (n > 0 ? besok() : G.today()) : K.hari, n); K.tp = ''; await muat(K.hari); if (!K.edit && K.f && !K.f.user && !K.f.tujuan) { K.f.tgl = K.hari; segarForm(); } segarHari(); },
    copyHari: function (el) { var t = el.getAttribute('data-v'); return G.copy(teks(t), 'Daftar ' + G.fmtDate(t) + ' tersalin'); },
    copy: function (el) { var r = cari(el.getAttribute('data-id')); if (r) { var i = daftar(r.tgl).map(function (x) { return x.id; }).indexOf(r.id); return G.copy('Tgl ' + G.dmy(r.tgl) + '\n\n' + blok(r, i < 0 ? 1 : i + 1), 'Request tersalin'); } },
    ubahData: async function (el) {
      var r = cari(el.getAttribute('data-id')); if (!r || !(await G.bolehTimpa('krp'))) return;
      K.edit = r.id; K.f = Object.assign(baru(), r, { manual: !G.orang(r.user), sebutAuto: false, hp: G.hp(r.hp) }); K.asal = Object.assign({}, K.f); K.hari = r.tgl;
      if (G.route() === 'krp') { segarForm(); segarHari(); $('#krpForm').scrollIntoView({ block: 'start' }); } else location.hash = '#/krp';
    },
    // Request baru dengan isi yang sama. Nomor polisi dan nomor HP memakai data terbaru, unit dan driver yang sudah nonaktif tidak ikut
    salin: async function (el) {
      var r = cari(el.getAttribute('data-id')), t = G.today(), u, d; if (!r || !(await G.bolehTimpa('krp'))) return;
      u = unit(r.unit); d = driver(r.driver); K.edit = null; K.hari = r.tgl < t ? t : G.addDays(r.tgl, 1); K.f = baru(); ['jam', 'fungsi', 'user', 'sebut', 'keperluan', 'pax', 'asal', 'tujuan', 'balik', 'unit', 'driver', 'catatan'].forEach(function (k) { K.f[k] = r[k]; });
      Object.assign(K.f, { manual: !G.orang(r.user), sebutAuto: false, nopol: u ? nopolOf(u) : r.nopol, hp: G.hp((d || {}).hp || r.hp) });
      if (u && u.aktif === false) K.f.unit = K.f.nopol = ''; if (d && d.aktif === false) K.f.driver = K.f.hp = '';
      if (G.route() === 'krp') { await muat(K.hari); segarForm(); segarHari(); $('#krpForm').scrollIntoView({ block: 'start' }); } else location.hash = '#/krp'; G.toast('Periksa tanggalnya, lalu simpan');
    },
    cetakHari: function (el) { return cetak(el.getAttribute('data-v')); }, cetakSatu: function (el) { var r = cari(el.getAttribute('data-id')); return r && cetak(r.tgl, r.id); },
    sejarah: function (el) { var r = cari(el.getAttribute('data-id')); if (r) G.drawer(r.sebut, esc(G.fmtHari(r.tgl)) + (r.spj ? ' · No. ' + noSurat(r) : ''), '<p style="margin:0 0 14px">' + esc(r.rute + (r.driver ? ', driver ' + r.driver : '')) + '</p>' + G.sejarah(r)); },
    cetakBatal: function (el) { return batalCetak(el.getAttribute('data-v')); },
    sesuaikan: async function (el) {
      var r = cari(el.getAttribute('data-id')), b = r && basi(r).b, ch = {}; if (!r) return;
      ch[bln(r.tgl)] = function (l) { return l.map(function (x) { return x.id === r.id ? G.cap(Object.assign({}, x, b)) : x; }); };
      G.loading('Menyimpan…');
      try { await DB.save(ch, 'kendaraan KRP'); G.bacaIsian(G.route()); if (K.edit === r.id) Object.assign(K.f, b); G.toast('Request disesuaikan. Kirim ulang bila daftarnya sudah dibagikan.'); G.render(); } catch (e) { G.toast('Belum tersimpan. ' + e.message, true); } finally { G.loading(false); }
    },
    hapus: function (el) { return hapus(el.getAttribute('data-id')); }, surat: function (el) { return surat(el.getAttribute('data-id')); }, selesai: function (el) { return status(el.getAttribute('data-id'), 'Selesai'); }, jadwal: function (el) { return status(el.getAttribute('data-id'), 'Terjadwal'); },
    rBulan: function (el) { K.bulan = el.value; K.lim = 80; K.flt = { status: '', fungsi: '', unit: '', q: '' }; G.render(); }, rF: function (el) { K.flt.fungsi = el.value; K.lim = 80; G.render(); }, rU: function (el) { K.flt.unit = el.value; K.lim = 80; G.render(); }, rS: function (el) { K.flt.status = el.getAttribute('data-v'); K.lim = 80; G.render(); }, rQ: function (el) { K.flt.q = el.value; K.lim = 80; G.renderKeep(el); },
    rTab: function (el) { K.rt = el.getAttribute('data-v'); G.render(); }, rLagi: function () { K.lim += 160; G.renderKeep(); }, rSelesai: function () { return selesaikan(lewat(gabung(K.file))); },
    uTab: function (el) { K.tab = el.getAttribute('data-v'); K.uf.q = ''; G.render(); }, uK: function (el) { K.uf.kond = el.getAttribute('data-v'); G.render(); }, uQ: function (el) { K.uf.q = el.value; G.renderKeep(el); },
    uExcel: function () {
      var u = units().filter(function (z) { return z.aktif !== false; }), d = drivers().filter(function (z) { return z.aktif !== false; }).sort(function (p, q) { return p.nama.localeCompare(q.nama); });
      return G.excel('Data Kendaraan Rantau ' + G.today(), [{ nama: 'Kendaraan', judul: 'DATA KENDARAAN KRP - RANTAU FIELD', kolom: [['No', 6], ['Unit', 11], ['No. Polisi', 14], ['Jenis', 18], ['Driver', 34], ['Alokasi', 26], ['Kondisi', 13], ['Kerusakan', 24], ['Mobil pengganti', 16], ['Keterangan', 34]], baris: u.map(function (z, i) { return [i + 1, z.id, z.nopol, z.jenis, z.driver.join(', '), z.alokasi, z.kondisi === 'Operasi' ? 'Siap jalan' : 'Rusak', z.rusak, z.ganti, z.ket]; }) },
        { nama: 'Driver', judul: 'DATA DRIVER - RANTAU FIELD', kolom: [['No', 6], ['Nama', 32], ['No. HP', 17], ['SIM berlaku sampai', 18], ['Unit', 24]], baris: d.map(function (z, i) { return [i + 1, z.nama, G.hp(z.hp), G.tglX(z.sim), u.filter(function (y) { return y.driver.indexOf(z.nama) >= 0; }).map(function (y) { return y.id; }).join(', ')]; }) }]);
    },
    uEdit: function (el) { uDrawer(el.getAttribute('data-id')); }, dEdit: function (el) { dDrawer(el.getAttribute('data-id')); },
    uSimpan: async function (el) {
      var id = el.getAttribute('data-id'), r = { id: id || G.val('u_id').toUpperCase(), nopol: G.val('u_nopol').toUpperCase(), jenis: G.val('u_jenis'), alokasi: G.val('u_alokasi'), driver: G.uniq(G.val('u_driver').split('\n').map(function (s) { return s.trim(); })), kondisi: G.val('u_kondisi'), rusak: G.val('u_rusak'), ganti: G.val('u_ganti').toUpperCase(), ket: G.val('u_ket'), aktif: true };
      if (!id && unit(r.id)) return G.toast('No. lambung ' + r.id + ' sudah ada', true);
      // Nama ditulis seperti di daftar driver. Yang belum terdaftar ditanyakan dulu, siapa tahu salah ketik
      function kenal(n) { return drivers().filter(function (d) { return G.norm(d.nama) === G.norm(n); })[0]; }
      r.driver = G.uniq(r.driver.map(function (n) { return (kenal(n) || { nama: n }).nama; })); var baru1 = r.driver.filter(function (n) { return !kenal(n); }), ch = {};
      if (baru1.length && !(await G.ask('Daftarkan driver baru?', '<p><b>' + esc(baru1.join(', ')) + '</b> belum ada di daftar driver. Kalau ejaannya sudah benar, namanya didaftarkan sekalian. Nomor HP diisi di tab Driver.</p>', 'Daftarkan'))) return;
      if (baru1.length) ch.master = function (m) { baru1.forEach(function (n) { m.driver.push(G.cap({ id: G.uid('D'), nama: n, hp: '', sim: '', aktif: true })); }); return m; };
      return simpanData(Object.assign(ch, { unit: function (l) { if (!id) return l.concat([G.cap(r)]); return l.map(function (u) { return u.id === id ? G.cap(Object.assign({}, u, r)) : u; }); } }), r.id + ' tersimpan');
    },
    uNon: async function (el) { var id = el.getAttribute('data-id'); if (await G.ask('Nonaktifkan ' + id + '?', 'Unit tidak muncul lagi di pilihan request. Datanya tetap tersimpan.', 'Nonaktifkan', true)) return simpanData({ unit: function (l) { return l.map(function (u) { return u.id === id ? G.cap(Object.assign({}, u, { aktif: false })) : u; }); } }, id + ' dinonaktifkan'); },
    dSimpan: function (el) {
      var id = el.getAttribute('data-id'), r = { nama: G.val('d_nama'), hp: G.val('d_hp').replace(/\D/g, ''), sim: G.val('d_sim'), aktif: true }, old = drivers().filter(function (d) { return d.id === id; })[0], kb = drivers().filter(function (d) { return d.id !== id && G.norm(d.nama) === G.norm(r.nama); })[0];
      if (kb && !(old && old.nama === r.nama)) return G.toast(kb.nama + ' sudah ada di daftar driver' + (kb.aktif === false ? ', tetapi nonaktif. Buka namanya untuk mengaktifkan lagi' : ''), true);
      var ch = { master: function (m) { if (id) m.driver = m.driver.map(function (d) { return d.id === id ? G.cap(Object.assign(d, r)) : d; }); else m.driver.push(G.cap(Object.assign({ id: G.uid('D') }, r))); return m; } };
      if (old && old.nama !== r.nama) ch.unit = function (l) { l.forEach(function (u) { u.driver = u.driver.map(function (n) { return n === old.nama ? r.nama : n; }); }); return l; };
      return simpanData(ch, r.nama + ' tersimpan');
    },
    dNon: async function (el) { var id = el.getAttribute('data-id'); if (await G.ask('Nonaktifkan driver ini?', 'Nama tidak muncul lagi di pilihan driver. Datanya tetap tersimpan.', 'Nonaktifkan', true)) return simpanData({ master: function (m) { m.driver.forEach(function (d) { if (d.id === id) G.cap(d).aktif = false; }); return m; } }, 'Driver dinonaktifkan'); }
  };
})(typeof self !== 'undefined' ? self : this);
