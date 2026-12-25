/*
 * Monitoring Kontrak dan Realisasi RK.
 *  - kontrak   : nilai, masa, vendor, dan program RK tiap kontrak
 *  - realisasi : satu baris per kontrak per bulan, atau per program RK bila tanpa kontrak
 *  - rk        : program RK dengan RKAP, usulan, dan rekomendasi per tahun
 * Realisasi cukup dicatat sekali. Kumulatif, sisa, serapan, dan perkiraan selalu dihitung dari catatan itu.
 */
(function (root) {
  'use strict';
  var G = root.GS, esc = G.esc, $ = G.$, NM = ['kontrak', 'realisasi', 'rk'];
  var K = { st: 'jalan', th: '' }, R = { th: '', usd: false };

  function muat() { return Promise.all(NM.map(function (n) { return DB.get(n); })); }
  function ks() { return DB.peek('kontrak') || []; }
  function kb(id) { return ks().filter(function (k) { return k.id === id; })[0]; }
  function rsAll() { return DB.peek('realisasi') || []; }
  function rs() { return rsAll().filter(function (r) { return !r.batal; }); }
  function rb(id) { return rsAll().filter(function (r) { return r.id === id; })[0]; }
  function prog() { return (DB.peek('rk') || []).slice().sort(function (a, b) { return a.urut - b.urut; }); }
  function pb(id) { return prog().filter(function (p) { return p.id === id; })[0]; }
  function rkOf(r) { if (r.rk) return r.rk; var k = kb(r.k); return k ? k.rk : ''; }
  function jml(l) { return l.reduce(function (s, r) { return s + (r.nilai || 0); }, 0); }
  function urut(a, b) { return a.bln.localeCompare(b.bln) || String(a.id).localeCompare(String(b.id)); }
  function kini() { return G.today().slice(0, 7); }
  function lalu() { return G.blnTambah(kini(), -1); }
  // Status dokumen: [kode, penjelasan, warna, urutan]
  function st(r) {
    return r.nihil ? ['-', 'Tidak ada pekerjaan', '', 9] : r.sa ? ['SA', 'Sudah SA', 'ok', 5] : r.inv ? ['Inv', 'Sudah invoice, nomor SA belum diisi', 'ro', 4] : r.ro ? ['RO', 'Sudah RO, belum SA', 'warn', 3] : r.pr ? ['PR', 'Sudah PR, belum RO', 'warn', 2] : ['?', 'Nomor dokumen belum diisi', 'warn', 1];
  }
  // Bulan penuh dari sesudah bulan a sampai tanggal akhir. Bulan terakhir dihitung sesuai harinya.
  function blnSisa(a, akhir) { var m = akhir.slice(0, 7), p = m.split('-'); return Math.max(0, G.blnSelisih(a, m) - 1 + +akhir.slice(8) / new Date(+p[0], +p[1], 0).getDate()); }

  function hitung(k) {
    var l = rs().filter(function (r) { return r.k === k.id; }).sort(urut), h = { l: l, tot: jml(l), per: {}, kosong: [] };
    h.sisa = (k.nilai || 0) - h.tot; h.pk = k.nilai ? h.tot / k.nilai : NaN;
    l.forEach(function (r) { h.per[r.bln] = (h.per[r.bln] || 0) + (r.nilai || 0); });
    var bl = Object.keys(h.per).sort(), ujung = k.akhir && k.akhir.slice(0, 7) < lalu() ? k.akhir.slice(0, 7) : lalu();
    h.awal = bl[0] || (k.mulai || '').slice(0, 7); h.akhir = bl[bl.length - 1] || '';
    if (h.awal) h.kosong = G.blnDaftar(h.awal, ujung).filter(function (m) { return h.per[m] == null; });
    h.hari = k.akhir ? G.diffDays(G.today(), k.akhir) : null;
    h.waktu = k.mulai && k.akhir ? Math.min(1, Math.max(0, G.diffDays(k.mulai, G.today()) / G.diffDays(k.mulai, k.akhir))) : NaN;
    // Perkiraan memakai rata-rata 3 bulan terakhir yang tercatat
    var t = bl.slice(-3); h.rata = t.length ? t.reduce(function (s, m) { return s + h.per[m]; }, 0) / t.length : 0;
    if (h.rata > 0 && k.nilai && k.akhir && h.akhir) { h.ujung = h.sisa - h.rata * blnSisa(h.akhir, k.akhir); if (h.ujung < -1e6 && h.sisa > 0) h.habis = G.blnTambah(h.akhir, Math.ceil(h.sisa / h.rata)); }
    return h;
  }
  function jalan(k, h) { return k.aktif !== false && (h.hari == null || h.hari >= 0); }
  // Hal yang perlu ditindaklanjuti: [warna, teks]. Warna kosong = sekadar catatan
  function perhatian(k, h) {
    var a = [], sa = h.l.filter(function (r) { return !r.nihil && !r.sa; });
    if (k.aktif === false) return a;
    if (h.hari != null && h.hari < 0) a.push(['bad', 'Masa kontrak sudah berakhir ' + G.fmtDate(k.akhir)]);
    else if (h.hari != null && h.hari <= 180) a.push([h.hari <= 90 ? 'bad' : 'warn', 'Berakhir ' + G.fmtDate(k.akhir) + ', ' + h.hari + ' hari lagi']);
    if (k.nilai && h.sisa < 0) a.push(['bad', 'Realisasi melewati nilai kontrak sebesar ' + G.rp(-h.sisa)]);
    else if (h.habis) a.push([G.blnSelisih(kini(), h.habis) <= 6 ? 'bad' : 'warn', 'Nilai diperkirakan habis ' + G.monthName(h.habis) + ', padahal kontrak sampai ' + G.monthName(k.akhir.slice(0, 7)) + '. Kurang sekitar ' + G.jt(-h.ujung)]);
    if (h.kosong.length) a.push(['warn', 'Realisasi belum diisi: ' + G.blnRentang(h.kosong)]);
    if (!k.nilai || !k.akhir) a.push(['warn', (k.nilai ? 'Tanggal berakhir' : k.akhir ? 'Nilai kontrak' : 'Nilai kontrak dan tanggal berakhir') + ' belum diisi']);
    if (sa.length) a.push(['', 'Nomor SA belum diisi: ' + G.blnRentang(G.uniq(sa.map(function (r) { return r.bln; })))]);
    return a;
  }
  function poin(a) { return '<ul class="poin">' + a.map(function (p) { return '<li class="' + p[0] + '">' + esc(p[1]) + '</li>'; }).join('') + '</ul>'; }
  function perkiraan(k, h) {
    if (h.ujung == null) return '<span class="muted">-</span>';
    return h.habis ? G.badge('Habis ' + G.blnS(h.habis) + ' ' + h.habis.slice(0, 4), G.blnSelisih(kini(), h.habis) <= 6 ? 'bad' : 'warn') : h.sisa < 0 ? G.badge('Lewat nilai', 'bad') : G.badge('Cukup', 'ok') + '<div class="small muted">' + (h.ujung < 1e6 ? 'pas sampai berakhir' : 'sisa akhir ± ' + G.jt(h.ujung)) + '</div>';
  }

  // ---------- Daftar kontrak ----------
  async function viewKontrak(v) {
    await muat();
    if (G.param && kb(G.param)) return rinci(v, kb(G.param));
    var all = ks().map(function (k) { return { k: k, h: hitung(k) }; }), jl = all.filter(function (x) { return jalan(x.k, x.h); }), l = K.st === 'jalan' ? jl : K.st === 'selesai' ? all.filter(function (x) { return jl.indexOf(x) < 0; }) : all;
    var nl = jl.filter(function (x) { return x.k.nilai; }), nilai = nl.reduce(function (s, x) { return s + x.k.nilai; }, 0), tot = nl.reduce(function (s, x) { return s + x.h.tot; }, 0);
    var ph = jl.map(function (x) { return [x.k, perhatian(x.k, x.h).filter(function (p) { return p[0]; })]; }).filter(function (p) { return p[1].length; });
    var ths = G.uniq(rs().filter(function (r) { return r.k; }).map(function (r) { return r.bln.slice(0, 4); }).concat(kini().slice(0, 4))).sort(); if (ths.indexOf(K.th) < 0) K.th = lalu().slice(0, 4);
    v.innerHTML = '<div class="toolbar filt">' + G.chips([['jalan', 'Berjalan', jl.length], ['selesai', 'Selesai', all.length - jl.length], ['', 'Semua', all.length]], K.st, 'kontrak.st') + '<span class="spacer"></span>' + G.btn('Export Excel', 'kontrak.excel', { dis: !l.length }) + (G.canEdit() ? G.btn('Kontrak baru', 'kontrak.edit') + G.btn('Catat realisasi', 'kontrak.baru', { cls: 'primary', dis: !ks().length }) : '') + '</div>' +
      '<div class="kpis">' + G.kpi('Kontrak berjalan', jl.length) + G.kpi('Nilai kontrak', G.jt(nilai), nl.length < jl.length ? (jl.length - nl.length) + ' kontrak belum ada nilainya' : '') + G.kpi('Realisasi', G.jt(tot), G.pct(tot / nilai) + ' dari nilai kontrak') + G.kpi('Sisa nilai', G.jt(nilai - tot)) + G.kpi('Perlu perhatian', ph.length, 'kontrak') + '</div>' +
      (ph.length ? '<div class="card card-pad"><h4 class="section-title">Perlu perhatian</h4><div class="perlu">' + ph.map(function (p) { return '<div><a href="#/kontrak/' + esc(p[0].id) + '"><b>' + esc(p[0].nama) + '</b></a>' + poin(p[1]) + '</div>'; }).join('') + '</div></div>' : '') +
      G.table(['Kontrak', 'Masa', '#Nilai', 'Realisasi', '#Sisa', 'Perkiraan'], l.map(function (x) {
        var k = x.k, h = x.h;
        return { act: 'kontrak.buka', id: k.id, cls: 'clickable', c: ['<div><b>' + esc(k.nama) + '</b><div class="small muted">' + esc(k.no) + '</div><div class="small muted">' + esc(k.vendor) + '</div></div>',
          '<div>' + (k.akhir ? G.meter(h.waktu, 'abu', 'Waktu berjalan ' + G.pct(h.waktu)) + '<div class="small">sampai ' + G.fmtShort(k.akhir) + '</div><div class="small muted">' + (h.hari < 0 ? 'sudah berakhir' : G.nf(h.hari) + ' hari lagi') + '</div>' : '<span class="muted">Belum diisi</span>') + '</div>',
          k.nilai ? G.rp(k.nilai) : '-', '<div>' + (k.nilai ? G.meter(h.pk, h.pk > 1 ? 'bad' : '', 'Nilai terpakai ' + G.pct(h.pk)) : '') + '<div class="small"><b>' + G.rp(h.tot) + '</b></div><div class="small muted">' + (k.nilai ? G.pct(h.pk) : '') + '</div></div>', k.nilai ? G.rp(h.sisa) : '-', '<div>' + perkiraan(k, h) + '</div>'] };
      }), 'Belum ada kontrak') +
      '<div class="card card-pad"><div class="kepala"><h4 class="section-title">Realisasi per bulan (juta rupiah)</h4>' + G.chips(ths.map(function (t) { return [t, t]; }), K.th, 'kontrak.th') + '</div>' + peta(l, K.th) + kunci() + '</div>';
  }
  function kunci() { return '<div class="kunci small">' + [['ok', 'SA', 'sudah SA'], ['ro', 'Inv', 'sudah invoice'], ['warn', 'RO / PR', 'belum SA'], ['warn', '?', 'nomor dokumen belum diisi'], ['kosong', 'isi', 'belum dicatat']].map(function (a) { return '<span><i class="pt ' + a[0] + '">' + a[1] + '</i> ' + a[2] + '</span>'; }).join('') + '</div>'; }
  function peta(l, th) {
    var bl = G.blnDaftar(th + '-01', th + '-12');
    return '<div class="table-wrap polos"><table class="grid peta"><thead><tr><th>Kontrak</th>' + bl.map(function (m) { return '<th class="c">' + G.blnS(m) + '</th>'; }).join('') + '<th class="num">Jumlah</th></tr></thead><tbody>' + l.map(function (x) {
      return '<tr><th scope="row"><a href="#/kontrak/' + esc(x.k.id) + '">' + esc(x.k.nama) + '</a></th>' + bl.map(function (m) { return '<td class="c">' + sel(x, m) + '</td>'; }).join('') + '<td class="num">' + G.jt(bl.reduce(function (s, m) { return s + (x.h.per[m] || 0); }, 0)) + '</td></tr>';
    }).join('') + '</tbody></table></div>';
  }
  function sel(x, m) {
    var r = x.h.l.filter(function (r) { return r.bln === m; }), k = x.k, ed = G.canEdit();
    if (!r.length) {
      if (m > lalu() || (k.mulai && m < k.mulai.slice(0, 7)) || (k.akhir && m > k.akhir.slice(0, 7))) return '';
      return ed ? '<button type="button" class="pt kosong" data-act="kontrak.baru" data-id="' + esc(k.id) + '" data-v="' + m + '" data-tip="' + esc(k.nama + '|' + G.monthName(m) + '|Belum dicatat, klik untuk mengisi') + '">isi</button>' : '<span class="pt kosong">isi</span>';
    }
    var s = r.map(st).sort(function (a, b) { return a[3] - b[3]; })[0], n = jml(r);
    return '<button type="button" class="pt ' + s[2] + '" data-act="' + (ed && r.length === 1 ? 'kontrak.ubah' : 'kontrak.buka') + '" data-id="' + esc(ed && r.length === 1 ? r[0].id : k.id) + '" data-tip="' + esc([k.nama, G.monthName(m), G.rp(n), s[1]].concat(r.map(function (z) { return z.sa ? 'SA ' + z.sa : ''; })).join('|')) + '"><b>' + G.nf(Math.round(n / 1e5) / 10) + '</b><small>' + s[0] + '</small></button>';
  }

  // ---------- Rincian satu kontrak ----------
  function dok(r) {
    var a = [['PR', r.pr], ['RO', r.ro], ['SA', r.sa], ['Invoice', r.inv ? r.inv + (r.tglInv ? ' (' + G.fmtShort(r.tglInv) + ')' : '') : '']].filter(function (d) { return d[1]; });
    return a.length ? '<dl class="dok">' + a.map(function (d) { return '<dt>' + d[0] + '</dt><dd>' + esc(d[1]) + '</dd>'; }).join('') + '</dl>' : '<span class="muted">-</span>';
  }
  function rinci(v, k) {
    var h = hitung(k), p = perhatian(k, h), ed = G.canEdit(), kum = 0, b = h.l.map(function (r) { kum += r.nilai || 0; return { r: r, kum: kum }; }).reverse(), bt = rsAll().filter(function (r) { return r.batal && r.k === k.id; }), gr = h.akhir ? G.blnDaftar(h.awal, h.akhir).slice(-24) : [], pg = pb(k.rk);
    v.innerHTML = '<div class="toolbar filt"><a class="btn" href="#/kontrak">‹ Semua kontrak</a><span class="spacer"></span>' + G.btn('PDF laporan realisasi', 'kontrak.pdf', { id: k.id, dis: !h.l.length }) + G.btn('Excel', 'kontrak.excel1', { id: k.id, dis: !h.l.length }) + (ed ? G.btn('Ubah kontrak', 'kontrak.edit', { id: k.id }) + G.btn('Catat realisasi', 'kontrak.baru', { cls: 'primary', id: k.id }) : '') + '</div>' +
      '<div class="kpis">' + G.kpi('Nilai kontrak', k.nilai ? G.jt(k.nilai) : '-', k.nilai ? G.rp(k.nilai) : 'Belum diisi') + G.kpi('Realisasi', G.jt(h.tot), G.rp(h.tot)) + G.kpi('Sisa nilai', k.nilai ? G.jt(h.sisa) : '-', k.nilai ? G.rp(h.sisa) : '') + G.kpi('Rata-rata per bulan', G.jt(h.rata), '3 bulan terakhir yang tercatat') + G.kpi('Sisa waktu', h.hari == null ? '-' : h.hari < 0 ? 'Berakhir' : G.nf(h.hari) + ' hari', k.akhir ? 'sampai ' + G.fmtShort(k.akhir) : 'Belum diisi') + '</div>' +
      '<div class="dua kartu"><div class="card card-pad"><h4 class="section-title">Nilai dan waktu</h4>' + (k.nilai ? '<div class="ukur"><span>Nilai terpakai</span><b>' + G.pct(h.pk) + '</b>' + G.meter(h.pk, h.pk > 1 ? 'bad' : '') + '</div>' : '') + (isFinite(h.waktu) ? '<div class="ukur"><span>Waktu berjalan</span><b>' + G.pct(h.waktu) + '</b>' + G.meter(h.waktu, 'abu') + '</div>' : '') +
      (h.ujung >= 1e6 && !h.habis && h.sisa >= 0 ? '<p class="small muted" style="margin:10px 0 0">Dengan rata-rata itu, sisa nilai saat kontrak berakhir sekitar ' + G.jt(h.ujung) + '.</p>' : '') + (p.length ? '<div style="margin-top:12px">' + poin(p) + '</div>' : '') + '</div>' +
      '<div class="card card-pad"><h4 class="section-title">Data kontrak</h4><dl class="kv2">' + [['Pekerjaan', k.judul], ['Nomor', k.no], ['Vendor', k.vendor], ['Masa', k.mulai ? G.fmtDate(k.mulai) + ' sampai ' + (k.akhir ? G.fmtDate(k.akhir) : 'belum diisi') : ''], ['Nilai awal', k.nilaiAwal && k.nilaiAwal !== k.nilai ? G.rp(k.nilaiAwal) : ''], ['Komitmen TKDN', k.tkdn ? G.nf(k.tkdn) + '%' : ''], ['Program RK', pg ? pg.nama : ''], ['Catatan', k.ket]].filter(function (d) { return d[1]; }).map(function (d) { return '<dt>' + d[0] + '</dt><dd>' + esc(d[1]) + '</dd>'; }).join('') + '</dl></div></div>' +
      (gr.length > 1 ? '<div class="card card-pad"><h4 class="section-title">Realisasi per bulan' + (gr.length === 24 ? ', 24 bulan terakhir' : '') + '</h4>' + G.kolom(gr.map(function (m) { return { l: G.blnS(m), th: m.slice(5) === '01' || m === gr[0] ? m.slice(0, 4) : '', v: h.per[m] || 0, t: G.monthName(m) + '|' + (h.per[m] == null ? 'Belum dicatat' : G.rp(h.per[m])) }; }), 'Realisasi per bulan ' + k.nama) + '</div>' : '') +
      G.table(['Bulan', '#Nilai', '#Kumulatif', 'Status', 'Dokumen', 'Keterangan', ''], b.map(function (x) {
        var r = x.r, s = st(r);
        return { c: ['<b class="nowrap">' + G.monthName(r.bln) + '</b>', r.nihil ? '-' : G.rp(r.nilai), '<div>' + G.rp(x.kum) + (k.nilai ? '<div class="small muted">' + G.pct(x.kum / k.nilai) + '</div>' : '') + '</div>', G.badge(s[0] === '?' ? 'Belum diisi' : s[0] === '-' ? 'Tidak ada' : s[0] === 'Inv' ? 'Invoice' : s[0], s[2]), dok(r), '<span class="small">' + esc(r.ket || '') + '</span>', ed ? '<div class="fleet-acts">' + G.btn('Ubah', 'kontrak.ubah', { cls: 'sm', id: r.id }) + '</div>' : ''] };
      }), 'Belum ada realisasi') +
      ((k.log || []).length ? '<div class="card card-pad"><h4 class="section-title">Riwayat perubahan nilai dan masa</h4><ul class="lst">' + k.log.slice().reverse().map(function (g) { return '<li><span>' + esc((g.nilai !== g.nilai2 ? G.rp(g.nilai) + ' menjadi ' + G.rp(g.nilai2) + '. ' : '') + (g.akhir !== g.akhir2 ? 'Berakhir ' + (G.fmtDate(g.akhir) || 'kosong') + ' menjadi ' + (G.fmtDate(g.akhir2) || 'kosong') + '. ' : '') + (g.ket || '')) + '</span><span class="small muted">' + esc(G.stampTxt(g.at)) + '</span></li>'; }).join('') + '</ul></div>' : '') +
      (bt.length ? '<details class="card set-sec"><summary><span class="set-t">Dibatalkan (' + bt.length + ')</span><span class="set-chev" aria-hidden="true"></span></summary><div class="set-body"><ul class="lst">' + bt.sort(urut).map(function (r) { return '<li><span>' + G.monthName(r.bln) + ', ' + G.rp(r.nilai) + '</span>' + (ed ? G.btn('Pulihkan', 'kontrak.pulih', { cls: 'sm', id: r.id }) : '') + '</li>'; }).join('') + '</ul></div></details>' : '');
    return { t: k.nama, s: 'Kontrak ' + (k.no || '-') + (k.vendor ? ', ' + k.vendor : '') };
  }

  // ---------- Form ----------
  function formK(k) {
    var b = !k; k = k || { nama: '', judul: '', no: '', vendor: '', mulai: '', akhir: '', nilai: 0, rk: '', ket: '', aktif: true };
    function uang(id, n, o) { return G.inp(id, n ? G.nf(n) : '', Object.assign({ mode: 'decimal' }, o)); }
    G.drawer(b ? 'Kontrak baru' : k.nama, b ? 'Data kontrak' : 'Kontrak ' + esc(k.no || ''), '<form data-sub="kontrak.simpanK" data-id="' + esc(k.id || '') + '"><div class="fleet-form">' +
      G.fld('Nama singkat', G.inp('k_nama', k.nama, { attr: 'required', ph: 'Cleaning Service' })) + G.fld('Program RK', G.sel('k_rk', [['', 'Di luar RK']].concat(prog().map(function (p) { return [p.id, p.nama]; })), k.rk)) +
      G.fld('Judul pekerjaan', G.inp('k_judul', k.judul), 'wide') + G.fld('Nomor kontrak', G.inp('k_no', k.no)) + G.fld('Vendor', G.inp('k_vendor', k.vendor)) +
      G.fld('Mulai', G.inp('k_mulai', k.mulai, { type: 'date' })) + G.fld('Berakhir', G.inp('k_akhir', k.akhir, { type: 'date' })) +
      G.fld('Nilai kontrak sekarang', uang('k_nilai', k.nilai, { ph: '12.500.000.000 atau 12,5 M' })) + G.fld('Nilai awal', uang('k_awal', k.nilaiAwal), '', 'Terisi sendiri saat nilai diubah') +
      G.fld('Direktur vendor', G.inp('k_dir', k.dir), '', 'Untuk tanda tangan di PDF') + G.fld('Komitmen TKDN (%)', G.inp('k_tkdn', k.tkdn ? G.nf(k.tkdn) : '', { mode: 'decimal' })) +
      (b ? '' : G.fld('Alasan perubahan nilai atau masa', G.inp('k_alasan', '', { ph: 'Misalnya Amandemen I' }), 'wide', 'Isi hanya bila nilai atau tanggal berakhir berubah. Tercatat di riwayat.')) + G.fld('Catatan', G.inp('k_ket', k.ket), 'wide') +
      '<div class="fleet-actions"><button class="btn primary" type="submit">Simpan</button>' + (b ? '' : k.aktif === false ? G.btn('Aktifkan lagi', 'kontrak.aktif', { id: k.id, v: '1' }) : G.btn('Tandai selesai', 'kontrak.aktif', { id: k.id, v: '' })) + '</div></div></form>');
  }
  function kOpts(r) { return [['', 'Tanpa kontrak']].concat(ks().filter(function (k) { return k.aktif !== false || k.id === r.k; }).map(function (k) { return [k.id, k.nama]; })); }
  function formR(r, baru) {
    var th = +kini().slice(0, 4), ty = []; for (var t = Math.min(2023, +r.bln.slice(0, 4)); t <= th + 1; t++) ty.push(String(t));
    G.drawer(baru ? 'Catat realisasi' : G.monthName(r.bln), baru ? 'Satu baris untuk satu bulan pekerjaan' : esc(r.k && kb(r.k) ? kb(r.k).nama : (pb(r.rk) || {}).nama || ''), '<form data-sub="kontrak.simpanR" data-id="' + esc(baru ? '' : r.id) + '"><div class="fleet-form">' +
      G.fld('Kontrak', G.sel('x_k', kOpts(r), r.k, 'kontrak.pilihK'), 'wide') + '<div class="wide' + (r.k ? ' hidden' : '') + '" id="x_rkbox">' + G.fld('Program RK', G.sel('x_rk', [['', 'Pilih program…']].concat(prog().map(function (p) { return [p.id, p.nama]; })), r.rk)) + '</div>' +
      G.fld('Bulan pekerjaan', G.sel('x_b', G.blnOpts, r.bln.slice(5))) + G.fld('Tahun', G.sel('x_t', ty, r.bln.slice(0, 4))) +
      G.fld('Nilai tanpa PPN', G.inp('x_nilai', r.nilai ? G.nf(r.nilai) : '', { mode: 'decimal', ph: '250.000.000' }), 'wide') + '<label class="cekbox wide"><input type="checkbox" id="x_nihil"' + (r.nihil ? ' checked' : '') + '> Tidak ada pekerjaan di bulan ini</label>' +
      G.fld('Nomor PR', G.inp('x_pr', r.pr)) + G.fld('Nomor RO / PO', G.inp('x_ro', r.ro)) + G.fld('Nomor SA', G.inp('x_sa', r.sa), 'wide', 'Lebih dari satu nomor dipisah koma') + G.fld('Nomor invoice', G.inp('x_inv', r.inv)) + G.fld('Tanggal invoice', G.inp('x_tglInv', r.tglInv, { type: 'date' })) + G.fld('Keterangan', G.inp('x_ket', r.ket), 'wide') +
      '<div class="fleet-actions"><button class="btn primary" type="submit">Simpan</button>' + (baru ? '' : G.btn('Batalkan catatan ini', 'kontrak.batal', { cls: 'danger', id: r.id })) + '</div></div></form>');
  }
  // Isian awal: bulan pertama yang kosong, PR dan RO meneruskan bulan sebelumnya di tahun yang sama
  function rBaru(kid, bln, rk) {
    var k = kb(kid), h = k && hitung(k); bln = bln || (h && h.kosong[0]) || (h && h.akhir && G.blnTambah(h.akhir, 1) <= kini() ? G.blnTambah(h.akhir, 1) : lalu());
    var s = h ? h.l.filter(function (r) { return r.bln < bln && r.bln.slice(0, 4) === bln.slice(0, 4); }).pop() : null;
    return { k: k ? k.id : '', rk: rk || '', bln: bln, nilai: 0, pr: s ? s.pr || '' : '', ro: s ? s.ro || '' : '', sa: '', inv: '', tglInv: '', ket: '' };
  }
  async function tulis(ch, msg, buka) {
    G.loading('Menyimpan…');
    try { await DB.save(ch, 'kontrak'); if (!buka) G.closeDrawer(); G.toast(msg); await G.render(); return true; } catch (e) { G.toast('Belum tersimpan. ' + e.message, true); return false; } finally { G.loading(false); }
  }
  function ganti(id, o) { return function (l) { return l.map(function (x) { return x.id === id ? G.cap(Object.assign({}, x, o)) : x; }); }; }

  // tautan dan grafik dipakai halaman Babat, Cleaning Service, dan Layanan Service: rekapnya dicocokkan dengan catatan kontrak
  function tautan(kid, bln, nilai) {
    var k = kb(kid), n = Math.round(nilai || 0); if (!k || !G.fitur('kontrak')) return '';
    var l = rs().filter(function (r) { return r.k === kid && r.bln === bln; }), t = jml(l), ln = '<a href="#/kontrak/' + esc(kid) + '">Monitoring Kontrak</a>', ed = G.canEdit() && l.length < 2;
    if (l.length && Math.abs(t - n) < 1) return '<div class="note ok">Nilainya sama dengan ' + ln + ': ' + G.rp(t) + '. ' + esc(st(l[0])[1]) + '.</div>';
    if (l.length) return n ? '<div class="note warn kepala"><span>' + ln + ' mencatat ' + G.rp(t) + ', rekap ini ' + G.rp(n) + '.</span>' + (ed ? G.btn('Samakan dengan rekap', 'kontrak.masuk', { cls: 'sm', id: kid, v: bln + '|' + n }) : '') + '</div>' : '<div class="note">' + ln + ' mencatat ' + G.rp(t) + ' untuk bulan ini. Rinciannya belum ada di halaman ini.</div>';
    return n && bln < kini() ? '<div class="note kepala"><span>Rekap ini belum masuk ' + ln + '.</span>' + (ed ? G.btn('Masukkan ' + G.rp(n), 'kontrak.masuk', { cls: 'sm primary', id: kid, v: bln + '|' + n }) : '') + '</div>' : '';
  }

  function grafik(kid, bln) {
    var k = kb(kid), h = k && hitung(k); if (!h || !h.l.length || !G.fitur('kontrak')) return '';
    return '<div class="card card-pad"><h4 class="section-title">Tagihan 12 bulan terakhir</h4>' + G.kolom(G.blnDaftar(G.blnTambah(bln, -11), bln).map(function (m) { return { l: G.blnS(m), th: m.slice(5) === '01' ? m.slice(0, 4) : '', v: h.per[m] || 0, on: m === bln, t: G.monthName(m) + '|' + (h.per[m] == null ? 'Belum dicatat' : G.rp(h.per[m])) }; }), 'Tagihan ' + k.nama + ' 12 bulan terakhir') + '<p class="small muted ket2">Dari <a href="#/kontrak/' + esc(kid) + '">Monitoring Kontrak</a>.</p></div>';
  }

  // ---------- Realisasi RK ----------
  function rkTahun(th) {
    return prog().filter(function (p) { return p.aktif !== false; }).map(function (p) {
      var t = (p.th || {})[th] || {}, b = {}, l = rs().filter(function (r) { return r.bln.slice(0, 4) === th && rkOf(r) === p.id; });
      l.forEach(function (r) { var m = +r.bln.slice(5); b[m] = (b[m] || 0) + (r.nilai || 0); });
      var ms = Object.keys(b).map(Number).sort(function (a, c) { return a - c; }), o = { p: p, t: t, b: b, l: l, rkap: t.rkap || 0, tot: jml(l) + (t.lain || 0) };
      // Proyeksi setahun hanya untuk tahun berjalan: rata-rata 3 bulan terakhir untuk bulan yang belum tercatat
      if (th === kini().slice(0, 4) && ms.length >= 3) o.proy = o.tot + ms.slice(-3).reduce(function (s, m) { return s + b[m]; }, 0) / 3 * (12 - ms[ms.length - 1]);
      return o;
    });
  }
  function kurs() { return ((DB.peek('master') || {}).rk || {}).kurs || 17000; }
  function U(n) { return R.usd ? 'US$' + G.nf(Math.round((n || 0) / kurs())) : G.rp(n); }
  function namaP(p) { return '<div><b>' + esc(p.nama) + '</b><div class="small muted">' + esc(p.grup) + '</div></div>'; }
  // Tahun yang belum berjalan: RKAP dibandingkan dengan proyeksi realisasi tahun sebelumnya
  function rencana(br, ra, s, ket) {
    var th = String(+R.th - 1), y = {}, jt = function (n) { return R.usd ? U(n) : G.jt(n); };
    rkTahun(th).forEach(function (o) { y[o.p.id] = { n: o.proy || o.tot, penuh: !!o.proy }; });
    var py = br.reduce(function (a, o) { return a + (y[o.p.id] || { n: 0 }).n; }, 0), ku = br.filter(function (o) { return (y[o.p.id] || { n: 0 }).n > o.rkap; }).length;
    return '<div class="kpis">' + G.kpi('RKAP ' + R.th, jt(ra), br.length + ' program') + G.kpi('Usulan', jt(s(br.map(function (o) { return o.t; }), 'usul'))) + G.kpi('Rekomendasi', jt(s(br.map(function (o) { return o.t; }), 'rekom'))) + G.kpi('Proyeksi ' + th, jt(py), 'program yang sama') + G.kpi('RKAP di bawah proyeksi', ku, 'program') + '</div>' + ket +
      G.table(['Program', '#Usulan', '#Rekomendasi', '#RKAP ' + R.th, '#Proyeksi ' + th, 'RKAP dibanding ' + th], br.map(function (o) {
        var a = y[o.p.id] || { n: 0 }, x = a.n ? o.rkap / a.n : NaN;
        return { act: 'kontrak.rkBuka', id: o.p.id, cls: 'clickable', c: [namaP(o.p), o.t.usul ? U(o.t.usul) : '-', o.t.rekom ? U(o.t.rekom) : '-', '<b>' + U(o.rkap) + '</b>', a.n ? '<div>' + U(a.n) + (a.penuh ? '' : '<div class="small muted">baru yang tercatat</div>') + '</div>' : '-',
          a.n ? '<div>' + G.meter(x, x < 1 ? 'warn' : '') + '<div class="small">' + G.pct(x, 0) + (x < 1 ? ', kurang ' + jt(a.n - o.rkap) : '') + '</div></div>' : '<span class="muted">Belum ada realisasi ' + th + '</span>'] };
      }), 'Belum ada RKAP ' + R.th) + '<p class="small muted ket2">Proyeksi ' + th + ' adalah realisasi yang tercatat ditambah rata-rata 3 bulan terakhir untuk bulan yang belum dicatat.</p>';
  }
  async function viewRk(v) {
    await muat();
    var ths = G.uniq(rs().map(function (r) { return r.bln.slice(0, 4); }).concat(kini().slice(0, 4), prog().reduce(function (a, p) { return a.concat(Object.keys(p.th || {})); }, []))).sort(); if (ths.indexOf(R.th) < 0) R.th = kini().slice(0, 4);
    var d = rkTahun(R.th), br = d.filter(function (o) { return o.rkap; }), s = function (l, k) { return l.reduce(function (a, o) { return a + (o[k] || 0); }, 0); }, ra = s(br, 'rkap'), re = s(br, 'tot'), lr = s(d.filter(function (o) { return !o.rkap; }), 'tot'), bl = G.blnDaftar(R.th + '-01', R.th + '-12'), pj = d.some(function (o) { return o.proy; }), ada = d.filter(function (o) { return o.rkap || o.tot; });
    var bul = bl.map(function (m, i) { return s(d.map(function (o) { return { n: o.b[i + 1] || 0 }; }), 'n'); }), lain = s(d.map(function (o) { return { n: o.t.lain || 0 }; }), 'n');
    var atas = '<div class="toolbar filt">' + G.chips(ths.map(function (t) { return [t, t]; }), R.th, 'kontrak.rkTh') + '<span class="spacer"></span>' + G.chips([['', 'Rupiah'], ['1', 'US$']], R.usd ? '1' : '', 'kontrak.rkUsd') + G.btn('Export Excel', 'kontrak.rkExcel', { dis: !ada.length }) + (G.canEdit() ? G.btn('Catat realisasi', 'kontrak.baru', { cls: 'primary', v: '' }) : '') + '</div>',
      ket = R.usd ? '<div class="note">Kurs ' + G.rp(kurs()) + ' per US$.' + (G.canEdit() ? ' ' + G.btn('Ubah kurs', 'kontrak.kurs', { cls: 'sm' }) : '') + '</div>' : '';
    if (R.th > kini().slice(0, 4) && !re && !lr) { v.innerHTML = atas + rencana(br, ra, s, ket); return; }
    v.innerHTML = atas +
      '<div class="kpis">' + (!ra ? G.kpi('RKAP ' + R.th, '-', 'belum diisi') + G.kpi('Realisasi', R.usd ? U(lr) : G.jt(lr), 'semua program') : G.kpi('RKAP ' + R.th, U(ra).replace(/^Rp.*/, G.jt(ra)), br.length + ' program') + G.kpi('Realisasi', R.usd ? U(re) : G.jt(re), 'program yang ada RKAP') + G.kpi('Serapan', G.pct(re / ra), 'dari RKAP') + G.kpi(re > ra ? 'Melebihi RKAP' : 'Sisa RKAP', R.usd ? U(Math.abs(ra - re)) : G.jt(Math.abs(ra - re))) + G.kpi('Di luar RKAP', R.usd ? U(lr) : G.jt(lr), 'program tanpa RKAP')) + '</div>' + ket +
      G.table(['Program', '#RKAP', '#Realisasi', 'Serapan', '#Sisa'].concat(pj ? ['#Proyeksi setahun'] : []), ada.map(function (o) {
        var x = o.rkap ? o.tot / o.rkap : NaN;
        return { act: 'kontrak.rkBuka', id: o.p.id, cls: 'clickable', c: [namaP(o.p), o.rkap ? U(o.rkap) : '<span class="muted">-</span>', U(o.tot), o.rkap ? '<div>' + G.meter(x, x > 1 ? 'bad' : x > .9 ? 'warn' : '') + '<div class="small">' + G.pct(x) + (x > 1 ? ', melebihi RKAP' : '') + '</div></div>' : '<span class="muted">Tidak ada RKAP</span>', o.rkap ? U(o.rkap - o.tot) : '-'].concat(pj ? [o.proy ? '<div>' + U(o.proy) + (o.rkap ? '<div class="small ' + (o.proy > o.rkap ? 'kurang' : 'muted') + '">' + G.pct(o.proy / o.rkap, 0) + ' RKAP</div>' : '') + '</div>' : '-'] : []) };
      }), 'Belum ada data ' + R.th) + (pj ? '<p class="small muted ket2">Proyeksi memakai rata-rata 3 bulan terakhir untuk bulan yang belum dicatat.</p>' : '') +
      (ada.length ? '<div class="card card-pad"><h4 class="section-title">Per bulan (' + (R.usd ? 'ribu US$' : 'juta rupiah') + ')</h4><div class="table-wrap polos"><table class="grid peta angka"><thead><tr><th>Program</th>' + bl.map(function (m) { return '<th class="num">' + G.blnS(m) + '</th>'; }).join('') + (lain ? '<th class="num">Tanpa rincian</th>' : '') + '<th class="num">Jumlah</th></tr></thead><tbody>' + ada.map(function (o) {
        return '<tr class="clickable" data-act="kontrak.rkBuka" data-id="' + esc(o.p.id) + '"><th scope="row">' + esc(o.p.nama) + '</th>' + bl.map(function (m, i) { return '<td class="num">' + rb1(o.b[i + 1]) + '</td>'; }).join('') + (lain ? '<td class="num">' + rb1(o.t.lain) + '</td>' : '') + '<td class="num"><b>' + rb1(o.tot) + '</b></td></tr>';
      }).join('') + '</tbody><tfoot><tr><th scope="row">Jumlah</th>' + bul.map(function (n) { return '<td class="num">' + rb1(n) + '</td>'; }).join('') + (lain ? '<td class="num">' + rb1(lain) + '</td>' : '') + '<td class="num"><b>' + rb1(s(ada, 'tot')) + '</b></td></tr></tfoot></table></div></div>' : '');
  }
  function rb1(n) { return n == null || !n ? '<span class="muted">-</span>' : new Intl.NumberFormat('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(R.usd ? n / kurs() / 1e3 : n / 1e6); }
  function bukaRk(id) {
    var p = pb(id), t = (p.th || {})[R.th] || {}, ths = G.uniq(Object.keys(p.th || {}).concat(rs().filter(function (r) { return rkOf(r) === id; }).map(function (r) { return r.bln.slice(0, 4); }))).sort(), ed = G.canEdit(), kk = ks().filter(function (k) { return k.rk === id; }), tl = rs().filter(function (r) { return r.rk === id && r.bln.slice(0, 4) === R.th; }).sort(urut);
    function n(i, x, o) { return G.inp(i, x ? G.nf(x) : '', Object.assign({ mode: 'decimal' }, o)); }
    G.drawer(p.nama, esc(p.grup + (p.uid ? ', UID ' + p.uid : '')), G.table(['Tahun', '#RKAP', '#Realisasi', 'Serapan'], ths.map(function (y) { var o = rkTahun(y).filter(function (z) { return z.p.id === id; })[0] || { rkap: 0, tot: 0 }; return { c: ['<b>' + y + '</b>', o.rkap ? G.rp(o.rkap) : '-', G.rp(o.tot), o.rkap ? G.pct(o.tot / o.rkap) : '-'] }; }), 'Belum ada data') +
      (kk.length ? '<div><h4 class="section-title">Kontrak</h4><ul class="lst">' + kk.map(function (k) { return '<li><a href="#/kontrak/' + esc(k.id) + '">' + esc(k.nama) + '</a><span class="small muted">' + esc(k.no) + '</span></li>'; }).join('') + '</ul></div>' : '') +
      '<div><div class="kepala"><h4 class="section-title">Realisasi ' + R.th + ' tanpa kontrak</h4>' + (ed ? G.btn('Tambah', 'kontrak.baru', { cls: 'sm', v: '|' + id }) : '') + '</div>' + (tl.length ? '<ul class="lst">' + tl.map(function (r) { return '<li><span>' + G.monthName(r.bln) + '<div class="small muted">' + esc([r.ket, r.sa ? 'SA ' + r.sa : r.pr ? 'PR ' + r.pr : ''].filter(Boolean).join(' · ')) + '</div></span><span><b>' + G.rp(r.nilai) + '</b> ' + (ed ? G.btn('Ubah', 'kontrak.ubah', { cls: 'sm', id: r.id }) : '') + '</span></li>'; }).join('') + '</ul>' : '<p class="muted small" style="margin:0">Tidak ada.</p>') + '</div>' +
      (ed ? '<form data-sub="kontrak.rkSimpan" data-id="' + esc(id) + '"><h4 class="section-title">Anggaran ' + R.th + '</h4><div class="fleet-form">' + G.fld('RKAP', n('p_rkap', t.rkap)) + G.fld('Rekomendasi', n('p_rekom', t.rekom)) + G.fld('Usulan', n('p_usul', t.usul)) + G.fld('Realisasi tanpa rincian bulan', n('p_lain', t.lain)) + G.fld('Keterangan realisasi', G.inp('p_ket', t.lainKet), 'wide') + '<div class="fleet-actions"><button class="btn primary" type="submit">Simpan</button></div></div></form>' : ''), true);
  }

  // ---------- Cetak ----------
  function tabelR(k) {
    var kum = 0; return hitung(k).l.map(function (r, i) { kum += r.nilai || 0; return [i + 1, G.monthName(r.bln), r.pr || '', r.ro || '', r.sa || '', r.inv || '', G.tglX(r.tglInv), r.nilai || 0, k.nilai ? (r.nilai || 0) / k.nilai : '', kum, k.nilai ? kum / k.nilai : '', r.nihil ? 'Tidak ada pekerjaan' : r.ket || '']; });
  }
  var KOL = [['No', 5], ['Bulan pekerjaan', 18], ['PR', 14], ['RO / PO', 14], ['SA', 16], ['Invoice', 24], ['Tanggal invoice', 13], ['Nilai tanpa PPN', 19, '#,##0'], ['%', 8, '0.00%'], ['Kumulatif', 19, '#,##0'], ['% kumulatif', 11, '0.00%'], ['Keterangan', 44]];
  function info(k) { var h = hitung(k); return [['Nomor kontrak', k.no], ['Pekerjaan', k.judul || k.nama], ['Pihak kedua', k.vendor], ['Masa kontrak', G.fmtDate(k.mulai) + ' sampai ' + (G.fmtDate(k.akhir) || '-')], ['Nilai kontrak', k.nilai ? G.rp(k.nilai) + (k.nilaiAwal && k.nilaiAwal !== k.nilai ? ' (nilai awal ' + G.rp(k.nilaiAwal) + ')' : '') : '-'], ['Total realisasi', G.rp(h.tot) + (k.nilai ? ' (' + G.pct(h.pk, 2) + ')' : '')], ['Sisa nilai kontrak', k.nilai ? G.rp(h.sisa) : '-']].concat(k.tkdn ? [['Komitmen TKDN', G.nf(k.tkdn) + '%']] : []); }

  // Kedua menu ini bisa disembunyikan di Pengaturan. Data kontraknya tetap dimuat untuk vendor dan nomor kontrak di dokumen
  function bila(view) {
    return function (v) {
      if (G.fitur('kontrak')) return view(v);
      v.innerHTML = '<div class="card card-pad">' + G.empty('Menu ini sedang disembunyikan', 'Monitoring Kontrak dan Realisasi RK dibuka lagi setelah data SAP siap. Data yang sudah masuk tetap tersimpan.') + (G.canManage() ? '<div class="center">' + G.btn('Tampilkan lagi', 'app.fitur', { v: 'kontrak' }) + '</div>' : '') + '</div>';
    };
  }
  G.routes.kontrak = { t: 'Monitoring Kontrak', s: 'Nilai, masa, dan realisasi tiap kontrak General Service', need: ['master'], view: bila(viewKontrak) };
  G.routes.rk = { t: 'Realisasi RK', s: 'RKAP dan realisasi per program', need: ['master'], view: bila(viewRk) };
  G.mod.kontrak = {
    muat: muat, tautan: tautan, grafik: grafik, hitung: hitung, satu: kb, status: st,
    st: function (el) { K.st = el.getAttribute('data-v'); G.render(); }, th: function (el) { K.th = el.getAttribute('data-v'); G.renderKeep(); }, buka: function (el) { location.hash = '#/kontrak/' + el.getAttribute('data-id'); },
    edit: function (el) { formK(kb(el.getAttribute('data-id'))); }, ubah: function (el) { formR(rb(el.getAttribute('data-id'))); },
    baru: function (el) { var v = (el.getAttribute('data-v') || '').split('|'), id = el.getAttribute('data-id'); formR(rBaru(id || (el.hasAttribute('data-v') ? '' : (ks()[0] || {}).id), v[0], v[1]), true); },
    pilihK: function (el) { $('#x_rkbox').classList.toggle('hidden', !!el.value); if (!$('#x_pr').value && !$('#x_ro').value && el.value) { var r = rBaru(el.value, G.val('x_t') + '-' + G.val('x_b')); $('#x_pr').value = r.pr; $('#x_ro').value = r.ro; } },
    simpanK: function (el) {
      var id = el.getAttribute('data-id'), a = kb(id), n = { nama: G.val('k_nama'), rk: G.val('k_rk'), judul: G.val('k_judul'), no: G.val('k_no'), vendor: G.val('k_vendor'), mulai: G.val('k_mulai'), akhir: G.val('k_akhir'), nilai: G.angka(G.val('k_nilai')), nilaiAwal: G.angka(G.val('k_awal')), dir: G.val('k_dir'), tkdn: G.angka(G.val('k_tkdn')), ket: G.val('k_ket') };
      if (isNaN(n.nilai) || isNaN(n.nilaiAwal) || isNaN(n.tkdn)) return G.toast('Angka tidak terbaca. Contoh: 12.500.000.000 atau 12,5 M', true);
      if (n.mulai && n.akhir && n.akhir < n.mulai) return G.toast('Tanggal berakhir lebih awal dari tanggal mulai', true);
      if (a && (a.nilai !== n.nilai || a.akhir !== n.akhir)) { n.log = (a.log || []).concat([{ nilai: a.nilai, nilai2: n.nilai, akhir: a.akhir, akhir2: n.akhir, ket: G.val('k_alasan'), at: new Date().toISOString() }]); if (!n.nilaiAwal && a.nilai && a.nilai !== n.nilai) n.nilaiAwal = a.nilai; }
      return tulis({ kontrak: a ? ganti(id, n) : function (l) { return l.concat([G.cap(Object.assign({ id: G.uid('K'), aktif: true }, n))]); } }, 'Kontrak ' + n.nama + ' tersimpan');
    },
    aktif: function (el) { var on = !!el.getAttribute('data-v'); return tulis({ kontrak: ganti(el.getAttribute('data-id'), { aktif: on }) }, on ? 'Kontrak aktif lagi' : 'Kontrak ditandai selesai'); },
    simpanR: async function (el) {
      var id = el.getAttribute('data-id'), nh = G.val('x_nihil'), v = G.angka(G.val('x_nilai')), n = { k: G.val('x_k'), bln: G.val('x_t') + '-' + G.val('x_b'), nihil: nh, nilai: nh ? 0 : Math.round(v), pr: G.val('x_pr'), ro: G.val('x_ro'), sa: G.val('x_sa'), inv: G.val('x_inv'), tglInv: G.val('x_tglInv'), ket: G.val('x_ket') };
      n.rk = n.k ? '' : G.val('x_rk'); if (nh) n.pr = n.ro = n.sa = n.inv = n.tglInv = '';
      if (!n.k && !n.rk) return G.toast('Pilih kontrak atau program RK', true);
      if (!nh && !(v > 0)) return G.toast(isNaN(v) ? 'Nilai tidak terbaca. Contoh: 250.000.000' : 'Isi nilainya, atau centang tidak ada pekerjaan', true);
      var dbl = rs().filter(function (r) { return r.id !== id && r.bln === n.bln && r.k === n.k && (r.rk || '') === n.rk; });
      if (dbl.length && !(await G.ask('Bulan ini sudah ada catatannya', '<p>' + G.monthName(n.bln) + ' sudah berisi ' + G.rp(jml(dbl)) + '.</p><p>Simpan sebagai baris tambahan?</p>', 'Simpan tambahan'))) return;
      return tulis({ realisasi: id ? ganti(id, n) : function (l) { return l.concat([G.cap(Object.assign({ id: G.uid('R') }, n))]); } }, 'Realisasi ' + G.monthName(n.bln) + ' tersimpan');
    },
    batal: async function (el) { var id = el.getAttribute('data-id'), r = rb(id); if (await G.ask('Batalkan catatan ini?', 'Realisasi ' + G.monthName(r.bln) + ' sebesar ' + G.rp(r.nilai) + ' tidak dihitung lagi. Bisa dipulihkan dari halaman kontraknya.', 'Batalkan catatan', true)) return tulis({ realisasi: ganti(id, { batal: true }) }, 'Catatan dibatalkan'); },
    pulih: function (el) { return tulis({ realisasi: ganti(el.getAttribute('data-id'), { batal: false }) }, 'Catatan dipulihkan'); },
    masuk: async function (el) {
      var kid = el.getAttribute('data-id'), p = el.getAttribute('data-v').split('|'), n = +p[1], a = rs().filter(function (r) { return r.k === kid && r.bln === p[0]; })[0];
      if (a && !(await G.ask('Ubah nilai di Monitoring Kontrak?', G.monthName(p[0]) + ': ' + G.rp(a.nilai) + ' menjadi ' + G.rp(n) + '.', 'Ubah nilai'))) return;
      return tulis({ realisasi: a ? ganti(a.id, { nilai: n, nihil: false }) : function (l) { return l.concat([G.cap(Object.assign(rBaru(kid, p[0]), { id: G.uid('R'), nilai: n }))]); } }, 'Masuk Monitoring Kontrak: ' + G.rp(n));
    },
    excel: function () {
      return G.excel('Monitoring Kontrak GS ' + G.today(), [{ nama: 'Kontrak', judul: 'MONITORING KONTRAK GENERAL SERVICE RANTAU FIELD', kolom: [['No', 5], ['Kontrak', 28], ['Nomor', 14], ['Vendor', 34], ['Mulai', 13], ['Berakhir', 13], ['Nilai kontrak', 19, '#,##0'], ['Realisasi', 19, '#,##0'], ['%', 8, '0.0%'], ['Sisa', 19, '#,##0'], ['Rata-rata 3 bulan', 17, '#,##0'], ['Perkiraan', 26], ['Perlu perhatian', 60]],
        baris: ks().map(function (k, i) { var h = hitung(k); return [i + 1, k.nama, k.no, k.vendor, G.tglX(k.mulai), G.tglX(k.akhir), k.nilai || '', h.tot, k.nilai ? h.pk : '', k.nilai ? h.sisa : '', Math.round(h.rata), h.habis ? 'Nilai habis ' + G.monthName(h.habis) : h.ujung != null ? 'Cukup sampai berakhir' : '', perhatian(k, h).map(function (p) { return p[1]; }).join('. ')]; }) }].concat(ks().map(function (k) { return { nama: k.nama.replace(/[\\/*?:[\]]/g, ' '), judul: 'REALISASI ' + k.nama.toUpperCase(), info: info(k), kolom: KOL, baris: tabelR(k) }; })));
    },
    excel1: function (el) { var k = kb(el.getAttribute('data-id')); return G.excel('Realisasi ' + k.nama + ' ' + G.today(), [{ nama: 'Realisasi', judul: 'LAPORAN REALISASI PERJANJIAN', info: info(k), kolom: KOL, baris: tabelR(k), total: ['', 'Total realisasi', '', '', '', '', '', hitung(k).tot, '', '', '', ''] }]); },
    pdf: function (el) {
      var k = kb(el.getAttribute('data-id')), h = hitung(k), pj = ((DB.peek('master') || {}).rapat || {}).proses || {};
      return G.pdfTabel({ file: 'Laporan Realisasi ' + k.nama + ' ' + G.today(), judul: ['LAPORAN REALISASI PERJANJIAN'], info: info(k), kolom: [['No', 22, 'c'], ['Bulan pekerjaan', 74], ['PR', 58], ['RO / PO', 58], ['SA', 60], ['Nomor invoice', 92], ['Tgl invoice', 52], ['Nilai tanpa PPN', 82, 'r'], ['%', 36, 'r'], ['Kumulatif', 86, 'r'], ['% kum.', 40, 'r'], ['Keterangan', 108]],
        baris: tabelR(k).map(function (r) { r[6] = G.dmy(r[6].tgl); r[7] = G.nf(r[7]); r[8] = r[8] === '' ? '' : G.pct(r[8], 2); r[9] = G.nf(r[9]); r[10] = r[10] === '' ? '' : G.pct(r[10], 2); r[11] = /^Kertas Kerja/.test(r[11]) ? '' : r[11]; return r; }),
        total: [['Total realisasi', G.nf(h.tot), 7]].concat(k.nilai ? [['Sisa nilai kontrak', G.nf(h.sisa), 7]] : []), ttd: [['Pihak Pertama', '', pj.nama, pj.jab], ['Pihak Kedua', k.vendor, k.dir, k.dir ? 'Direktur' : '']] });
    },
    rkTh: function (el) { R.th = el.getAttribute('data-v'); G.render(); }, rkUsd: function (el) { R.usd = !!el.getAttribute('data-v'); G.renderKeep(); }, rkBuka: function (el) { bukaRk(el.getAttribute('data-id')); },
    rkSimpan: function (el) {
      var id = el.getAttribute('data-id'), th = R.th, o = {}, salah; [['rkap', 'p_rkap'], ['rekom', 'p_rekom'], ['usul', 'p_usul'], ['lain', 'p_lain']].forEach(function (f) { var n = G.angka(G.val(f[1])); if (isNaN(n)) salah = 1; o[f[0]] = n; }); o.lainKet = G.val('p_ket');
      if (salah) return G.toast('Angka tidak terbaca. Contoh: 750.000.000 atau 750 jt', true);
      return tulis({ rk: function (l) { return l.map(function (p) { if (p.id !== id) return p; var t = Object.assign({}, p.th); t[th] = Object.assign({}, t[th], o); return G.cap(Object.assign({}, p, { th: t })); }); } }, 'Anggaran ' + th + ' tersimpan');
    },
    kurs: function () { G.drawer('Kurs US$', 'Untuk tampilan US$ di Realisasi RK', '<form data-sub="kontrak.kursSimpan"><div class="fleet-form">' + G.fld('Rupiah per US$', G.inp('u_kurs', G.nf(kurs()), { mode: 'decimal' }), 'wide') + '<div class="fleet-actions"><button class="btn primary" type="submit">Simpan</button></div></div></form>'); },
    kursSimpan: function () { var n = G.angka(G.val('u_kurs')); if (!(n > 0)) return G.toast('Kurs tidak terbaca. Contoh: 15.000', true); return tulis({ master: function (m) { m.rk = Object.assign({}, m.rk, { kurs: n }); return m; } }, 'Kurs tersimpan'); },
    rkExcel: function () {
      var th = R.th, d = rkTahun(th).filter(function (o) { return o.rkap || o.tot; }), nf = '#,##0', bl = G.blnDaftar(th + '-01', th + '-12');
      return G.excel('Realisasi RK GS ' + th, [{ nama: 'RK ' + th, judul: 'REALISASI RENCANA KERJA GENERAL SERVICE RANTAU FIELD ' + th, kolom: [['No', 5], ['Program', 32], ['Grup', 28], ['Usulan', 18, nf], ['Rekomendasi', 18, nf], ['RKAP', 18, nf], ['Realisasi', 18, nf], ['Serapan', 10, '0.0%'], ['Sisa', 18, nf]].concat(bl.map(function (m) { return [G.blnS(m), 15, nf]; }), [['Tanpa rincian bulan', 18, nf]]),
        baris: d.map(function (o, i) { return [i + 1, o.p.nama, o.p.grup, o.t.usul || '', o.t.rekom || '', o.rkap || '', o.tot, o.rkap ? o.tot / o.rkap : '', o.rkap ? o.rkap - o.tot : ''].concat(bl.map(function (m, j) { return o.b[j + 1] || ''; }), [o.t.lain || '']); }) },
        { nama: 'Rincian', judul: 'RINCIAN REALISASI ' + th, kolom: [['Program', 32], ['Kontrak', 28], ['Bulan', 18], ['Nilai', 18, nf], ['PR', 16], ['RO / PO', 16], ['SA', 24], ['Invoice', 24], ['Keterangan', 50]], baris: d.reduce(function (a, o) { return a.concat(o.l.sort(urut).map(function (r) { return [o.p.nama, r.k && kb(r.k) ? kb(r.k).nama : '', G.monthName(r.bln), r.nilai, r.pr || '', r.ro || '', r.sa || '', r.inv || '', r.ket || '']; })); }, []) }]);
    }
  };
})(typeof self !== 'undefined' ? self : this);
