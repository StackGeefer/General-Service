/*
 * Reservasi pekerjaan: satu mesin untuk menu Layanan Service, Listrik dan AC, Perbaikan LTC, serta ATK & Inventaris (juga Cleaning Service dan Babat, yang disembunyikan).
 * Isinya form, daftar harian dengan Copy, penyelesaian pekerjaan, dan menu Riwayat yang dipakai bersama dengan Rapat Tatap Muka.
 *  - reservasi-<menu>-YYYY : satu baris per reservasi, YYYY = tahun tanggal mulai
 *      jns             jenis pekerjaan
 *      tgl, tgl2, jam  jadwal
 *      l               lokasi [{ i: id lokasi, n: nama, a: area, v: volume rencana, r: volume yang dikerjakan }]
 *      b               rincian [{ i, n, lk, uk, s, q: jumlah, h: harga satuan, r: jumlah yang diterima, no: nomor resi }]
 *      sls             hasil { tgl, oleh, foto, ket }, diisi saat pekerjaan selesai
 * Tiap menu mendaftarkan jenis pekerjaannya lewat G.rsv.daftar(). Rekap bulanan menu itu membaca reservasi yang selesai.
 */
(function (root) {
  'use strict';
  var G = root.GS, esc = G.esc, $ = G.$, M = {}, MAKS = 60, RW = 'pelayanan-riwayat', STOK = '*stok';
  // Riwayat: m = bagian yang dibuka, bln = bulan yang dipakai semua bagian
  var P = { m: '', bln: '' };
  // Bagian Riwayat dari luar mesin ini, mis. rapat, dan urutan bagiannya. Menu dengan c.fitur hanya tampil bila dinyalakan di Pengaturan
  var LUAR = {}, URUT = ['layanan', 'rapat', 'listrik', 'perbaikan', 'atk'];
  function hidup(c) { return !c.fitur || G.fitur(c.fitur); }
  function bagian() { return URUT.concat(Object.keys(M).filter(function (k) { return URUT.indexOf(k) < 0; })).filter(function (k) { return LUAR[k] || (M[k] && hidup(M[k])); }); }

  // Di form, layanannya dari alamat halaman. Di Riwayat, dari bagian yang dibuka
  function C() { return M[G.route()] || M[P.m]; }
  function jn(c, k) { return c.jenis.filter(function (j) { return j.k === k; })[0] || c.jenis[0]; }
  function berkas(c, t) { return 'reservasi-' + c.id + '-' + String(t).slice(0, 4); }
  function semua(c) { return Object.keys(c.thn).reduce(function (a, y) { return a.concat(DB.peek(berkas(c, y)) || []); }, []); }
  function satu(c, id) { return semua(c).filter(function (r) { return r.id === id; })[0]; }
  function akhir(r) { return r.tgl2 || r.tgl; }
  function aktif(r) { return r.status !== 'Batal'; }
  function telat(r) { return r.status === 'Terjadwal' && akhir(r) < G.today(); }
  function jml(a) { return a.reduce(function (s, x) { return s + (+x || 0); }, 0); }
  function urut(a, b) { return a.tgl.localeCompare(b.tgl) || (a.no || 0) - (b.no || 0); }
  // Volume atau jumlah: hasil bila sudah selesai, rencana bila belum
  function isi(r, x) { return +(r.status === 'Selesai' && x.r != null ? x.r : x.q != null ? x.q : x.v) || 0; }
  function baris(r) { return (r.l || []).concat(r.b || []); }
  // Lokasi atau barang yang ternyata belum dikerjakan saat reservasi ditandai selesai
  function sisa(r, x) { return r.status === 'Selesai' && x.r === 0; }
  // Tahun sebelum dan sesudahnya ikut dimuat, supaya pekerjaan di sekitar pergantian tahun tetap terbaca
  async function muat(c, bln) {
    [G.today(), c.S.hari, bln].forEach(function (t) { if (t) [-1, 0, 1].forEach(function (n) { c.thn[+t.slice(0, 4) + n] = 1; }); });
    await Promise.all(Object.keys(c.thn).map(function (y) { return DB.get(berkas(c, y)); }).concat((c.perlu || []).map(function (n) { return DB.get(n); })));
  }
  function diHari(c, t) { return semua(c).filter(function (r) { return aktif(r) && r.tgl <= t && akhir(r) >= t; }).sort(urut); }
  function kepala(c, r) { var j = jn(c, r.jns); return j.judul ? r.judul : j.kepala ? j.kepala(r) : j.t; }
  function peminta(r) { return [r.user, r.fungsi ? '(' + r.fungsi + ')' : ''].filter(Boolean).join(' '); }
  function jadwal(r) { return G.dmy(r.tgl) + (r.tgl2 ? ' sd ' + G.dmy(r.tgl2) : ''); }

  // ---------- Teks Copy ----------
  // Rumah di jalan yang sama digabung: "Jln. Contoh No. 1, 2, 5"
  function gabung(l) {
    var o = [], by = {};
    l.forEach(function (x) {
      var m = x.n.match(/^(.+?)\s+No\.?\s*(\S+)$/i), z = m && by[m[1]];
      if (z) { z.no.push(m[2]); z.v += x.v; } else { z = { n: x.n, v: x.v, d: m && m[1], no: m ? [m[2]] : [] }; if (m) by[m[1]] = z; o.push(z); }
    });
    return o.map(function (z) { return [z.no.length > 1 ? z.d + ' No. ' + z.no.join(', ') : z.n, z.v]; });
  }
  function rinciL(j, r) { return gabung((r.l || []).filter(function (x) { return !sisa(r, x); }).map(function (x) { return { n: x.n, v: j.sat ? isi(r, x) : 0 }; })).map(function (x) { return x[0] + (x[1] ? ', ' + G.nf(x[1]) + ' ' + j.sat : ''); }); }
  function rinciB(j, r) { return (r.b || []).filter(function (x) { return !sisa(r, x); }).map(function (x) { return j.txt ? j.txt(x, isi(r, x)) : x.n + ', ' + G.nf(isi(r, x)) + ' ' + (x.s || '') + (x.lk ? ', ' + x.lk : ''); }); }
  function rinci(j, r) { return j.lokasi ? rinciL(j, r) : rinciB(j, r); }
  function total(j, r) { return j.lokasi && j.sat ? jml((r.l || []).map(function (x) { return isi(r, x); })) : 0; }
  function blok(c, r, i) {
    var j = jn(c, r.jns), d = rinci(j, r), t = total(j, r), k = [['Prioritas', r.prio && 'Mendesak'], ['Kegiatan', j.keg && r.keg], [j.lok || 'Lokasi', r.lok], ['Penghuni', r.huni], ['Tanggal', r.tgl2 && jadwal(r)], ['Pukul', r.jam && r.jam.replace(':', '.') + ' wib'], ['Zona', r.zona], ['Petugas', r.pic], ['Peminta', peminta(r)], ['Hp No', r.hp && G.hp(r.hp)], ['Catatan', r.ket]].filter(function (a) { return a[1]; });
    return (i ? i + '. ' : '') + kepala(c, r) + '\n' + d.map(function (s) { return ' - ' + s + '\n'; }).join('') + (t && d.length > 1 ? ' Total ' + G.nf(t) + ' ' + j.sat + '\n' : '') + '\n' + k.map(function (a) { return a[0] + ' : ' + a[1]; }).join('\n');
  }
  function teks(c, t) { return 'Request ' + c.nama + ' ' + G.dmy(t) + '\n\n' + diHari(c, t).map(function (r, i) { return blok(c, r, i + 1); }).join('\n\n'); }

  // ---------- Form ----------
  // Satuan dan harga barang: dari daftar harga, atau dari pemakaian terakhir barang yang sama
  function kenal(c, j, v) {
    var x; if (!v || !j.harga) return null;
    // Harga di daftar kontrak didahulukan dari harga pemakaian terakhir
    x = j.katalog && j.katalog().filter(function (z) { return z.n === v; })[0]; if (x) return x;
    if (!j.nama) semua(c).filter(function (r) { return r.jns === j.k && aktif(r); }).sort(urut).forEach(function (r) { (r.b || []).forEach(function (b) { if (b.n === v && b.h) x = b; }); });
    return x || (j.kenal && j.kenal(v)) || null;
  }
  // Isi awal yang tidak punya kolom di form, mis. satuan batang untuk pohon
  function tetap(j) { var o = {}; Object.keys(j.baru || {}).forEach(function (k) { if (!j.kolom.some(function (z) { return z.k === k; })) o[k] = j.baru[k]; }); return o; }
  function barisBaru(c, j) { var x = Object.assign({ i: '', n: '', lk: '', uk: '', q: '', s: '', h: '' }, j.baru), z = kenal(c, j, x.n); if (z) { x.h = x.h || z.h; x.s = x.s || z.s; } return x; }
  // Form Permohonan (j.mohon): isian tambahan, susunannya seperti Rapat Tatap Muka.
  // Pembebanan dan penanda tangan mengikuti permohonan terakhir untuk pekerjaan yang sama
  var MOHON = ['minta', 'jab', 'kepada', 'perihal', 'cc', 'gl', 'wbs', 'setuju', 'setujuj', 'proses', 'prosesj'], INGAT = ['kepada', 'cc', 'gl', 'wbs', 'setuju', 'setujuj'];
  function rapatSet() { return (DB.peek('master') || {}).rapat || {}; }
  function perihalAuto(c, k, sft) { var h = kepala(c, { jns: k, sft: sft }); return 'Permohonan ' + h.charAt(0).toLowerCase() + h.slice(1); }
  function awalMohon(c, j) {
    var s = rapatSet(), p = s.proses || {}, o = { minta: G.today(), jab: '', kepada: s.kepada || '', perihal: perihalAuto(c, j.k), cc: '', gl: '', wbs: '', setuju: '', setujuj: '', proses: p.nama || '', prosesj: p.jab || '' };
    var l = semua(c).filter(function (r) { return r.jns === j.k && r.minta && aktif(r); }).sort(urut).pop(); if (l) INGAT.forEach(function (k) { o[k] = l[k] || ''; }); return o;
  }
  // Jabatan peminta dari Data Pekerja. Yang memproses tidak boleh orang yang sama dengan peminta
  function isiMohon(c, f) {
    if (!jn(c, f.jns).mohon) return f; var s = rapatSet(), a = s.proses || {}, b = s.proses2, p = G.orang(f.user, f.fungsi);
    f.jab = p ? p.jabatan || '' : ''; if (b && f.user && f.user === a.nama && f.proses === a.nama) { f.proses = b.nama; f.prosesj = b.jab; } else if (b && f.user !== a.nama && f.proses === b.nama) { f.proses = a.nama; f.prosesj = a.jab; }
    ['jab', 'proses', 'prosesj'].forEach(function (k) { var e = $('#rsvForm #r_' + k); if (e) e.value = f[k] || ''; }); return f;
  }
  function baru(c, k) {
    var j = jn(c, k || c.S.jns), p = j.gs && G.orang((c.atur(G.today().slice(0, 7)).ttd || {}).was);
    return Object.assign({ jns: j.k, tgl: c.S.hari || G.today(), tgl2: '', jam: '', judul: '', keg: '', lok: j.lokAwal || '', prio: '', fungsi: p ? p.fungsi : '', user: p ? p.nama : '', manual: false, hp: '', nomor: '', pic: '', zona: '', ket: '', l: [], b: j.lokasi || j.katalog ? [] : [barisBaru(c, j)] }, j.mohon ? awalMohon(c, j) : {});
  }
  // Baris dari reservasi lama disesuaikan dengan kolom form yang sekarang
  function siapkan(c, f) { var j = jn(c, f.jns); if (j.siapkan) f.b.forEach(j.siapkan); }
  // Isi awal reservasi baru yang mengikuti reservasi lama. Hasil, catatan, nomor surat, dan nomor resi tidak ikut
  function turunan(c, r, tgl) {
    var f = Object.assign(baru(c, r.jns), { tgl: tgl, manual: !G.orang(r.user) });
    ['fungsi', 'user', 'hp', 'judul', 'keg', 'lok', 'pic', 'zona', 'jam'].concat(jn(c, r.jns).mohon ? MOHON.slice(1) : []).forEach(function (k) { if (r[k]) f[k] = r[k]; }); if (!r.jab) isiMohon(c, f);
    ['l', 'b'].forEach(function (k) { if ((r[k] || []).length) f[k] = r[k].map(function (x) { return Object.assign({}, x, { r: undefined, no: undefined }); }); }); siapkan(c, f); return f;
  }
  function pasangForm(c, f) { bersih(c); c.S.edit = null; c.S.jns = f.jns; c.S.f = f; }
  function baca(c) {
    var f = c.S.f; if (!$('#rsvForm')) return f;
    ['tgl', 'tgl2', 'jam', 'judul', 'keg', 'lok', 'hp', 'nomor', 'pic', 'zona', 'prio', 'ket', 'fungsi'].concat(jn(c, f.jns).mohon ? MOHON : []).forEach(function (k) { if ($('#r_' + k)) f[k] = G.val('r_' + k); });
    if (f.manual && $('#r_userm')) f.user = G.val('r_userm');
    if ($('#rBaris')) f.b = G.$$('#rBaris .baris').map(function (d) {
      var x = tetap(jn(c, f.jns)), z = JSON.parse(d.getAttribute('data-hasil') || 'null'); G.$$('[data-k]', d).forEach(function (e) { var v = e.value.trim(); x[e.getAttribute('data-k')] = e.hasAttribute('inputmode') && v ? G.angka(v) : v; });
      if (z && z.kd === (x.i || x.n)) ['n', 'r', 'no'].forEach(function (k) { if (x[k] == null && z[k] != null) x[k] = z[k]; }); return x;
    });
    return f;
  }
  // Isian yang pernah dipakai muncul lagi sebagai saran
  function pernah(c, j, k, dalam) { return G.uniq(semua(c).filter(function (r) { return r.jns === j.k; }).sort(urut).reverse().reduce(function (a, r) { return a.concat(dalam ? (r.b || []).map(function (x) { return x[k]; }) : [r[k]]); }, [])).slice(0, 40); }
  function dl(id, a) { return '<datalist id="' + id + '">' + G.uniq(a).map(function (x) { return '<option value="' + esc(x) + '">'; }).join('') + '</datalist>'; }
  function saran(s, v) { return (typeof s === 'function' ? s(v) : s) || []; }

  function barisH(c, j, x) {
    var z = kenal(c, j, j.katalog ? x.n : x.i || x.n) || {}, kd = x.i || x.n;
    // Hasil dan nomor resi tidak punya kolom di form ini, jadi dititipkan di barisnya supaya tidak hilang saat disimpan
    return '<div class="baris"' + (kd ? ' data-hasil="' + esc(JSON.stringify({ kd: kd, n: x.n, r: x.r, no: x.no })) + '"' : '') + '>' + j.kolom.map(function (k) {
      var v = x[k.k] == null ? '' : x[k.k], at = ' data-k="' + k.k + '" style="--w:' + k.w + ';--hp:' + (k.hp || k.w) + '" aria-label="' + esc(k.t) + '" data-chg="rsv.baris"' + (k.num ? ' data-inp="rsv.ketik"' : '') + (k.k === 'h' && v && v === z.h ? ' data-auto="' + esc(G.nf(v)) + '"' : '');
      return k.o ? '<select class="select sm"' + at + '>' + G.opts(saran(k.o, v), v) + '</select>' : '<input class="input sm"' + at + ' value="' + esc(k.num && v !== '' ? G.nf(v) : v) + '" placeholder="' + esc(k.t) + '"' + (k.num ? ' inputmode="decimal"' : '') + (k.saran ? ' list="r_dl_' + k.k + '"' : '') + ' autocomplete="off">';
    }).join('') + '<button type="button" class="icon-btn" data-act="rsv.hapusBaris" aria-label="Hapus baris ini">×</button></div>';
  }
  function hBaris(c, j) {
    return (j.katalog ? hKatalog(c, j) : '') + '<div class="wide"><div class="fleet-fld"><span>' + esc(j.barisT || 'Rincian') + '</span></div><div id="rBaris"' + (j.katalogKosong ? ' data-kosong="' + esc(j.katalogKosong) + '"' : '') + '>' + c.S.f.b.map(function (x) { return barisH(c, j, x); }).join('') + '</div>' + G.btn(j.tambah || 'Tambah baris', 'rsv.tambahBaris', { cls: 'sm' }) +
      j.kolom.filter(function (k) { return k.saran; }).map(function (k) { return dl('r_dl_' + k.k, pernah(c, j, k.k, true).concat(saran(k.saran))); }).join('') + '</div>';
  }

  // Pekerjaan atau material dari daftar kontrak: cari atau pilih kelompok, lalu centang. Tiap yang dicentang menjadi satu baris rincian
  // Yang cocok dengan nama pekerjaannya di atas, lalu yang hanya cocok dengan nama kelompoknya
  function cocokK(c, j) { var S = c.S; var l = j.katalog().filter(function (x) { return (!S.g || (S.g === STOK ? x.stok > 0 : x.g === S.g)) && (!S.q || G.match(S.q, [x.n, x.g])); }), a = S.q ? l.filter(function (x) { return G.match(S.q, [x.n]); }) : l; return a.length === l.length ? l : a.concat(l.filter(function (x) { return a.indexOf(x) < 0; })); }
  function hDaftarK(c, j) {
    var S = c.S, l = cocokK(c, j), on = {}; S.f.b.forEach(function (x) { on[x.n] = 1; });
    if (!l.length) return '<p class="muted center" style="margin:14px 0">' + (j.katalog().length ? 'Tidak ada yang cocok. Pakai tombol Tulis sendiri di bawah.' : 'Daftarnya belum dimuat. Pakai tombol Tulis sendiri di bawah.') + '</p>';
    return '<div class="plist" role="group" aria-label="' + esc(j.katalogT) + '">' + l.slice(0, MAKS).map(function (x) {
      return '<label class="pl"><input type="checkbox" data-chg="rsv.katalog" data-id="' + esc(x.id) + '"' + (on[x.n] ? ' checked' : '') + '><span>' + esc(x.n) + (S.g && S.g !== STOK && !x.th ? '' : '<small class="muted">' + esc([S.g && S.g !== STOK ? '' : x.g, x.th ? 'harga ' + x.th : ''].filter(Boolean).join(', ')) + '</small>') + '</span><b>' + (x.h ? G.rp(x.h) : '') + '<small class="muted">per ' + esc(x.s) + (j.stok ? ', stok ' + (x.stok > 0 ? '<b>' + G.nf(x.stok) + '</b>' : x.stok === 0 ? '<span class="kurang">0</span>' : '-') : '') + '</small></b></label>';
    }).join('') + '</div>' + (l.length > MAKS ? '<p class="small muted ket2">' + (l.length - MAKS) + ' lainnya belum tampil. Persempit pencarian atau pilih kelompoknya.</p>' : '');
  }
  function hKatalog(c, j) {
    var gr = G.uniq(j.katalog().map(function (x) { return x.g; }));
    return '<div class="wide pilihan">' + (j.stok ? '<div class="kepala"><div class="fleet-fld"><span>' + esc(j.katalogT) + '</span></div>' + G.btn('Harga dan stok', j.stok, { cls: 'sm', v: j.k }) + '</div>' : '<div class="fleet-fld"><span>' + esc(j.katalogT) + '</span></div>') + '<div class="combo"><input class="input" type="search" id="r_q" value="' + esc(c.S.q) + '" placeholder="' + esc(j.cariPh) + '" data-inp="rsv.cari" aria-label="' + esc(j.katalogT) + '">' + (gr.length > 1 ? G.filt('r_g', 'Semua kelompok', (j.stok ? [[STOK, 'Data stok: yang ada di gudang']] : []).concat(gr), c.S.g, 'rsv.grup') : '') + '</div><div id="rDaftar">' + hDaftarK(c, j) + '</div></div>';
  }

  // Lokasi dipilih dari daftar: saring area dan kelompok, cari nama jalan, lalu centang
  function kamus(c, j) { return c.lokasi().filter(function (x) { return j.area.indexOf(x.a) >= 0; }); }
  function cocok(c, j) { var S = c.S; return kamus(c, j).filter(function (x) { return (!S.a || j.area.indexOf(S.a) < 0 || x.a === S.a) && (!S.g || x.g === S.g) && (!S.q || G.match(S.q, [x.n, x.s, x.g])); }); }
  function jejak(c) {
    var o = {}; semua(c).filter(function (r) { return aktif(r) && r.id !== c.S.edit; }).forEach(function (r) { var t = r.status === 'Selesai' ? (r.sls || {}).tgl || r.tgl : r.tgl; (r.l || []).forEach(function (x) { if (!o[x.i] || o[x.i].t < t) o[x.i] = { t: t, s: r.status, j: r.jns }; }); }); return o;
  }
  function hDaftar(c, j) {
    var l = cocok(c, j), on = {}, jj = jejak(c); c.S.f.l.forEach(function (x) { on[x.i] = 1; });
    return (l.length ? '<div class="plist" role="group" aria-label="Pilih lokasi">' + l.slice(0, MAKS).map(function (x) {
      var e = jj[x.id];
      return '<label class="pl"><input type="checkbox" data-chg="rsv.pilih" data-id="' + esc(x.id) + '"' + (on[x.id] ? ' checked' : '') + '><span>' + esc(x.n) + (e ? '<small class="' + (e.s === 'Selesai' ? 'muted' : 'kurang') + '">' + (e.s === 'Selesai' ? 'terakhir ' : 'sudah dijadwalkan ') + G.fmtShort(e.t) + '</small>' : '') + '</span>' + (j.sat && x.v ? '<b>' + G.nf(x.v) + ' ' + j.sat + '</b>' : '') + '</label>';
    }).join('') + '</div>' : '<p class="muted center" style="margin:14px 0">Tidak ada lokasi yang cocok.</p>') +
      '<div class="toolbar pk">' + (l.length > 1 ? G.btn('Pilih semua (' + l.length + ')', 'rsv.semua', { cls: 'sm' }) : '') + (c.lokasiBaru ? G.btn('Lokasi belum ada di daftar', 'rsv.lokBaru', { cls: 'sm ghost' }) : '') + (l.length > MAKS ? '<span class="small muted">' + (l.length - MAKS) + ' lokasi lain belum tampil. Persempit pencarian.</span>' : '') + '</div>';
  }
  function hPilih(c, j) {
    var l = c.S.f.l; if (!l.length) return '';
    return '<div class="kepala"><b>' + l.length + ' lokasi dipilih' + (j.sat ? ', ' + G.nf(jml(l.map(function (x) { return x.v; }))) + ' ' + j.sat : '') + '</b>' + G.btn('Kosongkan pilihan', 'rsv.lepas', { cls: 'sm ghost' }) + '</div><div class="dipilih">' + l.map(function (x) {
      return '<div><span>' + esc(x.n) + '</span>' + (j.sat ? '<input class="input sm num" inputmode="decimal" value="' + (x.v ? G.nf(x.v) : '') + '" placeholder="volume" data-chg="rsv.vol" data-id="' + esc(x.i) + '" aria-label="Volume ' + esc(x.n) + '"><i>' + j.sat + '</i>' : '') + '<button type="button" class="icon-btn" data-act="rsv.lepas" data-id="' + esc(x.i) + '" aria-label="Lepas ' + esc(x.n) + '">×</button></div>';
    }).join('') + '</div>';
  }
  function hLokasi(c, j) {
    var S = c.S, ar = c.area.filter(function (a) { return j.area.indexOf(a[0]) >= 0; }), gr;
    if (S.a && j.area.indexOf(S.a) < 0) S.a = ''; gr = G.uniq(kamus(c, j).filter(function (x) { return !S.a || x.a === S.a; }).map(function (x) { return x.g; }));
    return '<div class="wide pilihan"><div class="fleet-fld"><span>' + esc(j.lokT || 'Lokasi') + '</span></div>' + (ar.length > 1 ? G.chips([['', 'Semua area']].concat(ar), S.a, 'rsv.area') : '') +
      '<div class="combo"><input class="input" type="search" id="r_q" value="' + esc(S.q) + '" placeholder="' + esc(j.cariPh || 'Cari lokasi…') + '" data-inp="rsv.cari" aria-label="Cari lokasi">' + (gr.length > 1 ? G.filt('r_g', 'Semua kelompok', gr, S.g, 'rsv.grup') : '') + '</div><div id="rDaftar">' + hDaftar(c, j) + '</div><div id="rPilih">' + hPilih(c, j) + '</div></div>';
  }

  function hUser(f) { return f.manual ? '<span class="combo">' + G.inp('r_userm', f.user, { ph: 'Ketik nama' }) + G.btn('Pilih dari daftar', 'rsv.daftarUser', { cls: 'sm' }) + '</span>' : G.sel('r_user', G.userOpts(f.fungsi), f.user, 'rsv.user'); }
  function info(c) {
    var f = c.S.f, j = jn(c, f.jns), w = [], jj = jejak(c), rp = nilai(j, f), h = (c.info && !j.lokDulu ? c.info(f, j) : '') + (rp ? '<div class="note hitung"><div class="ukur"><span>Perkiraan biaya</span><b>' + G.rp(rp) + '</b></div></div>' : '');
    if (f.tgl && f.tgl < G.today() && !c.S.edit) w.push('Tanggal yang dipilih sudah lewat.');
    if (f.tgl2 && f.tgl2 < f.tgl) w.push('Sampai tanggal lebih awal dari tanggal mulai.');
    var dobel = f.l.filter(function (x) { var e = jj[x.i]; return e && e.j === f.jns && (e.s === 'Terjadwal' || Math.abs(G.diffDays(e.t, f.tgl || G.today())) < (j.jeda || 7)); });
    if (dobel.length) w.push(dobel.slice(0, 3).map(function (x) { return x.n + (jj[x.i].s === 'Selesai' ? ' baru dikerjakan ' : ' sudah dijadwalkan ') + G.fmtShort(jj[x.i].t); }).join(', ') + (dobel.length > 3 ? ', dan ' + (dobel.length - 3) + ' lokasi lain' : '') + '.');
    return h + (w.length ? '<div class="note warn"><ul>' + w.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>' : '');
  }
  // Pilihan jenis. Jenis dengan g yang sama satu tombol, pilihannya muncul di baris kedua. lama = hanya untuk reservasi yang sudah ada
  function hJenis(c, f, j) {
    if (c.S.edit) return '<div class="jenis">' + G.chips([[j.k, j.p || j.t]], j.k, 'rsv.jenis') + '</div>';
    var ada = {}, l = c.jenis.filter(function (x) { return !x.lama; }), a = l.filter(function (x) { var g = x.g || x.k, y = ada[g]; ada[g] = 1; return !y; }).map(function (x) { return [x.g && x.g === j.g ? j.k : x.k, x.g || x.p || x.t]; });
    return '<div class="jenis">' + G.chips(a, f.jns, 'rsv.jenis').replace(/^(<div[^>]*>)/, function (m) { return m + (c.tautan || []).map(function (z) { return '<a class="chip-toggle lain" href="' + z[0] + '">' + esc(z[1]) + ' ›</a>'; }).join(''); }) +
      (j.g ? '<div class="jenis2">' + G.chips(l.filter(function (x) { return x.g === j.g; }).map(function (x) { return [x.k, x.p || x.t]; }), f.jns, 'rsv.jenis') + '</div>' : '') + '</div>';
  }
  function hMohon(f, w) {
    function i(k, lb, cls) { return w(lb, G.inp('r_' + k, f[k]), cls); }
    return '<details class="wide lipat"><summary>Pembebanan dan tanda tangan</summary><div class="fleet-form">' + i('kepada', 'Kepada', 'wide') + i('perihal', 'Perihal', 'wide') + i('cc', 'Cost Center') + i('gl', 'G/L Account') + i('wbs', 'WBS / Internal Order', 'wide') + i('setuju', 'Disetujui oleh (opsional)') + i('setujuj', 'Jabatan penyetuju') + i('proses', 'Diproses oleh') + i('prosesj', 'Jabatan pemroses') + '</div></details>';
  }
  function hLok(c, j, f) { return G.fld(j.lok, G.inp('r_lok', f.lok, { list: 'r_dl_lok', ph: j.lokPh, chg: 'rsv.lok', attr: 'data-inp="rsv.ketik"' }) + dl('r_dl_lok', pernah(c, j, 'lok').concat(saran(j.saranLok))), 'wide') + (j.lokDulu ? '<div class="wide" id="rLokInfo">' + c.info(f, j) + '</div>' : ''); }
  function form(c) {
    var S = c.S, f = S.f, j = jn(c, f.jns), w = G.fld, mh = j.mohon;
    var fg = w(mh ? 'Fungsi pemohon' : 'Fungsi peminta', G.sel('r_fungsi', [['', 'Pilih fungsi…']].concat(G.fungsiList([f.fungsi])), f.fungsi, 'rsv.fungsi')), us = w(mh ? 'Diajukan oleh' : 'Nama peminta', '<span id="rUser">' + hUser(f) + '</span>');
    return '<form class="card card-pad" id="rsvForm" data-sub="rsv.simpan"><h4 class="section-title">' + (S.edit ? 'Ubah reservasi No. ' + esc(f.no) : (mh ? 'Permohonan ' : 'Reservasi ') + esc(c.nama)) + '</h4>' + hJenis(c, f, j) + (j.no ? '<h4 class="jenis-t">' + esc((j.no ? j.no + '. ' : '') + (j.judulT || j.t)) + '</h4>' : '') + '<div class="fleet-form">' +
      (j.lok && j.lokDulu ? hLok(c, j, f) : '') + (mh ? w('Tanggal permintaan', G.inp('r_minta', f.minta, { type: 'date', attr: 'required' })) + fg + us + w('Jabatan', G.inp('r_jab', f.jab)) : '') +
      w(j.barang ? 'Tanggal dibutuhkan' : mh ? 'Tanggal pelaksanaan' : 'Tanggal', G.inp('r_tgl', f.tgl, { type: 'date', chg: 'rsv.ubah', attr: 'required' })) + (j.barang ? '' : w('Sampai tanggal', G.inp('r_tgl2', f.tgl2, { type: 'date', chg: 'rsv.ubah' }), '', 'Kosongkan bila satu hari')) +
      (j.judul ? w(j.judul, G.inp('r_judul', f.judul, { list: 'r_dl_judul', ph: 'Mis. ' + j.contoh }) + dl('r_dl_judul', saran(j.saranJudul).concat(pernah(c, j, 'judul'))), 'wide') : '') +
      (j.keg ? w(j.keg, G.inp('r_keg', f.keg, { list: 'r_dl_keg', ph: j.kegPh }) + dl('r_dl_keg', pernah(c, j, 'keg')), 'wide') : '') +
      (j.lokasi ? hLokasi(c, j) : '') +
      (j.lok && !j.lokDulu ? hLok(c, j, f) : '') +
      (j.lokasi ? '' : hBaris(c, j)) +
      (j.prio ? w('Prioritas', G.sel('r_prio', [['', 'Biasa'], ['1', 'Mendesak']], f.prio)) : '') + (j.jam ? w('Pukul (WIB)', G.inp('r_jam', f.jam, { type: 'time' })) : '') + (j.zona ? w('Zona', G.sel('r_zona', [['', 'Pilih zona…'], ['1', 'Zona 1'], ['2', 'Zona 2'], ['3', 'Zona 3'], ['4', 'Zona 4']], f.zona)) : '') + (j.pic ? w(j.pic, G.inp('r_pic', f.pic, { list: 'r_dl_pic' }) + dl('r_dl_pic', pernah(c, j, 'pic'))) : '') +
      (mh ? '' : fg + us) + w(mh ? 'No. HP pemohon' : 'No. HP peminta', G.inp('r_hp', G.hp(f.hp), { mode: 'tel' })) + (j.tanpaNomor || mh ? '' : w('Nomor surat', G.inp('r_nomor', f.nomor, { ph: 'Boleh dikosongkan' }), '', 'Angka di depan /' + esc(kodeSurat()) + '/' + (f.tgl || G.today()).slice(0, 4))) +
      w('Catatan', G.inp('r_ket', f.ket), 'wide') + (mh ? hMohon(f, w) : '') + '<div class="wide" id="rInfo">' + info(c) + '</div>' +
      '<div class="fleet-actions"><button class="btn primary" type="submit">' + (S.edit ? 'Simpan perubahan' : 'Simpan reservasi') + '</button>' + (S.edit ? G.btn('Batal ubah', 'rsv.batalUbah') : G.btn('Kosongkan', 'rsv.kosong', { cls: 'ghost' })) + '</div></div></form>';
  }

  // ---------- Daftar harian ----------
  function tombol(c, r, penuh) {
    var ed = G.canEdit(), o = { cls: 'sm', id: r.id };
    return (ed && r.status === 'Terjadwal' ? G.btn('Selesai', 'rsv.hasil', { cls: 'sm success', id: r.id }) : '') + (ed && r.status === 'Selesai' ? G.btn('Ubah hasil', 'rsv.hasil', o) : '') + (aktif(r) ? G.btn('Copy', 'rsv.copy', o) + (penuh ? G.btn('PDF', 'rsv.pdf', o) : '') : '') +
      (ed && penuh && aktif(r) ? G.btn('Ubah', 'rsv.ubahData', o) : '') + (ed && penuh ? G.btn('Pakai lagi', 'rsv.salin', { cls: 'sm', id: r.id, title: 'Buat reservasi baru dengan isi yang sama' }) : '') + (ed && penuh ? r.status === 'Terjadwal' ? G.btn('Batalkan', 'rsv.batal', { cls: 'sm danger', id: r.id }) : G.btn('Jadwalkan lagi', 'rsv.jadwal', o) : '');
  }
  function lencana(r) { return (r.prio && r.status === 'Terjadwal' ? G.badge('Mendesak', 'bad') + ' ' : '') + (telat(r) ? G.badge('Lewat jadwal', 'warn') : G.badge(r.status, { Selesai: 'ok', Batal: 'bad' }[r.status] || 'ro')); }
  function kartuHari(c) {
    var t = c.S.hari, l = diHari(c, t), ini = t === G.today();
    return '<div class="card card-pad" id="rsvHari"><div class="harih"><button type="button" class="icon-btn" data-act="rsv.geser" data-v="-1" aria-label="Hari sebelumnya">‹</button><div class="harit"><b>' + (ini ? 'Hari ini' : esc(G.fmtHari(t).split(',')[0])) + '</b><span class="muted">' + esc(G.fmtDate(t)) + '</span></div><button type="button" class="icon-btn" data-act="rsv.geser" data-v="1" aria-label="Hari berikutnya">›</button></div>' +
      (l.length ? G.btn('Copy ' + (ini ? 'Hari Ini' : G.fmtShort(t)) + ' (' + l.length + ')', 'rsv.copyHari', { cls: 'success full' }) + '<div class="krp-list">' + l.map(function (r, i) {
        return '<div class="krp-it"><pre' + (baris(r).length > 12 ? ' class="panjang" tabindex="0"' : '') + '>' + esc(blok(c, r, i + 1)) + '</pre><div class="krp-meta small muted">No. ' + r.no + ' ' + lencana(r) + '</div><div class="fleet-acts">' + tombol(c, r, true) + '</div></div>';
      }).join('') + '</div>' : '<p class="muted center" style="margin:28px 0">Belum ada reservasi untuk tanggal ini.</p>') + '</div>';
  }
  // Semua yang masih terjadwal, seperti Rapat mendatang. Yang lewat jadwal dipisah di bawahnya
  function kartuBuka(c) {
    var l = semua(c).filter(function (r) { return r.status === 'Terjadwal'; }).sort(function (a, b) { return (a.tgl + (a.jam || '')).localeCompare(b.tgl + (b.jam || '')) || (a.no || 0) - (b.no || 0); }), lw = l.filter(telat), dt = l.filter(function (r) { return !telat(r); });
    function isi(a) {
      return '<div class="fleet-day">' + a.slice(0, 12).map(function (r) {
        var d = rinci(jn(c, r.jns), r), jd = kepala(c, r);
        return G.barisDekat({ id: r.id, v: c.id, act: 'rsv.bukaDari', copy: 'rsv.copy', judul: jd, ket: [r.lok, r.huni, d.slice(0, 2).join('; ') + (d.length > 2 ? '; dan ' + (d.length - 2) + ' lainnya' : ''), peminta(r)].filter(Boolean).join(' · '), tgl: G.fmtShort(r.tgl), tanda: r.prio ? '<br>' + G.badge('Mendesak', 'bad') : '' });
      }).join('') + '</div>' + (a.length > 12 ? '<p class="small muted ket2">' + (a.length - 12) + ' lainnya ada di menu Riwayat.</p>' : '');
    }
    return '<div id="rsvBuka"><div class="card card-pad"><h4 class="section-title">' + esc(c.nama) + ' mendatang (' + dt.length + ')</h4>' + (dt.length ? isi(dt) : '<p class="muted small" style="margin:0">Belum ada reservasi untuk hari ini dan seterusnya.</p>') + '</div>' +
      (lw.length ? '<div class="card card-pad"><h4 class="section-title">Lewat jadwal, belum selesai (' + lw.length + ')</h4>' + isi(lw) + '</div>' : '') + '</div>';
  }
  function segarSisi(c) { $('#rsvHari').outerHTML = kartuHari(c); $('#rsvBuka').outerHTML = kartuBuka(c); }
  function segarForm(c) { var e = $('#rsvForm'); if (e) G.tukar(e, form(c)); }
  function segarInfo(c) { baca(c); var e = $('#rInfo'); if (e) e.innerHTML = info(c); e = $('#rLokInfo'); if (e) e.innerHTML = c.info(c.S.f, jn(c, c.S.f.jns)); }
  // Hanya isi pilihannya yang diganti, supaya kolom yang sedang diklik tidak hilang
  function segarPilihan(j, f) { j.kolom.forEach(function (k) { if (k.o) G.$$('#rBaris [data-k="' + k.k + '"]').forEach(function (e, i) { var v = (f.b[i] || {})[k.k] || ''; e.innerHTML = G.opts(saran(k.o, v), v); }); }); }
  function segarDaftar(c) { var j = jn(c, c.S.f.jns); $('#rDaftar').innerHTML = (j.katalog ? hDaftarK : hDaftar)(c, j); }
  function segarPilih(c) { $('#rPilih').innerHTML = hPilih(c, jn(c, c.S.f.jns)); segarInfo(c); }
  async function view(c, v) {
    c.S.hari = c.S.hari || G.today(); if (!G.adaDraf()) P.m = c.id; await Promise.all((c.data || []).map(function (n) { return DB.get(n); }).concat([muat(c)]));
    c.S.f = c.S.f || baru(c);
    v.innerHTML = '<div class="fleet-grid">' + (G.canEdit() ? form(c) : '') + '<div class="fleet-side">' + kartuHari(c) + kartuBuka(c) + '</div></div>';
  }

  // ---------- Simpan ----------
  async function tulis(c, ch, msg) {
    G.loading('Menyimpan…');
    try { await DB.save(ch, 'reservasi ' + c.nama.toLowerCase()); G.toast(msg); return true; } catch (e) { G.toast('Belum tersimpan. ' + e.message, true); return false; } finally { G.loading(false); }
  }
  function ganti(c, r, o) { var ch = {}; ch[berkas(c, r.tgl)] = function (l) { return l.map(function (x) { return x.id === r.id ? G.cap(Object.assign({}, x, o)) : x; }); }; return ch; }
  // Perubahan status atau hasil, beserta data lain yang ikut berubah
  function berubah(c, r, o) { if (c.turut) o = Object.assign({}, o, c.turut(Object.assign({}, r, o), r)); return Object.assign(ganti(c, r, o), c.ikut ? c.ikut(Object.assign({}, r, o), r) : {}); }
  function ada(x) { return !!(x.n || x.i || x.lk); }
  function periksa(c, f, j) {
    var b = f.b.filter(ada), kr = '';
    if (!f.tgl) return 'Isi tanggalnya'; if (f.tgl2 && f.tgl2 < f.tgl) return 'Sampai tanggal lebih awal dari tanggal mulai';
    if (j.judul && !f.judul) return 'Isi ' + j.judul.toLowerCase(); if (j.kegWajib && !f.keg) return 'Isi ' + j.keg.toLowerCase();
    if (j.lokasi && !f.l.length && !(j.lok && f.lok)) return 'Pilih lokasinya';
    if (j.lokWajib && !f.lok) return j.lok === 'Lokasi' ? 'Isi lokasinya' : 'Pilih ' + j.lok + ' mana dulu';
    if (!j.lokasi && !b.length) return j.katalog ? j.katalogT + ' dulu' : 'Isi rinciannya';
    if (!j.lokasi) j.kolom.some(function (k) { if (k.wajib && b.some(function (x) { return x[k.k] === '' || x[k.k] == null; })) kr = k.t; return kr; }); if (kr) return 'Isi ' + kr.toLowerCase() + ' di tiap baris';
    if (!j.lokasi && b.some(function (x) { return !(x.q > 0) || isNaN(x.h || 0); })) return 'Isi jumlah tiap baris dengan angka';
    if (!f.fungsi) return 'Pilih fungsi peminta'; if (!f.user) return 'Isi nama peminta';
    return '';
  }
  async function simpan() {
    var c = C(), S = c.S, f = baca(c), j = jn(c, f.jns), er = periksa(c, f, j); if (er) return G.toast(er, true);
    var lama = S.edit ? satu(c, S.edit) : null, id = S.edit || G.uid('R'), ch = {}, rec = { jns: f.jns, tgl: f.tgl, tgl2: f.tgl2 && f.tgl2 !== f.tgl ? f.tgl2 : '', fungsi: f.fungsi, user: f.user, hp: f.hp.replace(/\D/g, ''), nomor: f.nomor, ket: f.ket };
    ['jam', 'judul', 'keg', 'lok', 'pic', 'zona', 'prio'].forEach(function (k) { if (j[k]) rec[k] = f[k]; });
    if (j.mohon) MOHON.forEach(function (k) { rec[k] = f[k] || ''; });
    if (j.lokasi) rec.l = f.l; else rec.b = f.b.filter(ada).map(function (x) { var o = {}; Object.keys(x).forEach(function (k) { if (x[k] !== '') o[k] = x[k]; }); if (j.nama) o.n = j.nama(x); return o; });
    if (c.lengkapi) c.lengkapi(rec);
    var kini = Object.assign({ status: 'Terjadwal' }, lama, rec, { id: id }); if (c.turut) Object.assign(rec, c.turut(kini, lama));
    if (lama && berkas(c, lama.tgl) !== berkas(c, rec.tgl)) ch[berkas(c, lama.tgl)] = function (l) { return l.filter(function (r) { return r.id !== id; }); };
    ch[berkas(c, rec.tgl)] = function (l) {
      var ubah = false, no = l.reduce(function (a, r) { return Math.max(a, +r.no || 0); }, 0) + 1;
      l = l.map(function (r) { if (r.id !== id) return r; ubah = true; return G.cap(Object.assign({}, r, rec)); });
      if (!ubah) l.push(G.cap(Object.assign({ status: 'Terjadwal', dibuat: G.today() }, lama || {}, rec, { id: id, no: no })));
      return l;
    };
    if (c.ikut) Object.assign(ch, c.ikut(Object.assign(kini, rec), lama));
    if (!(await tulis(c, ch, lama ? 'Perubahan tersimpan' : 'Reservasi tersimpan'))) return;
    S.hari = rec.tgl; S.edit = null; S.jns = f.jns; S.q = ''; S.f = baru(c, f.jns); await G.render();
    if (root.innerWidth <= 960 && $('#rsvHari')) $('#rsvHari').scrollIntoView({ block: 'start' });
  }
  async function status(id, st) {
    var c = C(), r = satu(c, id); if (!r) return;
    if (st === 'Batal' && !(await G.ask('Batalkan reservasi ini?', '<p>' + esc(kepala(c, r) + ', ' + G.fmtDate(r.tgl)) + '.</p><p class="muted small">Reservasi tidak dihapus. Data tetap ada di Riwayat dan bisa dijadwalkan lagi.</p>', 'Batalkan reservasi', true))) return;
    if (await tulis(c, berubah(c, r, { status: st }), st === 'Batal' ? 'Reservasi dibatalkan' : 'Reservasi dijadwalkan lagi')) { G.closeDrawer(); G.bacaIsian(G.route()); return G.render(); }
  }

  // ---------- Hasil pekerjaan ----------
  function formHasil(c, r) {
    var j = jn(c, r.jns), s = r.sls || {}, w = G.fld, t = s.tgl || (akhir(r) < G.today() ? akhir(r) : G.today()), h = '';
    function n(k, i, v, lb, ph) { return '<input class="input sm num" inputmode="decimal" data-h="' + k + '" data-n="' + i + '" value="' + (v ? G.nf(v) : '') + '" placeholder="' + (ph || '') + '" aria-label="' + esc(lb) + '">'; }
    if (j.lokasi && j.sat && r.l.length) h = '<div class="wide"><div class="fleet-fld"><span>Volume yang dikerjakan (' + j.sat + ')</span></div><div class="dipilih hasil">' + r.l.map(function (x, i) { return '<div><span>' + esc(x.n) + (x.v ? '<small class="muted">rencana ' + G.nf(x.v) + '</small>' : '') + '</span>' + n('r', i, x.r != null ? x.r : x.v, 'Volume ' + x.n) + '</div>'; }).join('') + '</div><p class="small muted ket2">Kosongkan lokasi yang belum dikerjakan.</p></div>';
    if (!j.lokasi) h = '<div class="wide"><div class="fleet-fld"><span>' + (j.harga ? 'Jumlah dan harga satuan' : 'Jumlah yang dikerjakan') + '</span></div><div class="dipilih hasil' + (j.harga ? ' dg' : '') + '">' + r.b.map(function (x, i) { return '<div><span>' + esc(j.txt ? j.txt(x, x.q) : x.n) + (x.lk && !j.txt ? '<small class="muted">' + esc(x.lk) + '</small>' : '') + '</span>' + n('r', i, x.r != null ? x.r : x.q, 'Jumlah ' + x.n, 'jumlah') + (j.harga ? n('h', i, x.h, 'Harga satuan ' + x.n, 'harga') : '') + (j.resi ? '<input class="input sm resi" data-h="no" data-n="' + i + '" value="' + esc(x.no || '') + '" placeholder="Nomor resi" aria-label="Nomor resi ' + esc(x.n) + '">' : '') + '</div>'; }).join('') + '</div></div>';
    G.drawer((r.status === 'Selesai' ? 'Hasil pekerjaan No. ' : 'Selesaikan No. ') + r.no, esc(kepala(c, r) + ', ' + G.fmtShort(r.tgl)), '<form data-sub="rsv.hasilSimpan" data-id="' + esc(r.id) + '"><div class="fleet-form">' + w('Tanggal selesai', G.inp('h_tgl', t, { type: 'date', attr: 'required' })) + w('Diperiksa oleh', G.inp('h_oleh', s.oleh || (c.atur(r.tgl.slice(0, 7)).ttd || {}).was || G.me())) + h +
      (j.foto ? w('Foto sebelum, sedang, dan sesudah', G.sel('h_foto', [['', 'Belum lengkap'], ['1', 'Sudah lengkap']], s.foto ? '1' : ''), 'wide') : '') + w('Catatan hasil', G.inp('h_ket', s.ket), 'wide') + '<div class="fleet-actions"><button class="btn primary" type="submit">' + (r.status === 'Selesai' ? 'Simpan hasil' : 'Simpan dan tandai selesai') + '</button></div></div></form>');
  }
  async function hasilSimpan(el) {
    var c = C(), r = satu(c, el.getAttribute('data-id')), j = jn(c, r.jns), k = j.lokasi ? 'l' : 'b', a = JSON.parse(JSON.stringify(r[k] || [])), salah = false, o = { status: 'Selesai', sls: { tgl: G.val('h_tgl'), oleh: G.val('h_oleh'), foto: j.foto ? G.val('h_foto') === '1' : undefined, ket: G.val('h_ket') } };
    G.$$('[data-h]', el).forEach(function (e) { var q = e.getAttribute('data-h'), v = q === 'no' ? e.value.trim() : G.angka(e.value), x = a[+e.getAttribute('data-n')]; if (q !== 'no') { e.classList.toggle('salah', !(v >= 0)); if (!(v >= 0)) salah = true; } x[q] = v; });
    if (salah) return G.toast('Angka tidak terbaca. Contoh: 1.250,5', true); if (!o.sls.tgl) return G.toast('Isi tanggal selesai', true); if (o.sls.tgl > G.today()) return G.toast('Tanggal selesai tidak boleh melewati hari ini', true);
    if ((j.sat || !j.lokasi) && a.length && !jml(a.map(function (x) { return x.r; }))) return G.toast('Isi volume atau jumlah yang dikerjakan', true);
    var baru1 = r.status !== 'Selesai', ss = a.filter(function (x) { return x.r === 0; });
    o[k] = a; if (!(await tulis(c, berubah(c, r, o), 'No. ' + r.no + ' selesai'))) return; G.closeDrawer(); G.bacaIsian(G.route());
    // Yang belum dikerjakan disiapkan di form, tinggal pilih tanggal barunya
    if (baru1 && ss.length && await G.ask('Jadwalkan yang belum dikerjakan?', '<p>' + ss.length + (j.lokasi ? ' lokasi' : ' baris') + ' belum dikerjakan: ' + esc(ss.slice(0, 5).map(function (x) { return x.n; }).join(', ')) + (ss.length > 5 ? ', dan lainnya' : '') + '.</p>', 'Siapkan reservasi')) {
      if (!(await G.bolehTimpa(c.id))) return G.render();
      o = {}; o[k] = ss; pasangForm(c, Object.assign(turunan(c, Object.assign({}, r, o), G.addDays(G.today(), 1)), { ket: 'Lanjutan reservasi No. ' + r.no })); if (G.route() !== c.id) { location.hash = '#/' + c.id; return; }
    }
    return G.render();
  }

  // ---------- Riwayat ----------
  function saring(c, bln) {
    var x = c.S.flt;
    return semua(c).filter(function (r) { return r.tgl.slice(0, 7) === bln && (!x.status || (x.status === 'lewat' ? telat(r) : x.status === 'foto' ? tanpaFoto(c, r) : r.status === x.status)) && (!x.jns || r.jns === x.jns) && (!x.fungsi || r.fungsi === x.fungsi) && (!x.q || G.match(x.q, [r.no, kepala(c, r), r.keg, r.lok, r.huni, r.user, r.fungsi, r.pic, r.ket].concat(baris(r).map(function (b) { return b.n + ' ' + (b.lk || ''); })))); })
      .sort(function (a, b) { return urut(b, a); });
  }
  function tanpaFoto(c, r) { return r.status === 'Selesai' && jn(c, r.jns).foto && !(r.sls || {}).foto; }
  function riwayat(c, bln) {
    var all = semua(c).filter(function (r) { return r.tgl.slice(0, 7) === bln; }), x = c.S.flt, l = saring(c, bln), foto = all.filter(function (r) { return tanpaFoto(c, r); }).length;
    function n(s) { return all.filter(function (r) { return r.status === s; }).length; }
    function k(t, v, s) { return G.kpi(t, v, '', 'rsv.fStatus', s, x.status === s); }
    return '<div class="kpis">' + G.kpi('Semua reservasi', all.length, G.monthName(bln), 'rsv.fStatus', '', !x.status) + k('Terjadwal', n('Terjadwal'), 'Terjadwal') + k('Lewat jadwal', all.filter(telat).length, 'lewat') + k('Selesai', n('Selesai'), 'Selesai') + (c.jenis.some(function (j) { return j.foto; }) ? k('Foto belum lengkap', foto, 'foto') : '') + k('Batal', n('Batal'), 'Batal') + '</div>' +
      '<div class="toolbar filt">' + (c.jenis.length > 1 ? G.filt('rr_j', 'Semua pekerjaan', c.jenis.map(function (j) { return [j.k, j.t]; }), x.jns, 'rsv.fJenis') : '') + G.filt('rr_f', 'Semua fungsi', G.uniq(all.map(function (r) { return r.fungsi; })), x.fungsi, 'rsv.fFungsi') + '<input class="input grow" type="search" id="rr_q" data-inp="rsv.fCari" placeholder="Cari lokasi, barang, peminta…" value="' + esc(x.q) + '" aria-label="Cari reservasi"></div>' +
      G.table(['No.', 'Tanggal', 'Pekerjaan', 'Rincian', 'Peminta', 'Status', ''], l.map(function (r) {
        var j = jn(c, r.jns), d = rinci(j, r), t = total(j, r), v = nilai(j, r), s = r.sls || {};
        return { act: 'rsv.lihat', id: r.id, cls: 'clickable' + (aktif(r) ? '' : ' redup'), c: [String(r.no), '<div><b class="nowrap">' + esc(G.fmtShort(r.tgl)) + '</b>' + (r.tgl2 ? '<div class="small muted">sampai ' + esc(G.fmtShort(r.tgl2)) + '</div>' : r.jam ? '<div class="small muted">' + esc(r.jam.replace(':', '.')) + ' WIB</div>' : '') + '</div>', '<div><b>' + esc(kepala(c, r)) + '</b>' + (r.keg || r.lok ? '<div class="small muted">' + esc([r.keg, r.lok].filter(Boolean).join(', ')) + '</div>' : '') + '</div>',
          '<div>' + d.slice(0, 3).map(function (z) { return '<div>' + esc(z) + '</div>'; }).join('') + (d.length > 3 ? '<div class="small muted">dan ' + (d.length - 3) + ' lainnya</div>' : '') + (t && d.length > 1 ? '<div class="small"><b>Total ' + G.nf(t) + ' ' + j.sat + '</b></div>' : '') + (v ? '<div class="small muted">' + G.rp(v) + '</div>' : '') + '</div>', '<div>' + esc(r.user) + '<div class="small muted">' + esc(r.fungsi) + '</div></div>',
          '<div>' + lencana(r) + (r.status === 'Selesai' ? '<div class="small muted">' + esc(G.fmtShort(s.tgl)) + (tanpaFoto(c, r) ? ', foto belum lengkap' : '') + '</div>' : '') + G.oleh(r) + '</div>', '<div class="fleet-acts">' + tombol(c, r) + '</div>'] };
      }), all.length ? 'Tidak ada reservasi yang cocok dengan filter' : 'Belum ada reservasi di ' + G.monthName(bln));
  }
  function nilai(j, r) { return j.harga ? jml((r.b || []).map(function (x) { return Math.round(isi(r, x) * (x.h || 0)); })) : 0; }
  function lihat(c, r) {
    var j = jn(c, r.jns), s = r.sls || {}, t = total(j, r), v = nilai(j, r), kv = [['Tanggal', G.fmtHari(r.tgl) + (r.tgl2 ? ' sampai ' + G.fmtDate(r.tgl2) : '')], ['Pukul', r.jam && r.jam.replace(':', '.') + ' WIB'], [(j.keg || 'Kegiatan'), r.keg], [(j.lok || 'Lokasi'), r.lok], ['Penghuni', r.huni], ['Zona', r.zona], ['Petugas', r.pic], ['Prioritas', r.prio && 'Mendesak'], ['Peminta', peminta(r)], ['No. HP', r.hp && G.hp(r.hp)], ['Nomor surat', r.nomor], ['Disetujui oleh', r.setuju], ['Catatan', r.ket]]
      .concat(r.status === 'Selesai' ? [['Selesai', G.fmtDate(s.tgl)], ['Diperiksa oleh', s.oleh], ['Foto', j.foto ? s.foto ? 'Sudah lengkap' : 'Belum lengkap' : ''], ['Catatan hasil', s.ket]] : []).filter(function (a) { return a[1]; });
    G.drawer(kepala(c, r), 'Reservasi No. ' + r.no + ' ' + lencana(r), '<dl class="kv2">' + kv.map(function (a) { return '<dt>' + esc(a[0]) + '</dt><dd>' + esc(a[1]) + '</dd>'; }).join('') + '</dl><h4 class="section-title" style="margin-top:18px">' + (j.lokasi ? 'Lokasi (' + r.l.length + ')' : 'Rincian') + '</h4><ul class="lst">' +
      baris(r).map(function (x) { var q = isi(r, x); return '<li><span>' + esc(j.txt ? j.txt(x, q) : x.n) + (x.lk && !j.txt ? '<div class="small muted">' + esc(x.lk) + '</div>' : '') + (x.no ? '<div class="small muted">Resi ' + esc(x.no) + '</div>' : '') + '</span>' + (sisa(r, x) ? '<span class="kurang">belum dikerjakan</span>' : j.txt || !q ? '' : '<b>' + G.nf(q) + ' ' + esc(x.s || j.sat || '') + (x.h && j.harga ? '<div class="small muted">' + G.rp(q * x.h) + '</div>' : '') + '</b>') + '</li>'; }).join('') +
      (t && r.l.length > 1 ? '<li><span><b>Total</b></span><b>' + G.nf(t) + ' ' + j.sat + '</b></li>' : '') + (v && r.b.length > 1 ? '<li><span><b>Total</b></span><b>' + G.rp(v) + '</b></li>' : '') + '</ul><div class="toolbar formfoot">' + tombol(c, r, true).replace(/btn sm/g, 'btn') + '</div>' + G.sejarah(r));
  }
  function excel(c, bln) {
    var l = saring(c, bln).reverse(), nm = '#,##0.00', J = c.nama.toUpperCase() + ' ' + G.monthName(bln).toUpperCase(); if (!l.length) return G.toast('Tidak ada data untuk diexport', true);
    return G.excel('Reservasi ' + c.nama + ' ' + bln, [{ nama: 'Reservasi', judul: 'RESERVASI ' + J, kolom: [['No', 6], ['Tanggal', 13], ['Sampai', 13], ['Pukul', 8], ['Pekerjaan', 34], ['Kegiatan', 34], ['Lokasi', 34], ['Petugas', 20], ['Fungsi', 11], ['Peminta', 24], ['No. HP', 16], ['Nomor surat', 14], ['Status', 12], ['Tanggal selesai', 14], ['Diperiksa oleh', 20], ['Foto', 14], ['Catatan', 34]].concat(G.olehK),
      baris: l.map(function (r) { var s = r.status === 'Selesai' ? r.sls || {} : {}; return [r.no, G.tglX(r.tgl), G.tglX(r.tgl2), (r.jam || '').replace(':', '.'), kepala(c, r), r.keg || '', r.lok || '', r.pic || '', r.fungsi, r.user, G.hp(r.hp), r.nomor || '', r.status, G.tglX(s.tgl), s.oleh || '', r.status === 'Selesai' && jn(c, r.jns).foto ? s.foto ? 'Lengkap' : 'Belum lengkap' : '', [r.prio ? 'Mendesak' : '', r.ket, s.ket].filter(Boolean).join('. ')].concat(G.olehX(r)); }) },
    { nama: 'Rincian', judul: 'RINCIAN ' + J, kolom: [['No', 6], ['Tanggal', 13], ['Pekerjaan', 34], ['Lokasi atau barang', 48], ['Tujuan atau tempat', 34], ['Ukuran', 14], ['Rencana', 13, nm], ['Hasil', 13, nm], ['Satuan', 10], ['Harga satuan', 15, '#,##0'], ['Nilai', 17, '#,##0'], ['Nomor resi', 20], ['Status', 12]],
      baris: l.reduce(function (a, r) { var j = jn(c, r.jns); return a.concat(baris(r).map(function (x) { return [r.no, G.tglX(r.tgl), kepala(c, r), x.n, x.lk || '', j.ukuran ? j.ukuran(x) : '', +(x.q != null ? x.q : x.v) || '', r.status === 'Selesai' ? isi(r, x) || '' : '', x.s || j.sat || '', j.harga ? x.h || '' : '', j.harga ? Math.round(isi(r, x) * (x.h || 0)) || '' : '', x.no || '', r.status]; })); }, []) }]);
  }

  // ---------- Menu Riwayat ----------
  function kotak(id) {
    var c = LUAR[id] || M[id], on = id === P.m, l = LUAR[id] ? null : semua(c).filter(function (r) { return r.tgl.slice(0, 7) === P.bln; }), h = l ? { n: l.length, b: l.filter(function (r) { return r.status === 'Terjadwal'; }).length, t: '' } : c.hitung();
    return '<a class="bag' + (on ? ' on' : '') + '" href="#/' + RW + '/' + id + '"' + (on ? ' aria-current="true"' : '') + '>' + $('.nav a[data-route="' + id + '"] svg').outerHTML + '<span><b>' + esc(c.nama) + '</b><small>' + (h.n ? G.nf(h.n) + ' reservasi' + h.t + (h.b ? '<i>, ' + h.b + ' belum selesai</i>' : '') : 'belum ada reservasi') + '</small></span></a>';
  }
  G.routes[RW] = { t: 'Riwayat Reservasi', s: 'Riwayat dan rekap semua reservasi, dipisah per menu', need: ['master'], view: async function (v) {
    var ids = bagian(), m = ids.indexOf(G.param) >= 0 ? G.param : ids.indexOf(P.m) >= 0 ? P.m : ids[0], o;
    // Isian yang belum disimpan berlaku untuk bagian dan bulan yang sedang dibuka, jadi bagian lain dibuka sesudahnya
    if (ids.indexOf(P.m) >= 0 && m !== P.m && G.tahan()) m = P.m;
    P.m = m; P.bln = P.bln || G.today().slice(0, 7); if (G.param !== m) history.replaceState(null, '', '#/' + RW + '/' + m);
    await Promise.all(ids.map(function (i) { return LUAR[i] ? LUAR[i].muat() : muat(M[i], P.bln); })); o = await (LUAR[m] || M[m]).riwayat();
    v.innerHTML = '<div class="bagian">' + ids.map(kotak).join('') + (o.nav || G.navBln(P.bln, m + '.bln', o.ket)) + '</div><div class="toolbar filt">' + o.tab + '</div>' + o.isi;
  } };

  // ---------- Dokumen ----------
  async function dokumen(c, r) {
    await G.mod.kontrak.muat(); var j = jn(c, r.jns), a = c.atur(r.tgl.slice(0, 7), r.jns), t = a.ttd || {}, k = G.mod.kontrak.satu(a.k) || {}, m = DB.peek('master') || {}, d = { no: r.nomor || '        ', tgl: r.tgl, vendor: k.vendor || '', dir: k.dir || '', kode: (m.rapat || {}).kode || '', was: t.was || '', jab: t.jab || '', minta: r.user, jabMinta: r.user === t.was ? t.jab : (G.orang(r.user) || {}).jabatan || r.fungsi, file: c.nama + ' No ' + r.no + ' ' + r.tgl };
    return j.pdf(r, d);
  }
  // Isi umum Surat Perintah Pelaksanaan Pekerjaan. Lokasi diberi kolom paraf untuk verifikasi di lapangan
  function perintah(c, r, d) {
    var j = jn(c, r.jns), b = baris(r), t = total(j, r), st = G.uniq(b.map(function (x) { return x.s || j.sat; })), lk = !j.lokasi && (r.lok || b.some(function (x) { return x.lk; })), q = !!j.sat || !j.lokasi;
    var kol = [['No.', 28, 'c'], [j.lokasi ? 'Lokasi' : 'Material / pekerjaan', lk ? 190 : 270]].concat(lk ? [['Lokasi', 150]] : [], q ? [['Qty', 60, 'c'], ['Satuan', 56, 'c']] : [], j.lokasi ? [['Verifikasi', 70, 'c']] : []);
    return G.pdfPerintah(Object.assign(d, { sub: kepala(c, r), untuk: j.lokasi ? 'Untuk melaksanakan pekerjaan' : 'Untuk mengirimkan material atau melaksanakan pekerjaan', info: [['Kegiatan', r.keg], ['Lokasi', j.lokasi && r.lok], ['Tanggal pelaksanaan', G.fmtDate(r.tgl) + (r.tgl2 ? ' sd ' + G.fmtDate(r.tgl2) : '') + (r.jam ? ', pukul ' + r.jam.replace(':', '.') + ' WIB' : '')], ['Petugas', r.pic], ['Diminta oleh', peminta(r)], ['Nomor reservasi', String(r.no)], ['Catatan', r.ket]].filter(function (a) { return a[1]; }), kolom: kol,
      baris: b.filter(function (x) { return !sisa(r, x); }).map(function (x, i) { var n = isi(r, x); return [i + 1, j.ukuran ? x.n + ' ' + j.ukuran(x) : x.n].concat(lk ? [x.lk || r.lok || ''] : [], q ? [n ? G.nf(n) : '', x.s || j.sat] : [], j.lokasi ? [''] : []); }), total: q && st.length === 1 && b.length > 1 && (t || !j.lokasi) ? [G.nf(jml(b.map(function (x) { return isi(r, x); }))), st[0], lk ? 3 : 2] : null }));
  }
  // Form Permohonan. Reservasi lama yang belum punya isian ini memakai isi awalnya
  function mohon(c, r, d) {
    var j = jn(c, r.jns), s = rapatSet(), a = r.minta ? r : Object.assign(awalMohon(c, j), { minta: r.dibuat || r.tgl, jab: d.jabMinta, perihal: perihalAuto(c, r.jns, r.sft) }), jd = kepala(c, r);
    return G.pdfMohon({ file: 'Form Permohonan ' + jd + ' No ' + r.no + ' ' + r.tgl, judul: jd, no: r.no, minta: a.minta, kepada: a.kepada, dari: a.jab || r.fungsi, perihal: a.perihal, kota: s.kota,
      harga: !!j.barang, total: jml((r.b || []).map(function (x) { return Math.round(x.q * (x.h || 0)); })), rinci: [[j.barang ? 'Permohonan' : 'Pekerjaan', jd], [j.lok || 'Lokasi', r.lok]].concat(r.huni ? [['Penghuni', r.huni]] : [], [ [j.barang ? 'Tanggal dibutuhkan' : 'Waktu pelaksanaan', G.fmtDate(r.tgl) + (r.tgl2 ? ' sd ' + G.fmtDate(r.tgl2) : '') + (r.jam ? ', pukul ' + r.jam.replace(':', '.') + ' WIB' : '')], ['Fungsi pemohon', r.fungsi], ['No. HP pemohon', r.hp && G.hp(r.hp)]], j.barang ? [] : [['Pelaksana', r.pic]]), mendesak: !!r.prio, beban: [['Cost Center', a.cc], ['G/L. Account', a.gl], ['WBS / IO', a.wbs]],
      baris: baris(r).map(function (x) { return [(j.ukuran ? x.n + ' ' + j.ukuran(x) : x.n) + (j.katalog && x.lk ? ' (' + x.lk + ')' : ''), G.nf(x.q) + ' ' + (x.s || ''), x.h ? G.nf(x.h) : '-', x.h ? G.nf(Math.round(x.q * x.h)) : '-']; }), ket: r.ket, pemohon: r.user, jab: a.jab, setuju: a.setuju, setujuj: a.setujuj, proses: a.proses, prosesj: a.prosesj });
  }
  // Laporan bulanan: semua reservasi bulan itu yang tidak batal, satu baris per reservasi
  async function laporan(c, bln) {
    await G.mod.kontrak.muat(); var l = saring(c, bln).filter(aktif).reverse(), a = c.atur(bln, c.S.flt.jns), t = a.ttd || {}, k = G.mod.kontrak.satu(a.k) || {}, zn = c.jenis.some(function (j) { return j.zona; }), ft = c.jenis.some(function (j) { return j.foto; }), pc = c.jenis.some(function (j) { return j.pic; });
    if (!l.length) return G.toast('Tidak ada data untuk dicetak', true);
    return G.pdfTabel({ file: 'Laporan ' + c.nama + ' ' + bln, judul: ['LAPORAN BULANAN ' + c.nama.toUpperCase()], info: [['Pekerjaan', k.judul || c.nama], ['Perusahaan', k.vendor || '-'], ['Nomor kontrak', k.no || '-'], ['Periode', G.monthName(bln)]],
      kolom: [['No.', 28, 'c'], ['Tanggal', 62], ['Pekerjaan', 130], ['Rincian', 210], ['Lokasi / kegiatan', 120]].concat(zn ? [['Zona', 32, 'c']] : [], pc ? [['Petugas', 74]] : [], [['Peminta', 92], ['Status', 58, 'c']], ft ? [['Foto', 48, 'c']] : []),
      baris: l.map(function (r) { var j = jn(c, r.jns); return [r.no, jadwal(r), kepala(c, r), rinci(j, r).join('\n'), [r.keg, r.lok].filter(Boolean).join(', ')].concat(zn ? [r.zona || ''] : [], pc ? [r.pic || ''] : [], [peminta(r), r.status], ft ? [r.status === 'Selesai' && j.foto ? r.sls.foto ? 'Lengkap' : 'Belum' : ''] : []); }),
      ttd: [[k.vendor || 'Pelaksana', '', k.dir, k.dir ? 'Direktur' : ''], ['Pengawas', '', t.was, t.jab]] });
  }
  // SPK bulanan: surat perintah kerja satu bulan penuh, mengacu ke kontrak yang dipilih di pengaturan menu.
  // Isian yang diubah dari bawaannya disimpan di master.spk[menu], alamat kantor di master.spk.kop. Yang tidak diubah mengikuti
  // kontrak bulan itu, jadi nomor kontrak dan nama perusahaannya ikut berganti saat kontraknya berganti
  var ISI = [['acu', 'Mengacu', 'wide'], ['kpd', 'Ditujukan kepada', 'wide'], ['nm', 'Penanda tangan'], ['jab', 'Jabatan penanda tangan'], ['dir', 'Direksi pekerjaan'], ['koor', 'Koordinator pekerjaan'], ['was', 'Pengawas pekerjaan', 'wide']];
  function kodeSurat() { return ((DB.peek('master') || {}).rapat || {}).kode || ''; }
  function bawaanSpk(c, bln) {
    var a = c.atur(bln), t = a.ttd || {}, k = G.mod.kontrak.satu(a.k) || {};
    return { acu: 'Kontrak no. ' + (k.no || ''), kpd: 'Direktur Utama ' + (k.vendor || ''), nm: (c.spkWas && t.was) || '', jab: c.spkWas ? t.jab || '' : 'Asst. Manager General Service', dir: 'Manager Rantau Field', koor: 'Asst. Man. General Service', was: t.jab || '', alm: '' };
  }
  async function spkForm(c, bln) {
    await G.mod.kontrak.muat(); var k = G.mod.kontrak.satu(c.atur(bln).k), m = (DB.peek('master') || {}).spk || {}, w = G.fld; if (!k) return G.toast('Kontrak belum dipilih. Buka tab Rekap, lalu tombol pengaturan di bawahnya.', true);
    var s = Object.assign(bawaanSpk(c, bln), m[c.id]);
    function area(id, v) { return '<textarea class="input" id="' + id + '" rows="3">' + esc(v || '') + '</textarea>'; }
    G.drawer('SPK ' + G.monthName(bln), esc(k.nama), '<form data-sub="rsv.spk" data-v="' + bln + '"><div class="fleet-form">' + w('Nomor surat', G.inp('p_no', '', { ph: 'Boleh dikosongkan' }), '', 'Angka di depan /' + esc(kodeSurat()) + '/' + bln.slice(0, 4) + '-S0') + w('Tanggal surat', G.inp('p_tgl', G.today(), { type: 'date', attr: 'required' })) + ISI.map(function (x) { return w(x[1], G.inp('p_' + x[0], s[x[0]]), x[2]); }).join('') + w('Alamat perusahaan pelaksana', area('p_alm', s.alm), 'wide') + w('Alamat kantor di kaki surat', area('p_kop', m.kop), 'wide') +
      '<div class="fleet-actions"><button class="btn primary" type="submit">Unduh PDF SPK</button><span class="small muted">' + (c.spkRinci && c.spkRinci(bln) ? 'Rincian pekerjaan ' + G.monthName(bln) + ' ikut sebagai lampiran.' : 'Isian ini dipakai lagi bulan berikutnya.') + '</span></div></div></form>');
  }
  async function spk(c, bln) {
    var k = G.mod.kontrak.satu(c.atur(bln).k), l = (DB.peek('master') || {}).spk || {}, s = {}, ub = {}, bw = bawaanSpk(c, bln), kop = G.val('p_kop'), no = G.val('p_no'), tgl = G.val('p_tgl'); ISI.concat([['alm']]).forEach(function (x) { var z = s[x[0]] = G.val('p_' + x[0]); if (z !== bw[x[0]].trim()) ub[x[0]] = z; });
    if (G.canEdit() && (JSON.stringify(ub) !== JSON.stringify(l[c.id] || {}) || kop !== (l.kop || ''))) { if (!(await tulis(c, { master: function (m) { m.spk = Object.assign({}, m.spk, { kop: kop }); m.spk[c.id] = ub; return m; } }, 'Isian SPK tersimpan'))) return; }
    var awal = bln + '-01', akh = G.addDays(G.blnTambah(bln, 1) + '-01', -1);
    if (await G.pdfSpk(Object.assign({}, s, { file: 'SPK ' + c.nama + ' ' + bln, no: /\//.test(no) ? no : (no || '        ') + '/' + kodeSurat() + '/' + tgl.slice(0, 4) + '-S0', tgl: tgl, judul: k.judul || k.nama, awal: awal, akhir: akh, hari: G.diffDays(awal, akh) + 1, kop: kop, rinci: c.spkRinci ? c.spkRinci(bln) : null }))) G.closeDrawer();
  }

  function bersih(c) { c.S.q = ''; c.S.g = ''; }
  // Tiga menu memakai id form yang sama, jadi dipastikan dulu form mana yang sedang tampil
  function tampil(c) { return $('#view').getAttribute('data-r') === c.id && !!$('#rsvForm'); }
  function isian(c) {
    var S = c.S, ubah; if (tampil(c)) baca(c); if (!S.f) return null;
    ubah = !G.samaIsi(S.f, S.edit ? S.asal : Object.assign(baru(c, S.f.jns), { tgl: S.f.tgl, tgl2: S.f.tgl2 }, S.f.minta ? { minta: S.f.minta } : {})); return S.edit || ubah ? { f: S.f, edit: S.edit, asal: S.asal, jns: S.jns, hari: S.hari, ubah: ubah } : null;
  }
  G.mod.rsv = {
    simpan: simpan, hasilSimpan: hasilSimpan,
    jenis: function (el) { var c = C(), f = baca(c), k = el.getAttribute('data-v'); if (k === f.jns || c.S.edit) return; bersih(c); c.S.jns = k; c.S.f = Object.assign(baru(c, k), { tgl: f.tgl, tgl2: f.tgl2 }); segarForm(c); },
    ubah: function () { segarInfo(C()); },
    // Pilihan di tiap baris bisa bergantung pada lokasinya, mis. unit AC. Keterangannya menyusul, supaya klik berikutnya tidak meleset karena halaman bergeser
    lok: function () { var c = C(), f = baca(c), j = jn(c, f.jns); if (j.lokUbah) { j.lokUbah(f); segarPilihan(j, f); } G.mod.rsv.ketik(); },
    // Perkiraan biaya ikut dihitung sambil mengetik, jadi halaman tidak bergeser saat tombol Simpan ditekan
    ketik: function () { var c = C(); clearTimeout(P.tk); P.tk = setTimeout(function () { if (tampil(c)) segarInfo(c); }, 350); },
    fungsi: function (el) { var c = C(), f = baca(c); f.fungsi = el.value; f.user = ''; f.manual = f.fungsi !== '' && !G.pekerja(f.fungsi).length; $('#rUser').innerHTML = hUser(f); isiMohon(c, f); },
    user: function (el) { var f = baca(C()); f.manual = el.value === '*'; f.user = f.manual ? '' : el.value; if (f.manual) { $('#rUser').innerHTML = hUser(f); $('#r_userm').focus(); } isiMohon(C(), f); },
    daftarUser: function () { var f = baca(C()); f.manual = false; f.user = ''; $('#rUser').innerHTML = hUser(f); isiMohon(C(), f); },
    area: function (el) { var c = C(); baca(c); c.S.a = el.getAttribute('data-v'); c.S.g = ''; var j = jn(c, c.S.f.jns); $('.pilihan').outerHTML = hLokasi(c, j); },
    grup: function (el) { var c = C(); c.S.g = el.value; el.classList.toggle('on', !!el.value); segarDaftar(c); }, cari: function (el) { var c = C(); c.S.q = el.value; segarDaftar(c); },
    pilih: function (el) { var c = C(), id = el.getAttribute('data-id'), f = c.S.f, x = c.lokasi().filter(function (z) { return z.id === id; })[0]; f.l = f.l.filter(function (z) { return z.i !== id; }); if (el.checked) f.l.push({ i: id, n: x.n, a: x.a, v: jn(c, f.jns).penuh ? x.v : 0 }); segarPilih(c); },
    semua: function () { var c = C(), f = c.S.f, j = jn(c, f.jns), ada = {}; f.l.forEach(function (x) { ada[x.i] = 1; }); cocok(c, j).forEach(function (x) { if (!ada[x.id]) f.l.push({ i: x.id, n: x.n, a: x.a, v: j.penuh ? x.v : 0 }); }); segarDaftar(c); segarPilih(c); },
    lepas: function (el) { var c = C(), id = el.getAttribute('data-id'); c.S.f.l = id ? c.S.f.l.filter(function (x) { return x.i !== id; }) : []; segarDaftar(c); segarPilih(c); },
    vol: function (el) { var c = C(), n = G.angka(el.value), id = el.getAttribute('data-id'); el.classList.toggle('salah', !(n >= 0)); if (!(n >= 0)) return G.toast('Angka tidak terbaca. Contoh: 1.250,5', true); c.S.f.l.forEach(function (x) { if (x.i === id) x.v = n; }); segarPilih(c); },
    lokBaru: function () { var c = C(); baca(c); c.lokasiBaru(c.S.a || jn(c, c.S.f.jns).area[0]); },
    tambahBaris: function () { var c = C(), j = jn(c, c.S.f.jns); $('#rBaris').insertAdjacentHTML('beforeend', barisH(c, j, barisBaru(c, j))); $('.baris:last-child [data-k]', $('#rBaris')).focus(); },
    hapusBaris: function (el) { var c = C(), j = jn(c, c.S.f.jns), d = el.closest('.baris'); if (j.katalog || G.$$('#rBaris .baris').length > 1) d.remove(); else d.outerHTML = barisH(c, j, barisBaru(c, j)); segarInfo(c); if (j.katalog) segarDaftar(c); },
    katalog: function (el) {
      var c = C(), f = baca(c), j = jn(c, f.jns), x = j.katalog().filter(function (z) { return z.id === el.getAttribute('data-id'); })[0];
      f.b = f.b.filter(function (z) { return ada(z) && z.n !== x.n; }); if (el.checked) f.b.push(Object.assign(barisBaru(c, { kolom: j.kolom, harga: j.harga, katalog: j.katalog, baru: Object.assign({}, j.baru, { n: x.n }) }), j.isiBaru && j.isiBaru(f, x)));
      $('#rBaris').innerHTML = f.b.map(function (z) { return barisH(c, j, z); }).join(''); segarInfo(c);
    },
    baris: function (el) {
      var c = C(), j = jn(c, c.S.f.jns), k = el.getAttribute('data-k'), n;
      if (el.hasAttribute('inputmode') && el.value.trim()) { n = G.angka(el.value); el.classList.toggle('salah', !(n >= 0)); if (!(n >= 0)) return G.toast('Angka tidak terbaca. Contoh: 2,5 atau 18rb', true); el.value = G.nf(n); }
      // Satuan dan harga terisi otomatis saat barangnya dipilih. Angka yang sudah diubah orang tidak ditimpa
      if (j.harga && (k === 'n' || (k === 'i' && !j.katalog))) {
        var z = kenal(c, j, el.value.trim()) || {}, d = el.closest('.baris'), es = $('[data-k="s"]', d), eh = $('[data-k="h"]', d); if (es && z.s) es.value = z.s;
        if (eh && (!eh.value || eh.value === eh.getAttribute('data-auto'))) { eh.value = z.h ? G.nf(z.h) : ''; eh.setAttribute('data-auto', eh.value); }
      }
      segarInfo(c); if (j.katalog && k === 'n') segarDaftar(c);
    },
    kosong: function () { var c = C(); bersih(c); c.S.f = baru(c, c.S.f.jns); segarForm(c); }, batalUbah: function () { var c = C(); c.S.edit = null; bersih(c); c.S.f = baru(c); segarForm(c); },
    geser: async function (el) { var c = C(), f = baca(c), ikut = !c.S.edit && f && f.tgl === c.S.hari; c.S.hari = G.addDays(c.S.hari, +el.getAttribute('data-v')); await muat(c); if (ikut && $('#r_tgl')) { $('#r_tgl').value = c.S.hari; segarInfo(c); } segarSisi(c); },
    copyHari: function () { var c = C(); return G.copy(teks(c, c.S.hari), 'Daftar ' + G.fmtDate(c.S.hari) + ' tersalin'); },
    copy: function (el) { var c = C(), r = satu(c, el.getAttribute('data-id')); return G.copy('Request ' + c.nama + ' ' + G.dmy(r.tgl) + '\n\n' + blok(c, r), 'Reservasi tersalin'); },
    lihat: function (el) { var c = C(); lihat(c, satu(c, el.getAttribute('data-id'))); },
    hasil: function (el) { var c = C(); formHasil(c, satu(c, el.getAttribute('data-id'))); },
    pdf: function (el) { var c = C(); return dokumen(c, satu(c, el.getAttribute('data-id'))); },
    ubahData: async function (el) {
      var c = C(), r = satu(c, el.getAttribute('data-id')), j = jn(c, r.jns); if (!(await G.bolehTimpa(c.id))) return; bersih(c); c.S.edit = r.id; c.S.hari = r.tgl;
      c.S.f = Object.assign(baru(c, r.jns), JSON.parse(JSON.stringify(r)), { manual: !G.orang(r.user), hp: G.hp(r.hp) }); if (!r.jab) isiMohon(c, c.S.f); siapkan(c, c.S.f); if (!j.lokasi && !j.katalog && !c.S.f.b.length) c.S.f.b = [barisBaru(c, j)];
      c.S.asal = JSON.parse(JSON.stringify(c.S.f));
      G.closeDrawer(); if (G.route() === c.id) { segarForm(c); segarSisi(c); $('#rsvForm').scrollIntoView({ block: 'start' }); } else location.hash = '#/' + c.id;
    },
    // Reservasi yang berulang, mis. babat di lokasi yang sama tiap dua minggu. Lama pengerjaannya ikut
    salin: async function (el) {
      var c = C(), r = satu(c, el.getAttribute('data-id')), t = G.today(), f; if (!r || !(await G.bolehTimpa(c.id))) return;
      f = turunan(c, r, akhir(r) < t ? t : G.addDays(akhir(r), 1)); f.tgl2 = r.tgl2 ? G.addDays(f.tgl, G.diffDays(r.tgl, r.tgl2)) : ''; pasangForm(c, f); c.S.hari = f.tgl;
      G.closeDrawer(); if (G.route() === c.id) { await muat(c); segarForm(c); segarSisi(c); $('#rsvForm').scrollIntoView({ block: 'start' }); } else location.hash = '#/' + c.id; G.toast('Periksa tanggalnya, lalu simpan');
    },
    batal: function (el) { return status(el.getAttribute('data-id'), 'Batal'); }, jadwal: function (el) { return status(el.getAttribute('data-id'), 'Terjadwal'); },
    fStatus: function (el) { C().S.flt.status = el.getAttribute('data-v'); G.render(); }, fJenis: function (el) { C().S.flt.jns = el.value; G.render(); }, fFungsi: function (el) { C().S.flt.fungsi = el.value; G.render(); }, fCari: function (el) { C().S.flt.q = el.value; G.renderKeep(el); },
    excel: function () { return excel(C(), P.bln); }, rekapPdf: function () { var c = C(); return c.pdfBulan ? c.pdfBulan(P.bln) : laporan(c, P.bln); },
    spkForm: function () { return spkForm(C(), P.bln); }, spk: function (el) { return spk(C(), el.getAttribute('data-v')); }
  };

  // Dipakai Beranda: isi tiap layanan tanpa membuka menunya
  function untuk(c) {
    return { id: c.id, nama: c.nama, muat: function () { return muat(c); }, semua: function () { return semua(c).filter(aktif); }, hari: function (t) { return diHari(c, t); }, kepala: function (r) { return kepala(c, r); }, rinci: function (r) { return rinci(jn(c, r.jns), r); },
      lewat: function () { return semua(c).filter(telat).sort(urut); }, gawat: function () { return semua(c).filter(function (r) { return r.prio && r.status === 'Terjadwal'; }).sort(urut); }, foto: function () { return semua(c).filter(function (r) { return tanpaFoto(c, r); }).sort(urut); }, teks: function (t) { return teks(c, t); } };
  }
  Object.assign(G.mod.rsv, {
    // Rincian satu reservasi. data-v = layanannya
    bukaDari: function (el) { var c = M[el.getAttribute('data-v')]; P.m = c.id; lihat(c, satu(c, el.getAttribute('data-id'))); },
    copyDari: function (el) { var v = el.getAttribute('data-v').split('|'); return G.copy(teks(M[v[0]], v[1]), 'Daftar ' + M[v[0]].nama + ' tersalin'); },
    // Riwayat dengan saringan status, dibuka di bulan reservasi yang paling lama. data-v = layanan|saringan
    lihatDari: function (el) {
      var v = el.getAttribute('data-v').split('|'), c = M[v[0]], z = untuk(c), l = v[1] === 'foto' ? z.foto() : z.lewat(); P.m = c.id; if (l.length) P.bln = l[0].tgl.slice(0, 7);
      c.S.flt = { status: v[1], jns: '', fungsi: '', q: '' }; if (c.hal) c.hal.tab = 'rsv'; location.hash = '#/' + RW + '/' + c.id;
    }
  });

  // c: { id, nama, ket, jenis, area, data, atur(bln), lokasi(), lokasiBaru(area), info(f, j), tautan, pdfBulan(bln), spkRinci(bln), spkWas, riwayat() }
  //   riwayat() mengisi bagiannya di menu Riwayat: { ket: keterangan di bawah nama bulan, tab: pilihan dan tombol, isi, nav: pengganti pilihan bulan }
  //   perlu = data tambahan yang ikut dimuat, fitur = kunci di Pengaturan > Menu yang ditampilkan, tanpaSpk = tanpa SPK bulanan
  //   ikut(r, lama) = perubahan data lain yang disimpan bersama reservasi atau hasilnya, turut(r, lama) = isian tambahan untuk reservasinya sendiri
  //   lengkapi(rec) = isian yang dicatat otomatis saat reservasi disimpan, mis. huni = penghuni rumah
  //   jenis: [{ k, t, lokasi | barisT + kolom, area, sat, penuh, judul, keg, lok, lokWajib, lokUbah(f), jam, zona, prio, pic, foto, gs, harga, resi, jeda, kepala(r), txt(x, q), pdf(r, d),
  //     no + judulT = nomor dan judul di atas form, p = nama pendek di tombol, g = kelompok, lama = tidak ditawarkan untuk reservasi baru, mohon = form dan PDF permohonan,
  //     barang = permohonan barang, harganya ikut di PDF, stok = tombol untuk mengisi harga dan stok daftarnya,
  //     siapkan(x) = sesuaikan baris reservasi lama dengan kolom yang sekarang,
  //     katalog() = daftar [{ id, g, n, s, h }] yang dicentang menjadi baris rincian (isiBaru(f, x) = isian awal lain untuk barisnya, katalogT, katalogKosong, cariPh = tulisannya), lokDulu = lokasi diisi paling atas, info(f, j) tampil di bawahnya }]
  G.rsv = {
    // Kontrak yang berlaku di bulan itu menurut nama pekerjaannya, untuk nama perusahaan di laporan bulanan
    kontrak: function (re, bln) {
      var l = (DB.peek('kontrak') || []).filter(function (k) { return re.test(k.nama); });
      return (l.filter(function (k) { return (k.mulai || '').slice(0, 7) <= bln && (k.akhir || '9999').slice(0, 7) >= bln; })[0] || l[0] || {}).id || '';
    },
    layanan: function () { return Object.keys(M).filter(function (k) { return hidup(M[k]); }).map(function (k) { return untuk(M[k]); }); },
    // S = keadaan bagian rekap tiap menu. S.bln menunjuk ke bulan yang sama untuk semua menu
    bagian: function (o) { LUAR[o.id] = o; },
    // Riwayat dibuka di bagian menu yang terakhir dipakai
    ingat: function (id) { if (!G.adaDraf()) P.m = id; },
    bulan: function (S, id) { if (M[id]) M[id].hal = S; Object.defineProperty(S, 'bln', { get: function () { return P.bln; }, set: function (b) { P.bln = b; } }); },
    daftar: function (c) {
      c.thn = {}; c.S = { hari: '', f: null, edit: null, jns: c.jenis[0].k, a: '', g: '', q: '', flt: { status: '', jns: '', fungsi: '', q: '' } }; M[c.id] = c;
      G.routes[c.id] = { t: c.nama, s: c.ket, need: ['master'], view: function (v) {
        if (hidup(c)) return view(c, v);
        v.innerHTML = '<div class="card card-pad">' + G.empty('Menu ini sedang disembunyikan', 'Data ' + c.nama + ' yang sudah masuk tetap tersimpan.') + (G.canManage() ? '<div class="center">' + G.btn('Tampilkan lagi', 'app.fitur', { v: c.fitur }) + '</div>' : '') + '</div>';
      } };
      G.formulir(c.id, {
        ambil: function () { return isian(c); }, pasang: function (d) { ['f', 'edit', 'asal', 'jns', 'hari'].forEach(function (k) { c.S[k] = d[k]; }); },
        segar: async function () { await muat(c); if (tampil(c)) { segarSisi(c); segarInfo(c); } },
        hari: function (lama, kini) { var ada = isian(c); if (P.bln === lama.slice(0, 7)) P.bln = kini.slice(0, 7); if (c.S.hari !== lama) return; c.S.hari = kini; if (c.S.f && !ada) c.S.f = baru(c, c.S.f.jns); }
      });
      // Alamat lama, sebelum riwayatnya jadi satu menu
      G.routes[c.id + '-riwayat'] = { t: 'Riwayat Reservasi', s: '', view: function () { location.replace('#/' + RW + '/' + c.id); } };
      return {
        muat: function (bln) { return muat(c, bln); }, riwayat: function (bln) { return riwayat(c, bln); }, satu: function (id) { return satu(c, id); }, semua: function () { return semua(c); }, form: function () { return c.S.f; }, saringan: function () { return c.S.flt; },
        // Form baru yang sebagian sudah terisi, dibuka dari halaman lain
        mulai: async function (o) { if (!(await G.bolehTimpa(c.id))) return; c.S.hari = G.today(); pasangForm(c, isiMohon(c, Object.assign(baru(c, o.jns), { tgl: G.today() }, o))); G.closeDrawer(); if (G.route() === c.id) return G.render(); location.hash = '#/' + c.id; }, jenis: function (k) { return jn(c, k); }, isi: isi, nilai: function (r) { return nilai(jn(c, r.jns), r); }, kepala: function (r) { return kepala(c, r); }, peminta: peminta, rinci: function (r) { return rinci(jn(c, r.jns), r); }, perintah: function (r, d) { return perintah(c, r, d); }, mohon: function (r, d) { return mohon(c, r, d); },
        // Reservasi yang tidak batal menurut tanggal rencana, dan yang selesai menurut tanggal selesainya
        rencana: function (bln) { return semua(c).filter(function (r) { return aktif(r) && r.id !== c.S.edit && (r.status === 'Selesai' ? r.sls.tgl : r.tgl).slice(0, 7) === bln; }).sort(urut); },
        selesai: function (bln) { return semua(c).filter(function (r) { return r.status === 'Selesai' && r.sls.tgl.slice(0, 7) === bln; }).sort(urut); },
        bulan: function (bln) { return semua(c).filter(function (r) { return aktif(r) && r.tgl.slice(0, 7) === bln; }).sort(urut); },
        pilih: function (id) { var j = jn(c, c.S.f.jns), x = c.lokasi().filter(function (z) { return z.id === id; })[0]; if (!x || !j.lokasi || j.area.indexOf(x.a) < 0) return; c.S.f.l.push({ i: id, n: x.n, a: x.a, v: j.penuh ? x.v : 0 }); segarDaftar(c); segarPilih(c); },
        blnSelesai: function () { return G.uniq(semua(c).filter(function (r) { return r.status === 'Selesai'; }).map(function (r) { return r.sls.tgl.slice(0, 7); })).sort(); },
        tombol: function (bln) { var ada = semua(c).some(function (r) { return r.tgl.slice(0, 7) === bln; }); return (G.canEdit() && !c.tanpaSpk ? G.btn('SPK bulanan', 'rsv.spkForm') : '') + G.btn('PDF bulanan', 'rsv.rekapPdf', { dis: !ada }) + G.btn('Export Excel', 'rsv.excel', { dis: !ada }) + (G.canEdit() ? '<a class="btn primary" href="#/' + c.id + '">Buat reservasi</a>' : ''); }
      };
    }
  };
})(typeof self !== 'undefined' ? self : this);
