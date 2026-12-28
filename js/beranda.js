/*
 * Beranda: jadwal hari ini dan besok, yang perlu ditindaklanjuti, tujuh hari ke depan, dan ringkasan bulan berjalan.
 * Halaman ini tidak menyimpan data sendiri. Isinya dibaca dari modul KRP, rapat, reservasi pekerjaan, dan RDP.
 */
(function (root) {
  'use strict';
  var G = root.GS, esc = G.esc, INGAT = 'ingat', B = { h: 0 };

  function jam(s) { return s ? s.replace(':', '.') : ''; }
  function gab(a) { return a.filter(Boolean).join(' · '); }
  function kapan(t) { var n = G.diffDays(G.today(), t); return n === 0 ? 'hari ini' : n === 1 ? 'besok' : G.fmtHari(t); }

  // ---------- Jadwal ----------
  // Satu baris jadwal. o: { t: tanggal, j: jam, judul, ket, tanda, act, id, v }
  function baris(o) {
    return '<button type="button" class="ag" data-act="' + o.act + '"' + (o.id ? ' data-id="' + esc(o.id) + '"' : '') + ' data-v="' + esc(o.v || '') + '"><span class="ag-j">' + jam(o.j) + '</span><span class="ag-i"><b>' + esc(o.judul) + '</b><small>' + esc(o.ket) + '</small></span>' + (o.tanda || '') + '</button>';
  }
  function dKrp(r) { var z = G.mod.krp.akhir(r); return { t: r.tgl, j: r.jam, judul: r.sebut, ket: gab([r.rute, z > r.tgl ? 'sampai ' + G.fmtShort(z) : '', r.driver, r.unit, (r.nopol || '').replace(/ /g, '\u00a0')]), tanda: r.status === 'Selesai' ? G.badge('Selesai', 'ok') : !r.driver ? G.badge('Belum ada driver', 'warn') : G.mod.krp.basi(r).t.length ? G.badge('Perlu disesuaikan', 'warn') : '', act: 'krp.keHari', v: r.tgl }; }
  function dRapat(r) { return { t: r.tgl, j: r.jam1, judul: r.judul, ket: gab([r.jam2 ? 'sampai ' + jam(r.jam2) : '', r.ruang, r.peserta ? r.peserta + (/^\d+$/.test(r.peserta) ? ' orang' : '') : '', r.pemohon]), tanda: r.status === 'Selesai' ? G.badge('Selesai', 'ok') : '', act: 'rapat.buka', id: r.id }; }
  function dKerja(c, r) { var d = c.rinci(r); return { t: r.tgl, j: r.jam, judul: c.kepala(r), ket: gab([d.slice(0, 2).join('; ') + (d.length > 2 ? '; dan ' + (d.length - 2) + ' lainnya' : ''), r.user]), tanda: r.status === 'Selesai' ? G.badge('Selesai', 'ok') : '', act: 'rsv.bukaDari', id: r.id, v: c.id }; }
  function perJam(a, b) { return (a.j || '99').localeCompare(b.j || '99'); }
  function bagian(judul, l, tombol, kosong) {
    return '<section class="ag-s"><div class="kepala"><h4 class="section-title">' + esc(judul) + (l.length ? ' (' + l.length + ')' : '') + '</h4><span class="fleet-acts">' + tombol + '</span></div>' + (l.length ? '<div class="ag-l">' + l.sort(perJam).map(baris).join('') + '</div>' : '<p class="muted small">' + kosong + '</p>') + '</section>';
  }
  function tambah(l, href, cls) { return G.canEdit() ? '<a class="btn sm ' + (cls || '') + '" href="' + href + '">' + l + '</a>' : ''; }
  // Tulisan tombol yang dipendekkan di HP
  function dua(l, kcl) { return '<span class="lbr">' + l + '</span><span class="kcl">' + kcl + '</span>'; }
  function jadwal(t, l) {
    var nm = B.h ? 'besok' : 'hari ini', cp = dua('Copy ' + (B.h ? 'Besok' : 'Hari Ini'), 'Copy'), n = G.mod.krp.hari(t).length, k = G.mod.krp.hari(t).map(dKrp).concat(G.mod.krp.jalan(t).map(function (x) { return Object.assign(dKrp(x), { j: '', tanda: G.badge('Masih dipakai', 'ro') }); })), r = G.mod.rapat.hari(t).map(dRapat), ada = l.filter(function (c) { return c.hari(t).length; }), tdk = l.filter(function (c) { return ada.indexOf(c) < 0; });
    // Layanan yang ada pekerjaannya punya bagian sendiri. Yang lain cukup tombol untuk membuat reservasi
    return bagian('Kendaraan KRP', k, (n ? G.btn(cp, 'beranda.copyKrp', { cls: 'sm success', v: t }) : '') + tambah(dua('Request baru', '+ Baru'), '#/krp', 'primary'), 'Belum ada request kendaraan ' + nm + '.') + bagian('Rapat', r, tambah(dua('Reservasi baru', '+ Baru'), '#/rapat', 'primary'), 'Belum ada rapat ' + nm + '.') +
      ada.map(function (c) { return bagian(c.nama, c.hari(t).map(function (x) { return dKerja(c, x); }), G.btn(cp, 'rsv.copyDari', { cls: 'sm success', v: c.id + '|' + t }) + tambah(dua('Reservasi baru', '+ Baru'), '#/' + c.id, 'primary')); }).join('') +
      (tdk.length ? bagian(ada.length ? 'Layanan lain' : 'Pekerjaan', [], tdk.map(function (c) { return tambah(esc(c.nama), '#/' + c.id); }).join(''), 'Belum ada ' + (ada.length ? 'reservasi ' + tdk.map(function (c) { return c.nama; }).join(' dan ') : 'reservasi ' + tdk.map(function (c) { return c.nama; }).join(' atau ')) + ' ' + nm + '.') : '');
  }
  function depan(l) {
    var a = G.addDays(G.today(), 1), z = G.addDays(a, 6), o = G.mod.krp.nanti(a, z).map(dKrp), tgl = '', n = 0;
    function isi(r) { return r.status !== 'Batal' && r.tgl >= a && r.tgl <= z; }
    o = o.concat(G.mod.rapat.semua().filter(isi).map(dRapat)); l.forEach(function (c) { o = o.concat(c.semua().filter(isi).map(function (r) { return dKerja(c, r); })); });
    o.sort(function (x, y) { return (x.t + (x.j || '')).localeCompare(y.t + (y.j || '')); });
    return '<div class="card card-pad"><h4 class="section-title">7 hari ke depan' + (o.length ? ' (' + o.length + ')' : '') + '</h4>' + (o.length ? '<div class="ag-l rapat">' + o.slice(0, 12).map(function (x) { var h = x.t === tgl ? '' : '<div class="ag-t">' + esc(kapan(x.t)) + '</div>'; tgl = x.t; n++; return h + baris(x); }).join('') + '</div>' + (o.length > n ? '<p class="small muted ket2">' + (o.length - n) + ' jadwal lainnya ada di menu masing-masing.</p>' : '') : '<p class="muted small" style="margin:0">Belum ada jadwal sampai ' + esc(G.fmtDate(z)) + '.</p>') + '</div>';
  }

  // ---------- Perlu ditindaklanjuti ----------
  function perlu(l) {
    var a = [], t = G.today(), ed = G.canEdit(), k = G.mod.krp.lewat(), r = G.mod.rapat.lewat(), m = DB.peek('master') || {}, gawat = G.mod.rdp.terbuka().filter(function (z) { return z.prio === 'Mendesak'; }).slice(0, 3), s;
    function x(judul, ket, tombol, cls) { a.push('<li class="' + (cls || 'warn') + '"><div><b>' + esc(judul) + '</b>' + (ket ? '<small>' + esc(ket) + '</small>' : '') + '</div><span class="fleet-acts">' + tombol + '</span></li>'); }
    function tab(j) { return Object.keys(G.mod.rdp.jenis).filter(function (k) { return G.mod.rdp.jenis[k] === j; })[0]; }
    function lihat(act, v) { return G.btn('Lihat', act, { cls: 'sm', v: v }); }
    // Token GitHub hampir habis: sesudahnya tidak ada yang bisa menyimpan
    if (G.S.user.role === 'owner' && DB.mode() === 'github' && m.tokenExp) { s = G.diffDays(t, m.tokenExp); if (s <= 14) x(s < 0 ? 'Token GitHub tercatat sudah berakhir' : 'Token GitHub berakhir ' + (s ? 'dalam ' + s + ' hari' : 'hari ini'), 'Berlaku sampai ' + G.fmtDate(m.tokenExp) + '. Sesudah itu data tidak bisa disimpan.', G.btn('Ganti token', 'app.keSet', { cls: 'sm primary', v: 'gh' }), 'bad'); }
    G.mod.krp.nanti(t, G.addDays(t, 1)).filter(function (z) { return !z.driver; }).slice(0, 3).forEach(function (z) { x('KRP ' + kapan(z.tgl) + ' pukul ' + jam(z.jam) + ' belum ada driver', gab([z.sebut, z.rute]), ed ? G.btn('Isi driver', 'krp.ubahData', { cls: 'sm', id: z.id }) : ''); });
    s = G.mod.krp.terdampak(); s.slice(0, 3).forEach(function (z) { x('KRP ' + kapan(z.r.tgl) + ' pukul ' + jam(z.r.jam) + ' perlu disesuaikan', z.t.join('. ') + '. ' + gab([z.r.sebut, z.r.rute]), ed ? z.bisa ? G.btn('Sesuaikan', 'krp.sesuaikan', { cls: 'sm primary', id: z.r.id }) : G.btn('Ganti', 'krp.ubahData', { cls: 'sm primary', id: z.r.id }) : ''); });
    if (s.length > 3) x(s.length - 3 + ' request KRP lain perlu disesuaikan', 'Kendaraan atau drivernya berubah sesudah request disimpan', G.btn('Lihat', 'krp.keHari', { cls: 'sm', v: s[3].r.tgl }));
    gawat.forEach(function (z) { x('Perbaikan ' + z.jenis + ' mendesak', gab([z.lokasi, z.keluhan]), lihat('rdp.keKerja', tab(z.jenis)), 'bad'); });
    l.forEach(function (c) { c.gawat().slice(0, 3).forEach(function (z) { x(c.kepala(z) + ' mendesak', gab([z.lok, c.rinci(z).join('; ')]), G.btn('Buka', 'rsv.bukaDari', { cls: 'sm', id: z.id, v: c.id }), 'bad'); }); });
    if (k.length) x(k.length + ' request KRP sudah lewat', 'Masih Terjadwal. Tandai selesai supaya rekapnya benar.', lihat('krp.lihatLewat') + (ed ? G.btn('Tandai selesai', 'krp.selesaiLewat', { cls: 'sm primary' }) : ''));
    if (r.length) x(r.length + ' rapat sudah lewat', 'Masih Diajukan. ' + r.slice(0, 2).map(function (z) { return z.judul; }).join(', ') + (r.length > 2 ? ', dan lainnya' : ''), lihat('rapat.lihatLewat') + (ed ? G.btn('Tandai selesai', 'rapat.selesaiLewat', { cls: 'sm primary' }) : ''));
    l.forEach(function (c) { var z = c.lewat(); if (z.length) x(z.length + ' reservasi ' + c.nama + ' lewat jadwal', 'Paling lama ' + c.kepala(z[0]) + ', ' + G.fmtShort(z[0].tgl), lihat('rsv.lihatDari', c.id + '|lewat')); });
    G.mod.rapat.semua().filter(function (z) { return z.status === 'Diajukan' && z.tgl >= t && z.tgl <= G.addDays(t, 7) && z.riil.length && !z.blanko.length; }).slice(0, 3).forEach(function (z) { x('Blanko belum dibuat', z.judul + ', ' + kapan(z.tgl), G.btn('Buka', 'rapat.buka', { cls: 'sm', id: z.id })); });
    Object.keys(G.mod.rdp.jenis).map(function (k) { return G.mod.rdp.jenis[k]; }).forEach(function (j) { var z = G.mod.rdp.terbuka().filter(function (w) { return w.jenis === j && gawat.indexOf(w) < 0; }).sort(function (p, q) { return p.tgl.localeCompare(q.tgl); }), h; if (!z.length) return; h = G.diffDays(z[0].tgl, t); x(z.length + ' perbaikan ' + j + ' belum selesai', 'Paling lama ' + z[0].lokasi + (h > 0 ? ', sudah ' + h + ' hari' : ''), lihat('rdp.keKerja', tab(j))); });
    l.forEach(function (c) { var z = c.foto(); if (z.length) x('Foto ' + z.length + ' pekerjaan ' + c.nama + ' belum lengkap', 'Dibutuhkan untuk SA', lihat('rsv.lihatDari', c.id + '|foto'), 'info'); });
    return { n: a.length, h: '<div class="card card-pad" id="bPerlu"><h4 class="section-title">Perlu ditindaklanjuti' + (a.length ? ' (' + a.length + ')' : '') + '</h4>' + (a.length ? '<ul class="tugas">' + a.join('') + '</ul>' : '<div class="note ok">Semua beres. Tidak ada yang tertunda.</div>') + '</div>' };
  }
  // Hanya untuk Owner, dan bisa ditunda 30 hari di perangkat ini
  function aman() {
    if (G.S.user.role !== 'owner' || Store.load(INGAT, '') > G.today()) return '';
    var m = DB.peek('master') || {}, a = [], c = (m.cadangan || {}).tgl, h = c ? G.diffDays(c, G.today()) : 0;
    function x(judul, ket, tombol) { a.push('<li class="info"><div><b>' + judul + '</b><small>' + ket + '</small></div><span class="fleet-acts">' + tombol + '</span></li>'); }
    if (G.S.users.filter(function (u) { return Vault.canManage(u.role); }).length < 2) x('Baru satu akun yang bisa mengelola', 'Kalau password-nya lupa, data tidak bisa dibuka lagi. Tambahkan satu Co-Owner.', G.btn('Tambah Co-Owner', 'app.keSet', { cls: 'sm', v: 'user' }));
    if (!c || h > 30) x(c ? 'Cadangan terakhir ' + h + ' hari lalu' : 'Cadangan belum pernah diunduh', 'Simpan satu salinan data di komputer kantor.', G.btn('Unduh cadangan', 'app.cadangan', { cls: 'sm' }));
    if (DB.mode() === 'github' && !m.tokenExp) x('Tanggal berakhir token belum dicatat', 'Sesudah tanggal itu data tidak bisa disimpan. Beranda akan mengingatkan 14 hari sebelumnya.', G.btn('Catat tanggalnya', 'app.keSet', { cls: 'sm', v: 'gh' }));
    return a.length ? '<div class="card card-pad ber-a"><div class="kepala"><h4 class="section-title">Keamanan data</h4>' + G.btn('Ingatkan 30 hari lagi', 'beranda.nanti', { cls: 'sm ghost' }) + '</div><ul class="tugas">' + a.join('') + '</ul><p class="small muted ket2">Hanya terlihat oleh Owner.</p></div>' : '';
  }

  // ---------- Ringkasan bulan ini dan bulan lalu ----------
  function ringkas(l) {
    var b = G.today().slice(0, 7), p = G.blnTambah(b, -1), a;
    function jml(z) { return [b, p].map(function (m) { return z.filter(function (r) { return r.status !== 'Batal' && (r.tgl || '').slice(0, 7) === m; }).length; }); }
    a = [['Perjalanan KRP', jml(G.mod.krp.nanti(p + '-01', b + '-31')), '#/krp-riwayat'], ['Rapat', jml(G.mod.rapat.semua()), '#/pelayanan-riwayat/rapat']].concat(l.map(function (c) { return [c.nama, jml(c.semua().concat(c.id === 'listrik' ? G.mod.listrik.lama() : [])), '#/pelayanan-riwayat/' + c.id]; }), [['Perbaikan sipil', jml(G.mod.rdp.kerja().filter(function (k) { return k.jenis === 'Sipil'; })), '#/rdp']]);
    return '<div class="card card-pad ber-r"><h4 class="section-title">Ringkasan</h4><table class="banding"><thead><tr><th>Kegiatan</th><th>' + esc(G.monthName(b).split(' ')[0]) + '</th><th>' + esc(G.monthName(p).split(' ')[0]) + '</th></tr></thead><tbody>' + a.map(function (x) { return '<tr><th scope="row"><a href="' + x[2] + '">' + esc(x[0]) + '</a></th><td>' + G.nf(x[1][0]) + '</td><td>' + G.nf(x[1][1]) + '</td></tr>'; }).join('') + '</tbody></table></div>';
  }

  async function view(v) {
    if (!G.fitur('beranda')) { location.replace('#/krp'); return; }
    var l = G.rsv.layanan(), t = G.today(), b = G.addDays(t, 1);
    await Promise.all([G.mod.krp.muat(), G.mod.rapat.muat(), G.mod.rdp.muatKerja()].concat(l.map(function (c) { return c.muat(); })));
    var k = G.mod.krp.hari(t), jl = G.mod.krp.jalan(t).length, r = G.mod.rapat.hari(t), w = l.map(function (c) { return [c.nama, c.hari(t).length]; }).filter(function (x) { return x[1]; }), p = perlu(l), td = k.filter(function (x) { return !x.driver; }).length;
    function n(h) { return G.mod.krp.hari(h).length + G.mod.krp.jalan(h).length + G.mod.rapat.hari(h).length + l.reduce(function (s, c) { return s + c.hari(h).length; }, 0); }
    v.innerHTML = '<div class="kpis empat">' + G.kpi('KRP hari ini', k.length, (td ? td + ' belum ada driver' : k.length ? 'semua ada driver' : 'belum ada request') + (jl ? ', ' + jl + ' masih dipakai' : ''), 'krp.keHari', t) + G.kpi('Rapat hari ini', r.length, r.length ? 'mulai ' + (jam(r[0].jam1) || '-') : 'belum ada rapat', 'beranda.ke', '#/rapat') +
      G.kpi('Pekerjaan hari ini', w.reduce(function (s, x) { return s + x[1]; }, 0), w.map(function (x) { return x[0] + ' ' + x[1]; }).join(', ') || 'belum ada pekerjaan', 'beranda.ke', '#/pelayanan-riwayat') + G.kpi('Perlu ditindaklanjuti', p.n, p.n ? 'lihat daftarnya' : 'semua beres', 'beranda.ke', '#bPerlu') + '</div>' +
      '<div class="fleet-grid ber"><div class="fleet-side"><div class="card card-pad"><div class="kepala"><b class="ag-h">' + esc(G.fmtHari(B.h ? b : t)) + '</b>' + G.chips([['0', 'Hari ini', n(t)], ['1', 'Besok', n(b)]], String(B.h), 'beranda.hari') + '</div>' + jadwal(B.h ? b : t, l) + '</div>' + ringkas(l) + '</div><div class="fleet-side">' + p.h + depan(l) + aman() + '</div></div>';
    return { t: 'Beranda', s: G.fmtHari(t) };
  }

  G.routes.beranda = { t: 'Beranda', s: 'Jadwal dan yang perlu ditindaklanjuti', need: ['master'], view: view };
  G.mod.beranda = {
    hari: function (el) { B.h = +el.getAttribute('data-v'); G.renderKeep(); },
    ke: function (el) { var v = el.getAttribute('data-v'), e = /^#\//.test(v) ? null : G.$(v); if (e) e.scrollIntoView({ block: 'start', behavior: 'smooth' }); else location.hash = v; },
    copyKrp: function (el) { var t = el.getAttribute('data-v'); return G.copy(G.mod.krp.teks(t), 'Daftar ' + G.fmtDate(t) + ' tersalin'); },
    nanti: function () { Store.save(INGAT, G.addDays(G.today(), 30)); G.toast('Diingatkan lagi ' + G.fmtDate(G.addDays(G.today(), 30))); G.renderKeep(); }
  };
})(typeof self !== 'undefined' ? self : this);
