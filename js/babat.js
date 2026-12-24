/*
 * Babat: pembabatan rumput, pengangkutan sampah, dan penebangan pohon.
 * Volume bulanan dihitung dari reservasi yang selesai (js/reservasi.js). Laporan vendor yang diupload atau
 * volume yang diisi per lokasi menggantikannya, dan angka reservasi menjadi pembanding.
 *  - babat-lokasi  : daftar lokasi dan luasnya
 *  - babat-YYYY-MM : volume tiap lokasi per minggu, hanya untuk bulan yang diupload atau diisi langsung
 *  - pohon         : catatan penebangan di luar reservasi
 *  - babat-rekap   : volume bulan yang diupload atau diisi langsung. lv dan lp = lokasi dan pohon memakai laporan,
 *                    t = volume tanpa rincian, h = harga satuan bulan itu
 * Harga satuan, volume kontrak, dan penanda tangan ada di master.babat (terenkripsi).
 */
(function (root) {
  'use strict';
  var G = root.GS, esc = G.esc, $ = G.$, D = G.draf('babat'), S = { tab: 'rsv', bln: '', a: 'A', g: '', q: '', nol: false, n: 60 };
  // [kunci, uraian, satuan, kunci harga]
  var PK = [['A', 'Pembabatan rumput Area Rantau', 'm²', 'rumput'], ['B', 'Pembabatan rumput Area Serang Jaya', 'm²', 'rumput'], ['C', 'Pembabatan rumput Area Tanjung Seumantoh', 'm²', 'rumput'], ['smp', 'Pengangkutan dan pembuangan sampah', 'm³', 'smp'],
    ['p1', 'Penebangan pohon diameter 15-30 cm', 'batang', 'p1'], ['p2', 'Penebangan pohon diameter 30-50 cm', 'batang', 'p2'], ['p3', 'Penebangan pohon diameter 50-75 cm', 'batang', 'p3']];
  var UK = [['p1', '15-30 cm'], ['p2', '30-50 cm'], ['p3', '50-75 cm']], AR = [['A', 'Rantau'], ['B', 'Serang Jaya'], ['C', 'Tanjung Seumantoh'], ['S', 'Sampah']], RUMPUT = ['A', 'B', 'C'];

  function atur() { return (DB.peek('master') || {}).babat || {}; }
  function vk(k) { return (atur().vol || {})[k] || 0; }
  function hg(k, r) { return ((r && r.h) || atur().harga || {})[k] || 0; }
  function lok() { return DB.peek('babat-lokasi') || []; }
  function lb(id) { return lok().filter(function (l) { return l.id === id; })[0]; }
  function phn() { return DB.peek('pohon') || []; }
  function simpanan(m) { return (DB.peek('babat-rekap') || []).filter(function (r) { return r.bln === m; })[0]; }
  function pakaiLv() { return !!(simpanan(S.bln) || {}).lv; }
  function pBln(l, m) { return l.filter(function (p) { return !p.batal && p.tgl.slice(0, 7) === m; }); }
  function nama(m) { return 'babat-' + m; }
  function rinc() { return pakaiLv() ? DB.peek(nama(S.bln)) || [] : turun(S.bln).v; }
  function jml(a) { return a.reduce(function (s, x) { return s + (+x || 0); }, 0); }
  function b4(n) { return Math.round(n * 1e4) / 1e4; }
  function sat(u) { return u === 'M3' ? 'm³' : 'm²'; }
  function nilai(r) { return r ? PK.reduce(function (s, p) { return s + (r[p[0]] || 0) * hg(p[3], r); }, 0) : 0; }
  function bulat(n) { return Math.floor(Math.round(n) / 1000) * 1000; } // tagihan dibulatkan ke bawah per seribu
  function luas(r) { return r ? jml(RUMPUT.map(function (k) { return r[k]; })) : 0; }
  function btg(r) { return r ? (r.p1 || 0) + (r.p2 || 0) + (r.p3 || 0) : 0; }

  // Volume satu bulan: dari rincian. Kalau rinciannya belum lengkap, volume tanpa rincian (t) yang dipakai
  function ringkas(m, v, ll, pp, lama) {
    var o = Object.assign({}, lama, { bln: m }), by = {}, d = {}, t = o.t || {};
    PK.forEach(function (p) { d[p[0]] = 0; }); ll.forEach(function (l) { by[l.id] = l.a === 'S' ? 'smp' : l.a; });
    v.forEach(function (x) { if (by[x.l]) d[by[x.l]] += jml(x.v); }); pBln(pp, m).forEach(function (p) { d[p.uk] += +p.n || 0; });
    PK.forEach(function (p) { o[p[0]] = b4(Math.max(d[p[0]], t[p[0]] || 0)); });
    return o;
  }
  // Reservasi yang selesai di bulan m, disusun seperti laporan vendor: volume tiap lokasi per minggu dan daftar pohon
  function turun(m) {
    var v = {}, p = [];
    R.selesai(m).forEach(function (r) {
      var w = Math.min(3, Math.floor((r.sls.tgl.slice(8) - 1) / 7));
      (r.l || []).forEach(function (x) { var n = R.isi(r, x); if (n) (v[x.i] = v[x.i] || { l: x.i, v: [0, 0, 0, 0] }).v[w] += n; });
      (r.b || []).forEach(function (x, i) { var n = R.isi(r, x); if (n) p.push({ id: r.id + '-' + i, rsv: r.id, tgl: r.sls.tgl, lok: x.lk, phn: x.n, ker: 'Reservasi No. ' + r.no, uk: x.uk, n: n }); });
    });
    return { v: Object.keys(v).map(function (k) { return v[k]; }), p: p };
  }
  function pohonB(m) { return pBln(phn(), m).concat((simpanan(m) || {}).lp ? [] : turun(m).p); }
  function rb(m) {
    var s = simpanan(m), v = s && s.lv ? [] : turun(m).v, p = pohonB(m); if (!s && !v.length && !p.length) return undefined;
    var o = ringkas(m, v, lok(), p, s); if (s && s.lv) ['A', 'B', 'C', 'smp'].forEach(function (k) { o[k] = s[k] || 0; }); return o;
  }
  function rek() { return G.uniq((DB.peek('babat-rekap') || []).map(function (r) { return r.bln; }).concat(phn().filter(function (p) { return !p.batal; }).map(function (p) { return p.tgl.slice(0, 7); }), R.blnSelesai())).sort().map(rb).filter(Boolean); }
  // Volume tiap pekerjaan dari daftar reservasi: yang selesai memakai hasilnya, yang belum memakai rencananya
  function dariR(l) {
    var o = {}; PK.forEach(function (p) { o[p[0]] = 0; });
    l.forEach(function (r) { (r.l || []).forEach(function (x) { o[x.a === 'S' ? 'smp' : x.a] += R.isi(r, x); }); if (r.jns === 'pohon') r.b.forEach(function (x) { o[x.uk] += R.isi(r, x); }); }); return o;
  }
  function gantiRek(l, r) { return l.filter(function (x) { return x.bln !== r.bln; }).concat([r]).sort(function (a, b) { return a.bln.localeCompare(b.bln); }); }
  function rekapBaru(m, v, ll, pp, ubah) { return function (l) { var a = l.filter(function (x) { return x.bln === m; })[0]; return gantiRek(l, ringkas(m, v || DB.peek(nama(m)) || [], ll || lok(), pp || phn(), Object.assign({}, a, ubah))); }; }

  async function tulis(ch, msg, diam) {
    G.loading('Menyimpan…');
    try { await DB.save(ch, 'babat'); if (!diam) G.closeDrawer(); G.toast(msg); await G.render(); return true; } catch (e) { G.toast('Belum tersimpan. ' + e.message, true); return false; } finally { G.loading(false); }
  }

  // ---------- Reservasi ----------
  var NA = { A: 'Rantau', B: 'Serang Jaya', C: 'Tanjung Seumantoh' };
  function ukuran(x) { return 'diameter ' + UK.filter(function (u) { return u[0] === x.uk; })[0][1]; }
  function cetak(r, d) { return R.perintah(r, d); }
  var R = G.rsv.daftar({
    id: 'babat', nama: 'Babat', ket: 'Reservasi babat rumput, angkut sampah, dan tebang pohon', data: ['babat-lokasi', 'babat-rekap', 'pohon'], area: AR, atur: atur,
    jenis: [
      { k: 'rumput', t: 'Babat rumput', lokasi: true, cariPh: 'Cari jalan, gedung, atau lapangan…', area: RUMPUT, sat: 'm²', penuh: true, jeda: 14, foto: true, gs: true, pdf: cetak, kepala: function (r) { return 'Babat rumput Area ' + G.uniq(r.l.map(function (x) { return NA[x.a]; })).join(', '); } },
      { k: 'sampah', t: 'Angkut sampah', lokasi: true, area: ['S'], sat: 'm³', jeda: 1, foto: true, gs: true, pdf: cetak },
      { k: 'pohon', t: 'Tebang pohon', barisT: 'Pohon yang ditebang', tambah: 'Tambah pohon', foto: true, gs: true, pdf: cetak, baru: { uk: 'p1', q: 1, s: 'batang' }, ukuran: ukuran, txt: function (x, q) { return x.n + ' ' + ukuran(x) + ', ' + G.nf(q) + ' batang' + (x.lk ? ', ' + x.lk : ''); },
        kolom: [{ k: 'lk', t: 'Lokasi pohon', w: 6, wajib: true, saran: function () { return lok().filter(function (l) { return l.aktif !== false && l.a !== 'S'; }).map(function (l) { return l.n; }); } }, { k: 'n', t: 'Jenis pohon', w: 2, wajib: true, saran: ['Akasia', 'Angsana', 'Beringin', 'Jambu', 'Jati', 'Kelapa', 'Ketapang', 'Mahoni', 'Mangga', 'Nangka', 'Rambutan', 'Trembesi'] }, { k: 'uk', t: 'Diameter', w: 2, o: UK }, { k: 'q', t: 'Batang', w: 2, num: true }] }
    ],
    lokasi: function () { return lok().filter(function (l) { return l.aktif !== false; }).map(function (l) { return { id: l.id, n: l.n, a: l.a, g: l.g, s: l.s, v: l.l }; }); },
    lokasiBaru: function (a) { S.a = a; formL(); },
    // Pemakaian volume kontrak bulan itu setelah ditambah isian form
    info: function (f) {
      var m = (f.tgl || G.today()).slice(0, 7), a = dariR([f]), b = dariR(R.rencana(m)), ks = PK.filter(function (p) { return a[p[0]] > 0; }), rp = PK.reduce(function (s, p) { return s + a[p[0]] * hg(p[3]); }, 0);
      return ks.length ? '<div class="note hitung">' + ks.filter(function (p) { return vk(p[0]); }).map(function (p) { var t = a[p[0]] + b[p[0]], x = t / vk(p[0]); return '<div class="ukur"><span>' + esc(pendek(p)) + ', ' + G.monthName(m) + '</span><b>' + G.nf(Math.round(t)) + ' dari ' + G.nf(vk(p[0])) + ' ' + p[2] + '</b>' + G.meter(x, x > 1 ? 'warn' : '', G.pct(x) + ' dari volume kontrak') + '</div>'; }).join('') + (rp ? '<div class="ukur"><span>Perkiraan biaya reservasi ini</span><b>' + G.rp(rp) + '</b></div>' : '') + '</div>' : '';
    },
    pdfBulan: function (m) { var r = rincian(m); return r ? G.pdfRincian(Object.assign({ file: 'Rincian Pekerjaan Babat ' + m }, r)) : G.toast('Belum ada volume untuk ' + G.monthName(m), true); },
    spkRinci: function (m) { return rincian(m); }
  });
  function pendek(p) { return p[1].replace(/^Pembabatan rumput Area /, 'Rumput ').replace(/^Penebangan pohon diameter /, 'Pohon ').replace(/^Pengangkutan.*/, 'Sampah'); }
  // Lampiran SPK: volume satu bulan menurut jenis pekerjaan. Memakai laporan vendor bila sudah ada, selain itu reservasi bulan itu
  function rincian(m) {
    var s = simpanan(m) || {}, a = dariR(R.rencana(m)), r = rb(m) || {}, t = atur().ttd || {}, k = G.mod.kontrak.satu(atur().k) || {}; function n(x, lp) { return s[lp] ? r[x] || 0 : a[x]; }
    var kel = [['Pembabatan rumput', RUMPUT.map(function (x) { return ['Area ' + NA[x], n(x, 'lv'), 'm²']; })], ['Pembuangan sampah', [['Area Rantau, Serang Jaya, dan Tanjung Seumantoh', n('smp', 'lv'), 'm³']]],
      ['Penebangan pohon', [['Pohon sedang ukuran 15 sd 30 cm', n('p1', 'lp'), 'batang'], ['Pohon besar ukuran 30 sd 50 cm', n('p2', 'lp'), 'batang'], ['Pohon besar ukuran 50 sd 75 cm', n('p3', 'lp'), 'batang']]]].map(function (g) { return [g[0], g[1].filter(function (x) { return x[1] > 0; })]; }).filter(function (g) { return g[1].length; });
    return kel.length ? { tgl: '01 sd ' + G.fmtDate(G.addDays(G.blnTambah(m, 1) + '-01', -1)), kel: kel, vendor: k.vendor || '', was: t.was, jab: t.jab, lap: t.lap } : null;
  }

  // ---------- Riwayat dan rekap ----------
  async function view(v) {
    S.bln = S.bln || G.today().slice(0, 7);
    await Promise.all(['babat-lokasi', 'babat-rekap', 'pohon', nama(S.bln)].map(function (n) { return DB.get(n); }).concat([G.mod.kontrak.muat(), R.muat(S.bln), R.muat(G.blnTambah(S.bln, -11))]));
    var ed = G.canEdit(), ada = !!rb(S.bln), s = simpanan(S.bln) || {};
    v.innerHTML = '<div class="toolbar filt">' + G.chips([['rsv', 'Reservasi'], ['rekap', 'Rekap bulanan'], ['lokasi', 'Lokasi per minggu'], ['pohon', 'Penebangan pohon']], S.tab, 'babat.tab') + '<span class="spacer"></span>' + (S.tab === 'rsv' ? R.tombol(S.bln) : S.tab === 'pohon' ? (ed ? G.btn('Catat penebangan', 'babat.phnForm') : '') : G.btn('PDF laporan', 'babat.pdf', { dis: !ada }) + G.btn('Export Excel', 'babat.excel', { dis: !ada }) + (ed ? unggah() : '')) + '</div>' +
      G.navBln(S.bln, 'babat.bln', S.tab === 'rsv' ? '' : s.lv ? 'memakai laporan atau isian per lokasi' : ada ? 'dihitung dari reservasi yang selesai' : 'belum ada pekerjaan yang selesai') + (S.tab === 'rsv' ? R.riwayat(S.bln) : ({ rekap: hRekap, lokasi: hLokasi, pohon: hPohon })[S.tab]()) + D.html();
  }
  function unggah(c) { return '<label class="btn ' + (c || '') + '" tabindex="0">Upload Excel bulanan<input type="file" data-chg="babat.impor" accept=".xlsx" hidden></label>'; }

  function hRekap() {
    var s = simpanan(S.bln) || {}, bd = s.lv || s.lp ? dariR(R.selesai(S.bln)) : null, r = rb(S.bln), l = rb(G.blnTambah(S.bln, -1)), n = nilai(r), nl = nilai(l), rencana = PK.reduce(function (s, p) { return s + vk(p[0]) * hg(p[3], r); }, 0), ed = G.canEdit(), vr = jml(RUMPUT.map(vk));
    var gr = G.blnDaftar(G.blnTambah(S.bln, -11), S.bln), ada = gr.some(function (m) { return rb(m); });
    return (r ? '<div class="kpis">' + G.kpi('Tagihan ' + G.monthName(S.bln), G.jt(bulat(n)), G.rp(bulat(n))) + G.kpi('Rumput dibabat', G.nf(Math.round(luas(r))) + ' m²', vr ? G.pct(luas(r) / vr, 0) + ' dari volume kontrak' : '') + G.kpi('Sampah diangkut', G.nf(r.smp) + ' m³', vk('smp') ? 'volume kontrak ' + G.nf(vk('smp')) + ' m³' : '') + G.kpi('Pohon ditebang', G.nf(btg(r)) + ' batang', vk('p1') ? 'volume kontrak ' + G.nf(vk('p1') + vk('p2') + vk('p3')) + ' batang' : '') + G.kpi('Dibanding bulan lalu', nl ? (n >= nl ? '+' : '-') + G.pct(Math.abs(n - nl) / nl) : '-', nl ? 'bulan lalu ' + G.jt(nl) : '') + '</div>' +
      G.mod.kontrak.tautan(atur().k, S.bln, bulat(n)) +
      (bd ? '<p class="ket">Volume bulan ini memakai laporan atau isian per lokasi. Kolom <b>Menurut reservasi</b> dipakai untuk mencocokkannya.</p>' : '') +
      G.table(['Pekerjaan', '#Volume kontrak', '#Volume dikerjakan'].concat(bd ? ['#Menurut reservasi'] : [], ['Capaian', '#Harga satuan', '#Tagihan']), PK.map(function (p) {
        var a = r[p[0]] || 0, k = vk(p[0]), x = k ? a / k : NaN;
        return { c: ['<b>' + esc(p[1]) + '</b>', k ? G.nf(k) + ' ' + p[2] : '-', '<span><b>' + G.nf(a) + '</b> ' + p[2] + '</span>'].concat(bd ? ['<span' + (Math.abs(bd[p[0]] - a) > .5 ? ' class="kurang"' : '') + '>' + G.nf(bd[p[0]]) + '</span>'] : [], [k ? '<div>' + G.meter(x, x > 1.0001 ? 'warn' : '') + '<div class="small' + (x > 1.0001 ? ' kurang' : ' muted') + '">' + G.pct(x, 0) + (x > 1.0001 ? ', di atas volume kontrak' : '') + '</div></div>' : '<span class="muted">-</span>', 'Rp' + G.nf(hg(p[3], r)), G.rp(a * hg(p[3], r))]) };
      }), '', [['<b>Jumlah</b>', '', ''].concat(bd ? [''] : [], ['', '', '<b>' + G.rp(n) + '</b>']), ['Dibulatkan', '', ''].concat(bd ? [''] : [], ['', '', '<b>' + G.rp(bulat(n)) + '</b>'])]) +
      (rencana ? '<p class="small muted ket2">Bila dikerjakan tepat sesuai volume kontrak, tagihannya ' + G.rp(rencana) + ' per bulan.</p>' : '') : '<div class="card card-pad">' + G.empty('Belum ada pekerjaan yang selesai di ' + G.monthName(S.bln), 'Rekap terisi sendiri saat reservasi ditandai selesai.' + (ed ? ' Laporan bulanan dari vendor bisa diupload untuk mencocokkan volumenya.' : '')) + '</div>') +
      (ed ? '<div class="toolbar formfoot">' + G.btn('Isi volume tanpa rincian', 'babat.volForm') + G.btn('Harga, volume kontrak, dan penanda tangan', 'babat.aturForm') + '</div>' : '') +
      (ada ? '<div class="card card-pad"><h4 class="section-title">Tagihan 12 bulan terakhir</h4>' + G.kolom(gr.map(function (m) { var x = rb(m), z = bulat(nilai(x)); return { l: G.blnS(m), th: m.slice(5) === '01' ? m.slice(0, 4) : '', v: z, on: m === S.bln, t: G.monthName(m) + '|' + (x ? G.rp(z) + '|' + G.nf(Math.round(luas(x))) + ' m² rumput|' + G.nf(x.smp) + ' m³ sampah|' + G.nf(btg(x)) + ' pohon' : 'Belum ada data') }; }), 'Tagihan pembabatan 12 bulan terakhir') + '</div>' +
      '<div class="card card-pad"><h4 class="section-title">Volume per bulan</h4><div class="table-wrap polos"><table class="grid peta angka"><thead><tr><th>Pekerjaan</th>' + gr.map(function (m) { return '<th class="num">' + G.blnS(m) + '</th>'; }).join('') + '</tr></thead><tbody>' + PK.map(function (p) { return '<tr><th scope="row">' + esc(pendek(p)) + ' <span class="muted">(' + p[2] + ')</span></th>' + gr.map(function (m) { var x = rb(m); return '<td class="num' + (m === S.bln ? ' kini' : '') + '">' + (x && x[p[0]] ? G.nf(Math.round(x[p[0]])) : '<span class="muted">-</span>') + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div></div>' : '');
  }

  // ---------- Lokasi per minggu ----------
  function volL(id) { var x = rinc().filter(function (r) { return r.l === id; })[0], v = x ? x.v.slice() : [0, 0, 0, 0]; for (var i = 0; i < 4; i++) if (D.o[id + '|' + i] != null) v[i] = D.o[id + '|' + i]; return v; }
  function saring() {
    return lok().filter(function (l) { return l.aktif !== false && l.a === S.a && (!S.g || (l.s || l.g) === S.g) && (!S.q || G.match(S.q, [l.n, l.s, l.g])) && (!S.nol || !jml(volL(l.id))); });
  }
  function totA(a) { return jml(lok().filter(function (l) { return l.a === a; }).map(function (l) { return jml(volL(l.id)); })); }
  function ketA() { var u = S.a === 'S' ? 'm³' : 'm²', k = vk(S.a === 'S' ? 'smp' : S.a), t = totA(S.a); return '<b>' + G.nf(t) + ' ' + u + '</b>' + (k ? ' dari volume kontrak ' + G.nf(k) + ' ' + u + ' (' + G.pct(t / k, 0) + ')' : ''); }
  function hLokasi() {
    var ed = G.canEdit(), ak = lok().filter(function (l) { return l.aktif !== false; }), l = saring(), gr = G.uniq(ak.filter(function (x) { return x.a === S.a; }).map(function (x) { return x.s || x.g; })), r = rb(S.bln), t = r && r.t;
    return '<div class="toolbar filt">' + G.chips(AR.map(function (a) { return [a[0], a[1], ak.filter(function (x) { return x.a === a[0]; }).length]; }), S.a, 'babat.area') + '</div><div class="toolbar filt"><input class="input grow" type="search" id="bb_q" value="' + esc(S.q) + '" placeholder="Cari lokasi…" data-inp="babat.cari" aria-label="Cari lokasi">' + (gr.length > 1 ? G.filt('bb_g', 'Semua kelompok', gr, S.g, 'babat.grup') : '') + G.chips([['1', 'Belum dikerjakan']], S.nol ? '1' : '', 'babat.nol') + (ed ? G.btn('Tambah lokasi', 'babat.lokasi') : '') + '</div>' +
      (t && !rinc().length ? '<div class="note">Bulan ini baru berisi volume total. Isi per lokasi bila rinciannya diperlukan.</div>' : !pakaiLv() && rinc().length ? '<div class="note">Volume di bawah berasal dari reservasi yang selesai.' + (ed ? ' Bila diubah di sini, bulan ini memakai angka di halaman ini dan reservasi menjadi pembanding.' : '') + '</div>' : '') + (ed && !rinc().length && lok().length ? '<div class="toolbar filt">' + G.btn('Salin dari ' + G.monthName(G.blnTambah(S.bln, -1)), 'babat.salin') + '</div>' : '') +
      '<p class="ket" id="bb_tot">' + ketA() + '</p>' +
      G.table(['Lokasi', '#Luas', 'Volume minggu I, II, III, IV', '#Jumlah'], l.slice(0, S.n).map(function (x) {
        var v = volL(x.id);
        return { c: ['<div>' + (ed ? '<button type="button" class="linkbtn" data-act="babat.lokasi" data-id="' + esc(x.id) + '">' + esc(x.n) + '</button>' : '<b>' + esc(x.n) + '</b>') + '<div class="small muted">' + esc(x.s || x.g) + '</div></div>', G.nf(x.l), '<div class="mg4">' + v.map(function (n, i) {
          var ub = D.o[x.id + '|' + i] != null;
          return ed ? '<input class="input sm num' + (ub ? ' ubah' : '') + '" inputmode="decimal" list="bb_isi" value="' + (n ? G.nf(n) : '') + '" placeholder="' + ['I', 'II', 'III', 'IV'][i] + '" data-chg="babat.isi" data-id="' + esc(x.id) + '" data-m="' + i + '" aria-label="' + esc(x.n) + ', minggu ' + (i + 1) + '">' : '<span class="num">' + (n ? G.nf(n) : '-') + '</span>';
        }).join('') + '</div>', '<b data-jml="' + esc(x.id) + '">' + G.nf(jml(v)) + '</b>'] };
      }), 'Tidak ada lokasi yang cocok') + (l.length > S.n ? '<div class="toolbar formfoot" style="justify-content:center">' + G.btn('Tampilkan lebih banyak (' + (l.length - S.n) + ' lagi)', 'babat.lagi') + '</div>' : '') + '<datalist id="bb_isi"></datalist>';
  }
  function formL(l) {
    var b = !l; l = l || { a: S.a, g: '', s: '', n: '', l: 0 };
    G.drawer(b ? 'Tambah lokasi' : l.n, b ? 'Lokasi babat atau sampah' : esc(l.s || l.g), '<form data-sub="babat.lokSimpan" data-id="' + esc(l.id || '') + '"><div class="fleet-form">' + G.fld('Nama lokasi', G.inp('l_n', l.n, { attr: 'required' }), 'wide') + G.fld('Area', G.sel('l_a', AR, l.a)) + G.fld('Luas (m² atau m³)', G.inp('l_l', l.l ? G.nf(l.l) : '', { mode: 'decimal' })) + G.fld('Kelompok pekerjaan', G.inp('l_g', l.g, { list: 'l_dg' })) + G.fld('Sub kelompok', G.inp('l_s', l.s, { list: 'l_ds' })) +
      '<datalist id="l_dg">' + G.uniq(lok().map(function (x) { return x.g; })).map(function (x) { return '<option value="' + esc(x) + '">'; }).join('') + '</datalist><datalist id="l_ds">' + G.uniq(lok().map(function (x) { return x.s; })).map(function (x) { return '<option value="' + esc(x) + '">'; }).join('') + '</datalist>' +
      '<div class="fleet-actions"><button class="btn primary" type="submit">Simpan</button>' + (b ? '' : G.btn('Nonaktifkan', 'babat.lokNon', { id: l.id })) + '</div></div></form>');
  }

  // ---------- Penebangan pohon ----------
  function hPohon() {
    var r = rb(S.bln), l = pohonB(S.bln).sort(function (a, b) { return a.tgl.localeCompare(b.tgl); }), bt = phn().filter(function (p) { return p.batal && p.tgl.slice(0, 7) === S.bln; }), ed = G.canEdit(), tl = UK.map(function (u) { return jml(l.filter(function (p) { return p.uk === u[0]; }).map(function (p) { return p.n; })); }), beda = r && btg(r) > jml(tl);
    return '<div class="kpis">' + UK.map(function (u) { var n = r ? r[u[0]] || 0 : 0; return G.kpi('Diameter ' + u[1], G.nf(n) + ' batang', G.rp(n * hg(u[0], r)) + (vk(u[0]) ? ', volume kontrak ' + G.nf(vk(u[0])) : '')); }).join('') + G.kpi('Biaya penebangan', G.jt(r ? UK.reduce(function (s, u) { return s + (r[u[0]] || 0) * hg(u[0], r); }, 0) : 0), G.nf(btg(r)) + ' batang') + '</div>' +
      (beda ? '<div class="note">Rekap bulan ini ' + G.nf(btg(r)) + ' batang, yang sudah ada rinciannya ' + G.nf(jml(tl)) + ' batang.</div>' : '') +
      G.table(['Tanggal', 'Lokasi', 'Pohon', 'Ukuran', '#Jumlah', '#Biaya', ''], l.map(function (p) { return { c: [G.fmtShort(p.tgl), '<b>' + esc(p.lok) + '</b>', '<div>' + esc(p.phn) + '<div class="small muted">' + esc(p.ker || '') + '</div></div>', UK.filter(function (u) { return u[0] === p.uk; })[0][1], G.nf(p.n), G.rp(p.n * hg(p.uk, r)), ed ? '<div class="fleet-acts">' + (p.rsv ? G.btn('Ubah hasil', 'rsv.hasil', { cls: 'sm', id: p.rsv }) : G.btn('Ubah', 'babat.phnForm', { cls: 'sm', id: p.id })) + '</div>' : ''] }; }), 'Belum ada pohon yang ditebang bulan ini') +
      (bt.length ? '<details class="card set-sec"><summary><span class="set-t">Dibatalkan (' + bt.length + ')</span><span class="set-chev" aria-hidden="true"></span></summary><div class="set-body"><ul class="lst">' + bt.map(function (p) { return '<li><span>' + esc(G.fmtShort(p.tgl) + ', ' + p.lok + ', ' + p.phn + ', ' + p.n + ' batang') + '</span>' + (ed ? G.btn('Pulihkan', 'babat.phnBatal', { cls: 'sm', id: p.id }) : '') + '</li>'; }).join('') + '</ul></div></details>' : '');
  }

  // ---------- Upload laporan bulanan ----------
  function rapi(s) { return /[a-z]/.test(s) ? s : s.toLowerCase().replace(/[a-z]+/g, function (w, i, all) { return /^(sp|rdp|fm|hsse|scm|pe|gs|ict|hr|pwp|tk|sd|po|ram|sma|smp)$/.test(w) ? w.toUpperCase() : w === 'tj' || w === 'jl' || w === 'jln' || w.length > 2 || /[aiueo]/.test(w) || all.charAt(i + w.length) === '.' ? w.charAt(0).toUpperCase() + w.slice(1) : w.toUpperCase(); }); }
  function jenis(uraian, u) { u = String(u).toUpperCase(); return u === 'M3' ? 'smp' : u === 'M2' ? (/serang/i.test(uraian) ? 'B' : /seum/i.test(uraian) ? 'C' : /rantau/i.test(uraian) ? 'A' : '') : /15\D+30/.test(uraian) ? 'p1' : /30\D+50/.test(uraian) ? 'p2' : /50\D+75/.test(uraian) ? 'p3' : ''; }
  // Susunan sheet AREA: B bagian, C kelompok, D sub kelompok, E/F jalan atau lokasi, G rumah, H luas, I satuan, J-M minggu I-IV
  function bacaArea(o) {
    var out = [], a = '', g = '', s = '', j = '', ada = {};
    G.xlsx.baris(o, function (r, x) {
      var b = String(x('B')), m = b.match(/^([A-E])[.\s]/), u = String(x('I')).toUpperCase(), n = '';
      if (/^total/i.test(b)) return true;
      if (m) { a = m[1]; g = s = j = ''; return true; }
      if (!a) return true;
      if (b || a === 'E') return a !== 'E' && !/^pt\b/i.test(b);
      if (x('C') !== '') { g = String(x('D')); s = j = ''; return true; }
      if (x('G') !== '') n = String(x('G')); else if (x('F') !== '' && x('F') !== '-') { if (u) n = String(x('F')); else j = String(x('F')); } else if (x('E') !== '' && isNaN(+x('E'))) { s = String(x('E')); j = ''; if (u) n = s; }
      if (!n || !/^M[23]$/.test(u)) return true;
      var k = [a, g, s, j, n].join('|'); ada[k] = (ada[k] || 0) + 1;
      out.push({ id: G.xlsx.id('L', k + (ada[k] > 1 ? '|' + ada[k] : '')), a: a === 'D' ? 'S' : a, g: g, s: s === n ? '' : s, n: n, l: b4(+x('H') || 0), u: u, v: ['J', 'K', 'L', 'M'].map(function (c) { return b4(+x(c) || 0); }) });
      return true;
    });
    return out;
  }
  function bacaTebang(o) {
    var out = [], tgl = '', ada = {};
    G.xlsx.baris(o, function (r, x) {
      if (/^jumlah/i.test(String(x('A')))) return false;
      if (typeof x('B') === 'number' && x('B') > 40000) tgl = G.xlsx.tgl(x('B'));
      var n = +x('L') || 0, uk = x('F') !== '' ? 'p1' : x('H') !== '' ? 'p2' : x('J') !== '' ? 'p3' : ''; if (!tgl || !n || !uk || x('C') === '') return true;
      var p = { tgl: tgl, lok: rapi(String(x('C'))), phn: rapi(String(x('D'))).replace(/^Pohon /, ''), ker: 'Tebang, cincang, kebersihan', uk: uk, n: n }, kr = rapi(String(x('E'))); if (kr && G.norm(kr) !== G.norm(p.ker)) p.ker = kr;
      var k = [p.tgl, p.lok, p.phn, uk, n].join('|'); ada[k] = (ada[k] || 0) + 1; p.id = G.xlsx.id('T', k + (ada[k] > 1 ? '|' + ada[k] : '')); out.push(p); return true;
    });
    return out;
  }
  async function baca(f) {
    var bk = await G.xlsx(f), out = { harga: {}, vol: {}, phn: [] }, i;
    // Sheet tersembunyi biasanya draf lama, jadi hanya sheet yang terlihat yang dibaca
    function cari(re) { return bk.filter(function (s) { return !s.sembunyi && re.test(s.nama); }); }
    var R = cari(/^realisasi$/i)[0], ar = cari(/^area/i); if (!R || !ar.length) throw new Error('Sheet REALISASI dan AREA tidak ada di file ini. Pakai laporan bulanan pembabatan dari vendor.');
    G.xlsx.baris(await R.sel(), function (r, x) {
      if (/^periode/i.test(String(x('B')))) out.bln = G.xlsx.bln(x('G')); if (/^pembulatan/i.test(String(x('B')))) out.nilai = +x('M') || 0;
      var k = typeof x('L') === 'number' && jenis(String(x('D')), x('J')); if (k) { out.vol[k] = +x('K') || 0; out.harga[RUMPUT.indexOf(k) >= 0 ? 'rumput' : k] = x('L'); }
    });
    if (!out.bln) throw new Error('Periode laporan tidak terbaca di sheet REALISASI.');
    // Kadang ada dua sheet AREA. Yang dipakai adalah yang jumlahnya sama dengan sheet REALISASI
    for (i = 0; i < ar.length; i++) { var l = bacaArea(await ar[i].sel()), sel = 0; ['A', 'B', 'C', 'S'].forEach(function (a) { sel += Math.abs(jml(l.filter(function (z) { return z.a === a; }).map(function (z) { return jml(z.v); })) - (out.vol[a === 'S' ? 'smp' : a] || 0)); }); if (l.length && (!out.lok || sel <= out.beda)) { out.lok = l; out.beda = sel; } }
    if (!out.lok) throw new Error('Daftar lokasi di sheet AREA tidak terbaca.');
    var tb = cari(/penebangan/i); for (i = 0; i < tb.length; i++) out.phn = out.phn.concat(bacaTebang(await tb[i].sel()));
    return out;
  }

  function kolomL() { return [['Area', 20], ['Kelompok', 34], ['Sub kelompok', 40], ['Lokasi', 40], ['Luas', 12, '#,##0.00'], ['Satuan', 9], ['Minggu I', 13, '#,##0.00'], ['Minggu II', 13, '#,##0.00'], ['Minggu III', 13, '#,##0.00'], ['Minggu IV', 13, '#,##0.00'], ['Jumlah', 14, '#,##0.00']]; }
  function info() { var k = G.mod.kontrak.satu(atur().k) || {}; return [['Pekerjaan', k.judul || 'Pembabatan rumput dan pengangkutan sampah'], ['Lokasi', 'Rantau Field'], ['Perusahaan', k.vendor || '-'], ['Nomor kontrak', k.no || '-'], ['Periode', G.monthName(S.bln)]]; }

  G.routes['babat-riwayat'] = { t: 'Riwayat Babat', s: 'Riwayat reservasi, volume per lokasi, dan rekap bulanan', need: ['master'], view: view };
  G.mod.babat = {
    tab: function (el) { if (D.tahan()) return; S.tab = el.getAttribute('data-v'); G.render(); }, bln: function (el) { if (D.tahan()) return; S.bln = el.getAttribute('data-v'); G.render(); },
    area: function (el) { S.a = el.getAttribute('data-v'); S.g = ''; S.n = 60; G.render(); }, grup: function (el) { S.g = el.value; S.n = 60; G.render(); }, cari: function (el) { S.q = el.value; S.n = 60; G.renderKeep(el); }, nol: function () { S.nol = !S.nol; S.n = 60; G.render(); }, lagi: function () { S.n += 120; G.renderKeep(); },
    isi: function (el) {
      var id = el.getAttribute('data-id'), i = +el.getAttribute('data-m'), n = G.angka(el.value), k = id + '|' + i, a = rinc().filter(function (r) { return r.l === id; })[0], lama = a ? a.v[i] || 0 : 0;
      el.classList.toggle('salah', isNaN(n) || n < 0); if (isNaN(n) || n < 0) return G.toast('Angka tidak terbaca. Contoh: 1.250,5', true);
      if (G.nf(n) === G.nf(lama)) D.lepas(k); else D.isi(k, n);
      el.value = n ? G.nf(n) : ''; el.classList.toggle('ubah', D.o[k] != null); $('[data-jml="' + id + '"]').textContent = G.nf(jml(volL(id))); $('#bb_tot').innerHTML = ketA();
    },
    batalDraf: function () { D.kosong(); G.renderKeep(); },
    simpanDraf: async function () {
      var o = Object.assign({}, D.o), ch = {}, V;
      ch[nama(S.bln)] = function (l) { var by = {}; if (!pakaiLv()) l = turun(S.bln).v; l.forEach(function (x) { by[x.l] = x; }); Object.keys(o).forEach(function (k) { var p = k.split('|'); if (!by[p[0]]) l.push(by[p[0]] = { l: p[0], v: [0, 0, 0, 0] }); by[p[0]].v[+p[1]] = o[k]; }); return (V = l); };
      ch['babat-rekap'] = function (l) { return rekapBaru(S.bln, V, null, null, { lv: 1 })(l); };
      if (await tulis(ch, 'Volume ' + G.monthName(S.bln) + ' tersimpan', true)) { D.kosong(); G.renderKeep(); }
    },
    salin: async function () {
      var m = G.blnTambah(S.bln, -1), a = await DB.get(nama(m)), ch = {}, V; if (!(simpanan(m) || {}).lv) a = turun(m).v; if (!a.length) return G.toast('Rincian ' + G.monthName(m) + ' belum ada', true);
      if (!(await G.ask('Salin volume dari ' + G.monthName(m) + '?', 'Volume tiap lokasi dipakai sebagai isian awal ' + G.monthName(S.bln) + ', lalu bisa diubah.', 'Salin'))) return;
      ch[nama(S.bln)] = function () { return (V = JSON.parse(JSON.stringify(a))); }; ch['babat-rekap'] = function (l) { return rekapBaru(S.bln, V, null, null, { lv: 1 })(l); }; return tulis(ch, 'Volume disalin');
    },
    lokasi: function (el) { formL(lb(el.getAttribute('data-id'))); },
    lokSimpan: async function (el) {
      var id = el.getAttribute('data-id'), baruId = G.uid('L'), n = { n: G.val('l_n'), a: G.val('l_a'), g: G.val('l_g'), s: G.val('l_s'), l: G.angka(G.val('l_l')) }; if (isNaN(n.l)) return G.toast('Luas tidak terbaca. Contoh: 1.250,5', true); n.u = n.a === 'S' ? 'M3' : 'M2';
      if (!(await tulis({ 'babat-lokasi': function (l) { return id ? l.map(function (x) { return x.id === id ? Object.assign({}, x, n) : x; }) : l.concat([Object.assign({ id: baruId }, n)]); } }, 'Lokasi tersimpan')) || id || G.route() !== 'babat') return;
      // Ditambah dari form reservasi: langsung terpilih
      R.pilih(baruId);
    },
    lokNon: async function (el) { var id = el.getAttribute('data-id'); if (await G.ask('Nonaktifkan lokasi ini?', 'Lokasi tidak muncul lagi di daftar isian. Volume yang sudah tercatat tetap dihitung.', 'Nonaktifkan')) return tulis({ 'babat-lokasi': function (l) { return l.map(function (x) { return x.id === id ? Object.assign({}, x, { aktif: false }) : x; }); } }, 'Lokasi dinonaktifkan'); },
    volForm: function () {
      var r = rb(S.bln), t = (r && r.t) || {};
      G.drawer('Volume ' + G.monthName(S.bln), 'Dipakai bila rincian per lokasi belum ada', '<form data-sub="babat.volSimpan"><div class="fleet-form">' + PK.map(function (p) { return G.fld(p[1] + ' (' + p[2] + ')', G.inp('v_' + p[0], t[p[0]] ? G.nf(t[p[0]]) : '', { mode: 'decimal' }), 'wide', r && r[p[0]] ? 'Terhitung sekarang ' + G.nf(r[p[0]]) : ''); }).join('') + '<div class="fleet-actions"><button class="btn primary" type="submit">Simpan</button></div></div></form>');
    },
    volSimpan: function () { var t = {}, salah; PK.forEach(function (p) { var n = G.angka(G.val('v_' + p[0])); if (isNaN(n)) salah = 1; else if (n) t[p[0]] = n; }); if (salah) return G.toast('Angka tidak terbaca. Contoh: 500.000,5', true); return tulis({ 'babat-rekap': rekapBaru(S.bln, null, null, null, { t: t }) }, 'Volume tersimpan'); },
    aturForm: function () {
      var a = atur(), h = a.harga || {}, t = a.ttd || {};
      G.drawer('Pengaturan Babat', 'Mengikuti kontrak yang berlaku', '<form data-sub="babat.aturSimpan"><div class="fleet-form">' + G.fld('Kontrak', G.sel('a_k', [['', 'Pilih kontrak…']].concat((DB.peek('kontrak') || []).map(function (k) { return [k.id, k.nama]; })), a.k), 'wide') +
        '<h4 class="section-title wide" style="margin:6px 0 0">Harga satuan</h4>' + [['rumput', 'Rumput per m²'], ['smp', 'Sampah per m³'], ['p1', 'Pohon 15-30 cm'], ['p2', 'Pohon 30-50 cm'], ['p3', 'Pohon 50-75 cm']].map(function (p) { return G.fld(p[1], G.inp('a_h_' + p[0], h[p[0]] ? String(h[p[0]]).replace('.', ',') : '', { mode: 'decimal' })); }).join('') + '<p class="small muted wide" style="margin:0">Harga baru berlaku mulai ' + G.monthName(G.today().slice(0, 7)) + '. Bulan sebelumnya tetap memakai harga lama.</p>' +
        '<h4 class="section-title wide" style="margin:6px 0 0">Volume kontrak per bulan</h4>' + PK.map(function (p) { return G.fld(p[1], G.inp('a_v_' + p[0], vk(p[0]) ? G.nf(vk(p[0])) : '', { mode: 'decimal' })); }).join('') +
        '<h4 class="section-title wide" style="margin:6px 0 0">Penanda tangan laporan</h4>' + G.fld('Petugas lapangan', G.inp('a_lap', t.lap)) + G.fld('Pengawas langsung', G.inp('a_was', t.was)) + G.fld('Jabatan pengawas', G.inp('a_jab', t.jab)) + '<div class="fleet-actions"><button class="btn primary" type="submit">Simpan</button></div></div></form>');
    },
    aturSimpan: function () {
      var h = {}, vv = {}, salah; ['rumput', 'smp', 'p1', 'p2', 'p3'].forEach(function (k) { h[k] = G.angka(G.val('a_h_' + k)); if (isNaN(h[k])) salah = 1; }); PK.forEach(function (p) { vv[p[0]] = G.angka(G.val('a_v_' + p[0])); if (isNaN(vv[p[0]])) salah = 1; });
      if (salah) return G.toast('Angka tidak terbaca. Contoh: 500 atau 1.250,5', true); var o = { k: G.val('a_k'), harga: h, vol: vv, ttd: { lap: G.val('a_lap'), was: G.val('a_was'), jab: G.val('a_jab') } };
      var lama = atur().harga, kini = G.today().slice(0, 7), dulu = lama && JSON.stringify(lama) !== JSON.stringify(h) ? rek().filter(function (r) { return r.bln < kini && !(simpanan(r.bln) || {}).h; }).map(function (r) { return r.bln; }) : [], ch = { master: function (m) { m.babat = Object.assign({}, m.babat, o); return m; } };
      if (dulu.length) ch['babat-rekap'] = function (l) { dulu.forEach(function (m) { var a = l.filter(function (x) { return x.bln === m; })[0]; l = gantiRek(l, Object.assign({}, a, { bln: m, h: lama })); }); return l; };
      return tulis(ch, 'Pengaturan Babat tersimpan');
    },
    phnForm: function (el) {
      var p = phn().filter(function (x) { return x.id === el.getAttribute('data-id'); })[0], b = !p, u = phn(); p = p || { tgl: S.bln === G.today().slice(0, 7) ? G.today() : S.bln + '-01', lok: '', phn: '', ker: 'Tebang, cincang, kebersihan', uk: 'p1', n: 1 };
      function dl(id, k) { return '<datalist id="' + id + '">' + G.uniq(u.map(function (x) { return x[k]; })).sort().map(function (x) { return '<option value="' + esc(x) + '">'; }).join('') + '</datalist>'; }
      G.drawer(b ? 'Catat penebangan' : p.phn, b ? 'Penebangan pohon' : esc(p.lok), '<form data-sub="babat.phnSimpan" data-id="' + esc(p.id || '') + '"><div class="fleet-form">' + G.fld('Tanggal', G.inp('t_tgl', p.tgl, { type: 'date', attr: 'required' })) + G.fld('Jumlah batang', G.inp('t_n', p.n, { type: 'number', attr: 'min="1" required' })) + G.fld('Lokasi', G.inp('t_lok', p.lok, { list: 't_dl', attr: 'required' }), 'wide') + G.fld('Jenis pohon', G.inp('t_phn', p.phn, { list: 't_dp', attr: 'required' })) + G.fld('Diameter', G.sel('t_uk', UK, p.uk)) + G.fld('Pekerjaan', G.inp('t_ker', p.ker), 'wide') + dl('t_dl', 'lok') + dl('t_dp', 'phn') +
        '<div class="fleet-actions"><button class="btn primary" type="submit">Simpan</button>' + (b ? '' : G.btn('Batalkan catatan ini', 'babat.phnBatal', { cls: 'danger', id: p.id })) + '</div></div></form>');
    },
    phnSimpan: function (el) {
      var id = el.getAttribute('data-id'), n = { tgl: G.val('t_tgl'), n: +G.val('t_n'), lok: G.val('t_lok'), phn: G.val('t_phn'), uk: G.val('t_uk'), ker: G.val('t_ker') }, a = phn().filter(function (x) { return x.id === id; })[0], ms = G.uniq([n.tgl.slice(0, 7), a && a.tgl.slice(0, 7)]), P;
      S.bln = n.tgl.slice(0, 7); return tulisP(function (l) { return (P = id ? l.map(function (x) { return x.id === id ? G.cap(Object.assign({}, x, n)) : x; }) : l.concat([G.cap(Object.assign({ id: G.uid('T') }, n))])); }, ms, function () { return P; }, 'Penebangan tersimpan');
    },
    phnBatal: async function (el) {
      var id = el.getAttribute('data-id'), a = phn().filter(function (x) { return x.id === id; })[0], P; if (!a.batal && !(await G.ask('Batalkan catatan ini?', esc(a.phn + ' di ' + a.lok) + ', ' + a.n + ' batang, tidak dihitung lagi. Bisa dipulihkan dari halaman ini.', 'Batalkan catatan', true))) return;
      return tulisP(function (l) { return (P = l.map(function (x) { return x.id === id ? G.cap(Object.assign({}, x, { batal: !a.batal })) : x; })); }, [a.tgl.slice(0, 7)], function () { return P; }, a.batal ? 'Catatan dipulihkan' : 'Catatan dibatalkan');
    },
    impor: async function (el) {
      var f = el.files[0], d; el.value = ''; if (!f || D.tahan()) return; G.loading('Membaca ' + f.name + '…');
      try { d = await baca(f); } catch (e) { return G.toast(e.message, true); } finally { G.loading(false); }
      await R.muat(d.bln); var m = d.bln, baru = d.lok.filter(function (l) { return !lb(l.id); }).length, sm = (await DB.get(nama(m))).length, V = d.lok.filter(function (l) { return jml(l.v); }).map(function (l) { return { l: l.id, v: l.v }; }), pm = d.phn.filter(function (p) { return p.tgl.slice(0, 7) === m; });
      var hrg = atur().harga || {}, dasar = { h: d.harga, lv: 1, lp: 1, t: pm.length ? {} : { p1: d.vol.p1, p2: d.vol.p2, p3: d.vol.p3 } }, r = ringkas(m, V, d.lok, pm, dasar), n = bulat(nilai(r)), res = R.selesai(m).length, hb = Object.keys(d.harga).filter(function (k) { return hrg[k] && Math.abs(hrg[k] - d.harga[k]) > 0.005; });
      if (!(await G.ask('Laporan ' + G.monthName(m), '<ul class="lst"><li><span>Lokasi</span><b>' + d.lok.length + (baru && lok().length ? ' (' + baru + ' baru)' : '') + '</b></li><li><span>Rumput</span><b>' + G.nf(luas(r)) + ' m²</b></li><li><span>Sampah</span><b>' + G.nf(r.smp) + ' m³</b></li><li><span>Pohon</span><b>' + btg(r) + ' batang</b></li><li><span>Tagihan</span><b>' + G.rp(n) + '</b></li></ul>' +
        (d.nilai && Math.abs(d.nilai - n) > 1 ? '<div class="note warn">Di file tertulis ' + G.rp(d.nilai) + '. Cek lagi volume di sheet AREA dan REALISASI.</div>' : '') + (hb.length ? '<div class="note warn">Harga satuan di file berbeda dari Pengaturan Babat. Bulan ini memakai harga di file.</div>' : '') + (sm ? '<div class="note warn">Rincian ' + G.monthName(m) + ' yang ada sekarang akan diganti.</div>' : '') + (res ? '<div class="note">Rekap ' + G.monthName(m) + ' akan memakai laporan ini. ' + res + ' reservasi yang selesai tetap tersimpan dan menjadi pembanding.</div>' : ''), 'Simpan'))) return;
      var L, P, ch = {};
      ch['babat-lokasi'] = function (l) { var by = {}; l.forEach(function (x) { by[x.id] = x; }); d.lok.forEach(function (x) { if (by[x.id]) { by[x.id].l = x.l; by[x.id].aktif = true; } else l.push({ id: x.id, a: x.a, g: x.g, s: x.s, n: x.n, l: x.l, u: x.u }); }); return (L = l); };
      ch[nama(m)] = function () { return V; };
      // Catatan pohon bulan ini diganti isi file, yang lama ditandai batal
      ch.pohon = function (l) { var by = {}; pm.forEach(function (p) { by[p.id] = p; }); return (P = l.map(function (x) { if (by[x.id]) { var z = Object.assign({}, x, { batal: false }); delete by[x.id]; return z; } return pm.length && x.tgl.slice(0, 7) === m && !x.batal ? Object.assign({}, x, { batal: true }) : x; }).concat(pm.filter(function (p) { return by[p.id]; }).map(G.cap))); };
      ch['babat-rekap'] = function (l) { return gantiRek(l, ringkas(m, V, L, P, dasar)); };
      if (!atur().harga) ch.master = function (x) { x.babat = Object.assign({ harga: d.harga }, x.babat); return x; };
      S.bln = m; S.tab = 'rekap'; return tulis(ch, 'Laporan ' + G.monthName(m) + ' tersimpan');
    },
    pdf: function () {
      var r = rb(S.bln), n = nilai(r), a = atur(), k = G.mod.kontrak.satu(a.k) || {}, t = a.ttd || {}; function kel(j, ks, h) { return [[j]].concat(PK.filter(function (p) { return ks.indexOf(p[0]) >= 0; }).map(function (p, i) { return [i + 1, p[1], p[2], vk(p[0]) ? G.nf(vk(p[0])) : '-', G.nf(r[p[0]]), G.nf(hg(p[3], r)), G.nf(Math.round((r[p[0]] || 0) * hg(p[3], r)))]; })); }
      return G.pdfTabel({ file: 'Laporan Babat ' + S.bln, judul: ['REALISASI PEMBABATAN RUMPUT, PENGANGKUTAN SAMPAH, DAN PENEBANGAN POHON'], info: info(), kolom: [['No', 26, 'c'], ['Uraian pekerjaan', 270], ['Satuan', 50, 'c'], ['Volume kontrak per bulan', 90, 'r'], ['Volume dikerjakan', 100, 'r'], ['Harga satuan (Rp)', 100, 'r'], ['Jumlah (Rp)', 120, 'r']], baris: kel('A. Pembabatan rumput dengan mesin', RUMPUT).concat(kel('B. Pembuangan sampah', ['smp']), kel('C. Jasa penebangan pohon', ['p1', 'p2', 'p3'])), total: [['Total biaya per bulan', G.nf(Math.round(n)), 6], ['Pembulatan', G.nf(bulat(n)), 6]],
        ttd: [[k.vendor || 'Pelaksana', '', k.dir, k.dir ? 'Direktur' : ''], ['Petugas Lapangan', '', t.lap, ''], ['Pengawas Langsung', '', t.was, t.jab]] });
    },
    excel: async function () {
      var r = rb(S.bln), V = {}, f = '#,##0.00', n = nilai(r), gr = rek(), ar = {}; rinc().forEach(function (x) { V[x.l] = x.v; }); AR.forEach(function (a) { ar[a[0]] = a[1]; });
      return G.excel('Laporan Babat ' + S.bln, [{ nama: 'Realisasi', judul: 'REALISASI PEMBABATAN, SAMPAH, DAN PENEBANGAN POHON', info: info(), kolom: [['No', 6], ['Uraian pekerjaan', 48], ['Satuan', 10], ['Volume kontrak', 16, f], ['Volume dikerjakan', 18, f], ['Capaian', 10, '0.0%'], ['Harga satuan', 16, f], ['Jumlah', 20, '#,##0']], baris: PK.map(function (p, i) { return [i + 1, p[1], p[2], vk(p[0]) || '', r[p[0]] || 0, vk(p[0]) ? (r[p[0]] || 0) / vk(p[0]) : '', hg(p[3], r), Math.round((r[p[0]] || 0) * hg(p[3], r))]; }), total: ['', 'Total, dibulatkan', '', '', '', '', '', bulat(n)] }]
        .concat(rinc().length ? [{ nama: 'Lokasi per minggu', judul: 'VOLUME PER LOKASI ' + G.monthName(S.bln).toUpperCase(), kolom: kolomL(), baris: lok().filter(function (l) { return l.aktif !== false || V[l.id]; }).map(function (l) { var v = V[l.id] || [0, 0, 0, 0]; return [ar[l.a], l.g, l.s || '', l.n, l.l, sat(l.u)].concat(v, [jml(v)]); }) }] : [],
          [{ nama: 'Penebangan', judul: 'PENEBANGAN POHON ' + G.monthName(S.bln).toUpperCase(), kolom: [['No', 6], ['Tanggal', 13], ['Lokasi', 30], ['Pohon', 26], ['Pekerjaan', 32], ['Diameter', 12], ['Jumlah', 9, '#,##0'], ['Harga satuan', 15, '#,##0'], ['Biaya', 16, '#,##0']], baris: pohonB(S.bln).map(function (p, i) { return [i + 1, G.dmy(p.tgl), p.lok, p.phn, p.ker, UK.filter(function (u) { return u[0] === p.uk; })[0][1], p.n, hg(p.uk, r), Math.round(p.n * hg(p.uk, r))]; }) },
          { nama: 'Per bulan', judul: 'VOLUME DAN NILAI PER BULAN', kolom: [['Bulan', 18]].concat(PK.map(function (p) { return [p[1] + ' (' + p[2] + ')', 20, f]; }), [['Nilai', 18, '#,##0']]), baris: gr.map(function (x) { return [G.monthName(x.bln)].concat(PK.map(function (p) { return x[p[0]] || 0; }), [bulat(nilai(x))]); }) }]));
    }
  };
  async function tulisP(fn, ms, ambil, msg) { await Promise.all(ms.map(function (m) { return DB.get(nama(m)); })); return tulis({ pohon: fn, 'babat-rekap': function (l) { ms.forEach(function (m) { l = rekapBaru(m, null, null, ambil())(l); }); return l; } }, msg); }
  // Pilihan cepat saat mengisi volume: luas penuh lokasi itu
  if (root.document) document.addEventListener('focusin', function (e) { var id = e.target.getAttribute && e.target.getAttribute('list') === 'bb_isi' && e.target.getAttribute('data-id'), l = id && lb(id), dl = $('#bb_isi'); if (l && dl) dl.innerHTML = '<option value="' + G.nf(l.l) + '">Seluruh luas</option>' + (l.l ? '<option value="' + G.nf(l.l / 2) + '">Setengah luas</option>' : ''); });
})(typeof self !== 'undefined' ? self : this);
