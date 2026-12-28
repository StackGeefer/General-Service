/*
 * Cleaning Service: reservasi pekerjaan dan alat, nilai kebersihan tiap area per minggu, dan tagihan bulanan.
 * Alat dan bahan bulanan diambil dari reservasi yang selesai (js/reservasi.js), kecuali laporan vendor bulan itu sudah diupload.
 *  - cs-area    : daftar area, luas (l), luasan yang dikerjakan (m), dan frekuensi per bulan (f)
 *  - cs-YYYY-MM : nilai tiap area per minggu. b = nilai 0-1, f = frekuensi tiap minggu, m = luasan yang dikerjakan bulan itu,
 *                 lap = dari laporan vendor, h = harga satuan di laporan itu
 *  - cs-alat    : alat dan bahan per bulan, dari laporan vendor atau dicatat di luar reservasi
 *  - cs-barang  : daftar harga alat dan bahan
 * Tagihan area = luasan x rata-rata nilai x jumlah frekuensi x harga satuan. Harga ada di master.cs (terenkripsi), per masa berlaku (G.atur).
 */
(function (root) {
  'use strict';
  var G = root.GS, esc = G.esc, $ = G.$, D = G.draf('cs'), S = { tab: 'rsv', bln: '', g: 'A', q: '' };
  var KL = [['A', 'Perkantoran'], ['B', 'Fasilitas umum'], ['C', 'Fasilitas produksi'], ['D', 'Parit, jalan, dan halaman']], MG = ['I', 'II', 'III', 'IV'], FORM = [['plant', 'Plant'], ['mv', 'Movement type'], ['cc', 'Cost centre'], ['gl', 'GL account'], ['wbs', 'WBS element']];

  function atur(m) { return G.atur('cs', m || S.bln); }
  function hg(g) { return (atur().harga || {})[g] || 0; }
  function vk(g) { return (atur().vol || {})[g] || 0; }
  function area() { return DB.peek('cs-area') || []; }
  function ab(id) { return area().filter(function (a) { return a.id === id; })[0]; }
  function lap() { return isiB().some(function (x) { return x.lap; }); }
  function alat() { var l = (DB.peek('cs-alat') || []).filter(function (x) { return !x.batal && x.bln === S.bln; }); return lap() ? l : l.concat(dariR(S.bln)); }
  // Permintaan alat dan bahan yang sudah diterima di bulan m
  function dariR(m) {
    return R.selesai(m).filter(function (r) { return r.jns === 'alat'; }).reduce(function (a, r) { return a.concat(r.b.map(function (x) { return { rsv: r.id, brg: x.i, n: x.n, s: x.s || '', q: R.isi(r, x), h: x.h || 0, ket: 'Reservasi No. ' + r.no }; }).filter(function (x) { return x.q; })); }, []);
  }
  // Jumlah barang di laporan vendor yang tidak sama dengan reservasinya
  function beda() {
    var o = {}; if (!lap()) return []; function z(x) { return o[x.brg] || (o[x.brg] = { n: x.n, s: x.s, l: 0, r: 0 }); } alat().forEach(function (x) { z(x).l += x.q; }); dariR(S.bln).forEach(function (x) { z(x).r += x.q; });
    return Object.keys(o).map(function (k) { return o[k]; }).filter(function (x) { return Math.abs(x.l - x.r) > .001; });
  }
  function brg() { return DB.peek('cs-barang') || []; }
  function nama(m) { return 'cs-' + m; }
  function isiB() { return DB.peek(nama(S.bln)) || []; }
  function jml(a) { return a.reduce(function (s, x) { return s + (+x || 0); }, 0); }
  function bersih(n) { return Math.round(n * 1e10) / 1e10; } // buang sisa pembulatan Excel
  function pc(x) { return x ? G.nf(Math.round(x * 1000) / 10) : ''; }
  // Nilai tiap minggu termasuk isian yang belum disimpan
  function baris(a) { var x = isiB().filter(function (r) { return r.a === a.id; })[0] || { b: [0, 0, 0, 0], f: MG.map(function () { return bersih(a.f / 4); }) }, b = x.b.slice(); for (var i = 0; i < 4; i++) if (D.o[a.id + '|' + i] != null) b[i] = D.o[a.id + '|' + i]; return { b: b, f: x.f, m: x.m != null ? x.m : a.m, h: x.h != null ? x.h : hg(a.g) }; }
  function hitung(a) { var x = baris(a), rt = jml(x.b) / 4, v = x.m * rt * jml(x.f); return { b: x.b, f: x.f, m: x.m, h: x.h, rt: rt, vol: v, nilai: v * x.h, penuh: x.m * a.f * x.h }; }
  function rekap() {
    var o = { l: [], vol: 0, nilai: 0, penuh: 0 }, ada = {}; isiB().forEach(function (r) { ada[r.a] = 1; }); Object.keys(D.o).forEach(function (k) { ada[k.split('|')[0]] = 1; });
    KL.forEach(function (k) {
      var g = { k: k[0], nama: k[1], n: 0, vol: 0, nilai: 0, penuh: 0, rt: 0, h: hg(k[0]) }; area().filter(function (a) { return a.g === k[0] && ada[a.id]; }).forEach(function (a) { var h = hitung(a); if (!g.n++) g.h = h.h; g.rt += h.rt; g.vol += h.vol; g.nilai += h.nilai; g.penuh += h.penuh; });
      g.rt = g.n ? g.rt / g.n : 0; o.l.push(g); o.vol += g.vol; o.nilai += g.nilai; o.penuh += g.penuh;
    });
    o.n = jml(o.l.map(function (g) { return g.n; })); o.rt = o.n ? jml(o.l.map(function (g) { return g.rt * g.n; })) / o.n : 0; o.alat = jml(alat().map(function (x) { return x.q * x.h; })); o.tot = Math.round(o.nilai + o.alat); return o;
  }

  async function tulis(ch, msg, diam) {
    G.loading('Menyimpan…');
    try { await DB.save(ch, 'cleaning service'); if (!diam) G.closeDrawer(); G.toast(msg); await G.render(); return true; } catch (e) { G.toast('Belum tersimpan. ' + e.message, true); return false; } finally { G.loading(false); }
  }

  // ---------- Reservasi ----------
  function barang(id) { return brg().filter(function (y) { return y.id === id; })[0] || {}; }
  function opsi(cur) { var ak = brg().filter(function (y) { return y.aktif !== false || y.id === cur; }); return [['', 'Pilih barang…']].concat(G.uniq(ak.map(function (y) { return y.k; })).map(function (k) { return { g: k, o: ak.filter(function (y) { return y.k === k; }).map(function (y) { return [y.id, y.n]; }) }; })); }
  var R = G.rsv.daftar({
    id: 'cs', fitur: 'bersih', nama: 'Cleaning Service', ket: 'Reservasi pekerjaan kebersihan serta permintaan alat dan bahan', data: ['cs-area', 'cs-barang'], area: KL, atur: atur,
    jenis: [
      { k: 'kerja', t: 'Pekerjaan kebersihan', judul: 'Pekerjaan', contoh: 'Pembersihan parit', saranJudul: ['General housekeeping', 'Pembersihan area', 'Pembersihan drainase', 'Pembersihan parit', 'Pembersihan kolam', 'Penyemprotan area', 'Sapu daun dan halaman', 'Pembersihan toilet', 'Pembersihan kaca', 'Poles lantai', 'Cuci karpet', 'Persiapan ruang rapat'],
        lokasi: true, lokT: 'Area', cariPh: 'Cari kantor, SP, atau area lain…', area: KL.map(function (k) { return k[0]; }), lok: 'Rincian lokasi', lokPh: 'Mis. ruang rapat lantai 2', jam: true, zona: true, pic: 'Petugas', foto: true, pdf: function (r, d) { return R.perintah(r, d); } },
      { k: 'alat', t: 'Alat dan bahan', tanpaNomor: true, kepala: function () { return 'Permintaan alat dan bahan'; }, barisT: 'Alat dan bahan yang diminta', tambah: 'Tambah barang', lok: 'Untuk', lokPh: 'Mis. kantor besar', harga: true, gs: true, kenal: barang, nama: function (x) { return barang(x.i).n || x.n || ''; },
        kolom: [{ k: 'i', t: 'Barang', w: 6, wajib: true, o: opsi }, { k: 'q', t: 'Jumlah', w: 2, hp: 3, num: true }, { k: 's', t: 'Satuan', w: 2, hp: 3 }, { k: 'h', t: 'Harga satuan', w: 2, hp: 5, num: true }],
        pdf: function (r, d) { return G.pdfAlat(Object.assign(d, { untuk: 'Permintaan alat kebersihan' + (r.lok ? ' untuk ' + r.lok : ''), form: atur(r.tgl.slice(0, 7)).form || {}, ket: r.ket, baris: r.b.map(function (x, i) { return [i + 1, x.n, G.nf(R.isi(r, x)), x.s || '', '']; }) })); } }
    ],
    lokasi: function () { return area().filter(function (a) { return a.aktif !== false; }).map(function (a) { return { id: a.id, n: a.n, a: a.g, g: '', s: '', v: 0 }; }); }, riwayat: bagian
  });
  G.rsv.bulan(S, 'cs');

  // ---------- Riwayat dan rekap ----------
  async function bagian() {
    await Promise.all(['cs-area', 'cs-alat', 'cs-barang', nama(S.bln)].map(function (n) { return DB.get(n); }).concat([G.mod.kontrak.muat(), R.muat(S.bln)]));
    var ed = G.canEdit(), ada = isiB().length || alat().length, T = S.tab, kosong = !area().length && (T === 'rekap' || T === 'nilai');
    return { ket: T === 'rsv' ? '' : lap() ? 'memakai laporan bulanan vendor' : isiB().length ? '' : 'nilai area belum diisi',
      tab: G.chips([['rsv', 'Reservasi'], ['rekap', 'Rekap bulanan'], ['nilai', 'Nilai per area'], ['alat', 'Alat dan bahan']], T, 'cs.tab') + '<span class="spacer"></span>' + (T === 'rsv' ? R.tombol(S.bln) : T === 'alat' ? (ed ? G.btn('Catat di luar reservasi', 'cs.alatForm') : '') : G.btn('PDF laporan', 'cs.pdf', { dis: !ada }) + G.btn('Export Excel', 'cs.excel', { dis: !ada }) + (ed ? unggah() : '')),
      isi: (T === 'rsv' ? R.riwayat(S.bln) : kosong ? '<div class="card card-pad">' + G.empty('Belum ada daftar area', ed ? 'Upload Excel laporan bulanan dari vendor. Area, nilai per minggu, dan daftar harga dibaca otomatis.' : 'Data akan muncul setelah diisi.') + '</div>' : ({ rekap: hRekap, nilai: hNilai, alat: hAlat })[T]()) + D.html() };
  }
  function unggah(c) { return '<label class="btn ' + (c || '') + '" tabindex="0">Upload Excel bulanan<input type="file" data-chg="cs.impor" accept=".xlsx" hidden></label>'; }

  function hRekap() {
    var r = rekap(), ed = G.canEdit(), kid = atur().k, low = area().filter(function (a) { return isiB().some(function (x) { return x.a === a.id; }); }).map(function (a) { return [a, hitung(a)]; }).sort(function (a, b) { return a[1].rt - b[1].rt; }).slice(0, 5);
    return (r.n || r.alat ? '<div class="kpis">' + G.kpi('Tagihan ' + G.monthName(S.bln), G.jt(r.tot), G.rp(r.tot)) + G.kpi('Rata-rata nilai kebersihan', G.pct(r.rt), r.n + ' area') + G.kpi('Selisih dari tagihan penuh', G.jt(r.penuh - r.nilai), 'karena nilai di bawah 100%') + G.kpi('Luas dikerjakan', G.nf(Math.round(r.vol)) + ' m²', 'dikali frekuensi') + G.kpi('Alat dan bahan', G.jt(r.alat), alat().length + ' barang') + G.kpi('Pekerjaan selesai', R.selesai(S.bln).filter(function (x) { return x.jns === 'kerja'; }).length, 'dari reservasi') + '</div>' + G.mod.kontrak.tautan(kid, S.bln, r.tot) +
      G.table(['Kelompok area', '#Volume kontrak', '#Volume dikerjakan', 'Nilai kebersihan', '#Harga satuan', '#Tagihan'], r.l.map(function (g) {
        var x = vk(g.k), lb = x && g.vol > x * 1.0001; return { c: ['<div><b>' + esc(g.nama) + '</b><div class="small muted">' + g.n + ' area</div></div>', x ? G.nf(x) + ' m²' : '-', '<div><b>' + G.nf(Math.round(g.vol)) + '</b> m²' + (x ? '<div class="small ' + (lb ? 'kurang' : 'muted') + '">' + G.pct(g.vol / x, lb && g.vol / x < 1.01 ? 1 : 0) + (lb ? ', di atas volume kontrak' : ' volume kontrak') + '</div>' : '') + '</div>', '<div>' + G.meter(g.rt) + '<div class="small muted">' + G.pct(g.rt) + '</div></div>', 'Rp' + G.nf(g.h), G.rp(g.nilai)] };
      }).concat([{ c: ['<b>Alat dan bahan</b>', '', '', '', '', G.rp(r.alat)] }]), '', [['<b>Jumlah</b>', '', '<span><b>' + G.nf(Math.round(r.vol)) + '</b> m²</span>', G.pct(r.rt), '', '<b>' + G.rp(r.tot) + '</b>']]) +
      (low.length ? '<div class="card card-pad"><h4 class="section-title">Area dengan nilai terendah</h4><ul class="lst">' + low.map(function (x) { return '<li><span>' + esc(x[0].n) + '</span><b>' + G.pct(x[1].rt) + '</b></li>'; }).join('') + '</ul></div>' : '') : '<div class="card card-pad">' + G.empty('Belum ada rincian ' + G.monthName(S.bln), 'Alat dan bahan terisi dari reservasi yang selesai.' + (ed ? ' Nilai kebersihan diisi di tab Nilai per area, atau upload Excel laporan bulanan dari vendor.' : '')) + '</div>' + G.mod.kontrak.tautan(kid, S.bln, 0)) +
      (ed ? '<div class="toolbar formfoot">' + G.btn('Harga, volume kontrak, dan penanda tangan', 'cs.aturForm') + '</div>' : '') +
      G.mod.kontrak.grafik(kid, S.bln);
  }

  // ---------- Nilai per area ----------
  function saring() { return area().filter(function (a) { return a.aktif !== false && (S.q ? G.match(S.q, [a.n]) : a.g === S.g); }); }
  function ketG() { var r = rekap(); return 'Tagihan bulan ini <b>' + G.rp(r.tot) + '</b>, rata-rata nilai kebersihan <b>' + G.pct(r.rt) + '</b>'; }
  function hNilai() {
    var ed = G.canEdit(), l = saring(), ak = area().filter(function (a) { return a.aktif !== false; });
    return '<div class="toolbar filt">' + G.chips(KL.map(function (k) { return [k[0], k[1], ak.filter(function (a) { return a.g === k[0]; }).length]; }), S.q ? '' : S.g, 'cs.grup') + '<input class="input grow" type="search" id="cs_q" value="' + esc(S.q) + '" placeholder="Cari area…" data-inp="cs.cari" aria-label="Cari area">' + (ed ? G.btn('Tambah area', 'cs.areaForm') : '') + '</div>' + (ed && !isiB().length ? '<div class="toolbar filt">' + G.btn('Salin nilai ' + G.monthName(G.blnTambah(S.bln, -1)), 'cs.salin') + '</div>' : '') +
      '<p class="ket" id="cs_tot">' + ketG() + '</p>' + (ed && l.length > 1 ? '<div class="card card-pad semua"><span><b>Isi sekaligus</b> untuk ' + l.length + ' area di bawah (%)</span><div class="mg4">' + MG.map(function (m, i) { return '<input class="input sm num" inputmode="decimal" placeholder="' + m + '" data-chg="cs.semua" data-m="' + i + '" aria-label="Isi semua area, minggu ' + (i + 1) + '">'; }).join('') + '</div></div>' : '') +
      G.table(['Area', '#Luasan', '#Frekuensi', 'Nilai minggu I, II, III, IV (%)', '#Rata-rata', '#Tagihan'], l.map(function (a) {
        var h = hitung(a), fr = jml(h.f);
        return { c: ['<div>' + (ed ? '<button type="button" class="linkbtn" data-act="cs.areaForm" data-id="' + esc(a.id) + '">' + esc(a.n) + '</button>' : '<b>' + esc(a.n) + '</b>') + '</div>', G.nf(h.m) + ' m²', '<div>' + G.nf(fr) + ' kali' + (Math.abs(fr - a.f) > .001 ? '<div class="small kurang">rencana ' + G.nf(a.f) + '</div>' : '') + '</div>', '<div class="mg4">' + h.b.map(function (n, i) {
          return ed ? '<input class="input sm num' + (D.o[a.id + '|' + i] != null ? ' ubah' : '') + '" inputmode="decimal" value="' + pc(n) + '" placeholder="' + MG[i] + '" data-chg="cs.isi" data-id="' + esc(a.id) + '" data-m="' + i + '" aria-label="' + esc(a.n) + ', minggu ' + (i + 1) + '">' : '<span class="num">' + (pc(n) || '-') + '</span>';
        }).join('') + '</div>', '<b data-rt="' + esc(a.id) + '">' + G.pct(h.rt) + '</b>', '<span data-nl="' + esc(a.id) + '">' + G.rp(h.nilai) + '</span>'] };
      }), 'Tidak ada area yang cocok') + G.nonaktif('Area nonaktif', area().filter(function (a) { return a.aktif === false; }), 'cs.areaNon');
  }
  function segar(id) { var h = hitung(ab(id)), a = $('[data-rt="' + id + '"]'), b = $('[data-nl="' + id + '"]'); if (a) a.textContent = G.pct(h.rt); if (b) b.textContent = G.rp(h.nilai); }
  function baca1(s) { var n = G.angka(String(s).replace('%', '')); return isNaN(n) || n < 0 || n > 100 ? NaN : bersih(n / 100); }
  function simpanIsi(id, i, n) { var x = isiB().filter(function (r) { return r.a === id; })[0], lama = x ? x.b[i] || 0 : 0; if (pc(n) === pc(lama)) D.lepas(id + '|' + i); else D.isi(id + '|' + i, n); }

  // ---------- Alat dan bahan ----------
  function hAlat() {
    var l = alat(), ed = G.canEdit(), bt = (DB.peek('cs-alat') || []).filter(function (x) { return x.batal && x.bln === S.bln; }), bd = beda();
    return (bd.length ? '<div class="card card-pad"><h4 class="section-title">Berbeda dari reservasi (' + bd.length + ')</h4><ul class="lst">' + bd.map(function (x) { return '<li><span>' + esc(x.n) + '</span><span class="kurang">laporan ' + G.nf(x.l) + ', reservasi ' + G.nf(x.r) + ' ' + esc(x.s) + '</span></li>'; }).join('') + '</ul></div>' : '') + G.table(['Barang', '#Jumlah', 'Satuan', '#Harga', '#Nilai', ''], l.map(function (x) { return { c: ['<div><b>' + esc(x.n) + '</b>' + (x.ket ? '<div class="small muted">' + esc(x.ket) + '</div>' : '') + '</div>', G.nf(x.q), esc(x.s), G.rp(x.h), G.rp(x.q * x.h), ed ? '<div class="fleet-acts">' + (x.rsv ? G.btn('Ubah hasil', 'rsv.hasil', { cls: 'sm', id: x.rsv }) : G.btn('Ubah', 'cs.alatForm', { cls: 'sm', id: x.id })) + '</div>' : ''] }; }), 'Belum ada alat dan bahan yang diterima bulan ini', l.length ? [['<b>Jumlah</b>', '', '', '', '<b>' + G.rp(jml(l.map(function (x) { return x.q * x.h; }))) + '</b>', '']] : null) +
      (bt.length ? '<details class="card set-sec"><summary><span class="set-t">Dibatalkan (' + bt.length + ')</span><span class="set-chev" aria-hidden="true"></span></summary><div class="set-body"><ul class="lst">' + bt.map(function (x) { return '<li><span>' + esc(x.n + ', ' + G.nf(x.q) + ' ' + x.s) + '</span>' + (ed ? G.btn('Pulihkan', 'cs.alatBatal', { cls: 'sm', id: x.id }) : '') + '</li>'; }).join('') + '</ul></div></details>' : '') +
      '<details class="card set-sec"><summary><span class="set-t">Daftar harga kontrak (' + brg().filter(function (b) { return b.aktif !== false; }).length + ' barang)</span><span class="set-chev" aria-hidden="true"></span></summary><div class="set-body">' + G.table(['Barang', 'Jenis', 'Satuan', '#Harga', ''], brg().filter(function (b) { return b.aktif !== false; }).map(function (b) { return { c: ['<b>' + esc(b.n) + '</b>', esc(b.k), esc(b.s), G.rp(b.h), ed ? '<div class="fleet-acts">' + G.btn('Ubah', 'cs.brgForm', { cls: 'sm', id: b.id }) + '</div>' : ''] }; }), 'Belum ada daftar harga') + (ed ? '<div class="toolbar formfoot">' + G.btn('Tambah barang', 'cs.brgForm') + '</div>' : '') + '</div></details>' + G.nonaktif('Barang nonaktif', brg().filter(function (b) { return b.aktif === false; }), 'cs.brgNon');
  }

  // ---------- Upload laporan bulanan ----------
  async function baca(f) {
    var bk = await G.xlsx(f), o = { area: [], isi: [], harga: {}, brg: [], alat: [] }, g = '', stop = false, ada = {};
    function cari(re) { var a = bk.filter(function (s) { return re.test(s.nama); }); return a.filter(function (s) { return !s.sembunyi; })[0] || a[0]; }
    var L = cari(/^lap bulanan/i); if (!L) throw new Error('Sheet "lap bulanan" tidak ada di file ini. Pakai laporan bulanan Cleaning Service dari vendor.');
    G.xlsx.baris(await L.sel(), function (r, x) {
      if (r < 16 && !o.bln && x('AE') !== '') o.bln = G.xlsx.bln(x('AE')); var b = String(x('B')); if (/^grand/i.test(b)) return false; if (/^[A-D]$/.test(b)) { g = b; return; }
      var h = +x('H'); if (!g || typeof x('C') !== 'number' || !h || typeof x('AE') !== 'number') return;
      var n = String(x('D')), k = g + '|' + n; ada[k] = (ada[k] || 0) + 1; var id = G.xlsx.id('A', k + (ada[k] > 1 ? '|' + ada[k] : ''));
      o.area.push({ id: id, g: g, u: x('C'), n: n, l: bersih(+x('G') || 0), m: bersih(h), f: bersih(+x('I') || 0) }); o.isi.push({ a: id, b: ['K', 'O', 'S', 'W'].map(function (c) { return bersih(+x(c) || 0); }), f: ['M', 'Q', 'U', 'Y'].map(function (c) { return bersih(+x(c) || 0); }) }); o.harga[g] = x('AE');
    });
    if (!o.bln || !o.area.length) throw new Error('Periode atau daftar area di sheet "lap bulanan" tidak terbaca.');
    for (var i = 0, a = [cari(/^peralatan/i), cari(/^consumable/i)]; i < 2; i++) if (a[i]) {
      var jn = i ? 'Consumable' : 'Peralatan'; stop = false;
      G.xlsx.baris(await a[i].sel(), function (r, x) { if (r < 17 || stop) return; if (/chemical/i.test(String(x('C')))) { jn = 'Chemical'; return; } if (!i && /^grand/i.test(String(x('B')))) { stop = true; return; } if (typeof x('C') !== 'number' || typeof x('I') !== 'number' || !x('I')) return; var n = String(x('D')), z = { id: G.xlsx.id('B', n), n: n, s: String(x('H')), h: x('I'), k: jn }; if (!o.brg.some(function (b) { return b.id === z.id; })) o.brg.push(z); if (+x('G') && x('K')) o.alat.push({ id: G.xlsx.id('P', o.bln + '|' + n), bln: o.bln, brg: z.id, n: n, s: z.s, h: z.h, q: +x('G') }); });
    }
    var R = cari(/^rekapitulasi/i); if (R) G.xlsx.baris(await R.sel(), function (r, x) { if (/grand total/i.test(String(x('C')))) { o.nilai = Math.round(+x('P') || 0); return false; } });
    return o;
  }
  function info() { var k = G.mod.kontrak.satu(atur().k) || {}; return [['Pekerjaan', k.judul || 'Cleaning Service'], ['Lokasi', 'Rantau Field'], ['Perusahaan', k.vendor || '-'], ['Nomor kontrak', k.no || '-'], ['Periode', G.monthName(S.bln)]]; }

  G.mod.cs = {
    tab: function (el) { if (D.tahan()) return; S.tab = el.getAttribute('data-v'); G.render(); }, bln: function (el) { if (D.tahan()) return; S.bln = el.getAttribute('data-v'); G.render(); }, grup: function (el) { S.g = el.getAttribute('data-v'); S.q = ''; G.render(); }, cari: function (el) { S.q = el.value; G.renderKeep(el); },
    isi: function (el) { var id = el.getAttribute('data-id'), i = +el.getAttribute('data-m'), n = baca1(el.value); el.classList.toggle('salah', isNaN(n)); if (isNaN(n)) return G.toast('Isi nilai 0 sampai 100', true); simpanIsi(id, i, n); el.value = pc(n); el.classList.toggle('ubah', D.o[id + '|' + i] != null); segar(id); $('#cs_tot').innerHTML = ketG(); },
    semua: function (el) { var i = +el.getAttribute('data-m'), n = baca1(el.value); if (isNaN(n)) return G.toast('Isi nilai 0 sampai 100', true); if (el.value === '') return; saring().forEach(function (a) { simpanIsi(a.id, i, n); }); G.renderKeep(); },
    batalDraf: function () { D.kosong(); G.renderKeep(); },
    simpanDraf: async function () {
      var o = Object.assign({}, D.o), ch = {};
      ch[nama(S.bln)] = function (l) { var by = {}; l.forEach(function (x) { by[x.a] = x; }); Object.keys(o).forEach(function (k) { var p = k.split('|'), a = ab(p[0]); if (!by[p[0]]) l.push(by[p[0]] = { a: p[0], b: [0, 0, 0, 0], f: MG.map(function () { return bersih(a.f / 4); }), m: a.m }); by[p[0]].b[+p[1]] = o[k]; }); return l; };
      if (await tulis(ch, 'Nilai ' + G.monthName(S.bln) + ' tersimpan', true)) { D.kosong(); G.renderKeep(); }
    },
    salin: async function () {
      var m = G.blnTambah(S.bln, -1), a = await DB.get(nama(m)), ch = {}; if (!a.length) return G.toast('Nilai ' + G.monthName(m) + ' belum ada', true); if (!(await G.ask('Salin nilai ' + G.monthName(m) + '?', 'Dipakai sebagai isian awal ' + G.monthName(S.bln) + ', lalu bisa diubah.', 'Salin'))) return; 
      // Area yang sudah nonaktif tidak ikut, supaya tidak tertagih lagi
      a = a.filter(function (x) { return (ab(x.a) || { aktif: false }).aktif !== false; }); ch[nama(S.bln)] = function (l) { return l.length ? l : a.map(function (x) { return { a: x.a, b: x.b, f: x.f, m: ab(x.a).m }; }); }; return tulis(ch, 'Nilai disalin');
    },
    areaForm: function (el) {
      var a = ab(el.getAttribute('data-id')), b = !a, x = a && baris(a); a = a || { g: S.g, n: '', l: 0, m: 0, f: 12 };
      function n(i, w) { return G.inp(i, w ? G.nf(w) : '', { mode: 'decimal' }); }
      G.drawer(b ? 'Tambah area' : a.n, 'Area Cleaning Service', '<form data-sub="cs.areaSimpan" data-id="' + esc(a.id || '') + '"><div class="fleet-form">' + G.fld('Nama area', G.inp('r_n', a.n, { attr: 'required' }), 'wide') + G.fld('Kelompok', G.sel('r_g', KL, a.g)) + G.fld('Luas (m²)', n('r_l', a.l)) + G.fld('Luasan dikerjakan (m²)', n('r_m', a.m)) + G.fld('Frekuensi per bulan', n('r_f', a.f)) +
        (b ? '' : '<h4 class="section-title wide" style="margin:6px 0 0">Frekuensi ' + G.monthName(S.bln) + '</h4>' + x.f.map(function (w, i) { return G.fld('Minggu ' + MG[i], G.inp('r_f' + i, String(w).replace('.', ','), { mode: 'decimal' })); }).join('')) + '<div class="fleet-actions"><button class="btn primary" type="submit">Simpan</button>' + (b ? '' : G.btn('Nonaktifkan', 'cs.areaNon', { id: a.id })) + '</div></div></form>');
    },
    areaSimpan: function (el) {
      if (D.tahan()) return; var id = el.getAttribute('data-id'), o = { n: G.val('r_n'), g: G.val('r_g'), l: G.angka(G.val('r_l')), m: G.angka(G.val('r_m')), f: G.angka(G.val('r_f')) }, fr = id ? [0, 1, 2, 3].map(function (i) { return G.angka(G.val('r_f' + i)); }) : [], ch = {};
      if ([o.l, o.m, o.f].concat(fr).some(isNaN)) return G.toast('Angka tidak terbaca. Contoh: 1.250,5', true); if (!o.m) return G.toast('Isi luasan yang dikerjakan', true);
      ch['cs-area'] = function (l) { return id ? l.map(function (x) { return x.id === id ? Object.assign({}, x, o) : x; }) : l.concat([Object.assign({ id: G.uid('A'), u: l.length + 1 }, o)]); };
      if (id && isiB().some(function (x) { return x.a === id; })) ch[nama(S.bln)] = function (l) { return l.map(function (x) { return x.a === id ? Object.assign({}, x, { f: fr, m: o.m }) : x; }); };
      return tulis(ch, 'Area tersimpan');
    },
    areaNon: async function (el) {
      var id = el.getAttribute('data-id'), on = (ab(id) || {}).aktif === false; if (!on && !(await G.ask('Nonaktifkan area ini?', 'Area tidak muncul lagi di daftar isian. Nilai yang sudah tercatat tetap dihitung.', 'Nonaktifkan'))) return;
      return tulis({ 'cs-area': function (l) { return l.map(function (x) { return x.id === id ? Object.assign({}, x, { aktif: on }) : x; }); } }, on ? 'Area aktif lagi' : 'Area dinonaktifkan');
    },
    alatForm: function (el) {
      var x = (DB.peek('cs-alat') || []).filter(function (y) { return y.id === el.getAttribute('data-id'); })[0], b = !x; x = x || { brg: '', q: 1, h: 0 };
      G.drawer(b ? 'Catat alat dan bahan' : x.n, G.monthName(S.bln), '<form data-sub="cs.alatSimpan" data-id="' + esc(x.id || '') + '"><div class="fleet-form">' + G.fld('Barang', G.sel('q_b', opsi(x.brg), x.brg, 'cs.alatPilih'), 'wide') + G.fld('Jumlah', G.inp('q_q', G.nf(x.q), { mode: 'decimal' })) + G.fld('Harga satuan', G.inp('q_h', x.h ? G.nf(x.h) : '', { mode: 'decimal' })) + G.fld('Keterangan', G.inp('q_k', x.ket), 'wide') + '<div class="fleet-actions"><button class="btn primary" type="submit">Simpan</button>' + (b ? '' : G.btn('Batalkan catatan ini', 'cs.alatBatal', { cls: 'danger', id: x.id })) + '</div></div></form>');
    },
    alatPilih: function (el) { var b = barang(el.value); if (b.id) $('#q_h').value = G.nf(b.h); },
    alatSimpan: function (el) {
      var id = el.getAttribute('data-id'), b = brg().filter(function (y) { return y.id === G.val('q_b'); })[0], q = G.angka(G.val('q_q')), h = G.angka(G.val('q_h')); if (!b) return G.toast('Pilih barangnya', true); if (!(q > 0) || !(h >= 0)) return G.toast('Jumlah atau harga tidak terbaca', true);
      var o = { brg: b.id, n: b.n, s: b.s, q: q, h: h, ket: G.val('q_k') }; return tulis({ 'cs-alat': function (l) { return id ? l.map(function (x) { return x.id === id ? G.cap(Object.assign({}, x, o)) : x; }) : l.concat([G.cap(Object.assign({ id: G.uid('P'), bln: S.bln }, o))]); } }, 'Alat dan bahan tersimpan');
    },
    alatBatal: async function (el) { var id = el.getAttribute('data-id'), a = (DB.peek('cs-alat') || []).filter(function (x) { return x.id === id; })[0]; if (!a.batal && !(await G.ask('Batalkan catatan ini?', esc(a.n) + ' tidak dihitung lagi. Bisa dipulihkan dari halaman ini.', 'Batalkan catatan', true))) return; return tulis({ 'cs-alat': function (l) { return l.map(function (x) { return x.id === id ? G.cap(Object.assign({}, x, { batal: !a.batal })) : x; }); } }, a.batal ? 'Catatan dipulihkan' : 'Catatan dibatalkan'); },
    brgForm: function (el) { var b = brg().filter(function (y) { return y.id === el.getAttribute('data-id'); })[0], n = !b; b = b || { n: '', s: 'Pcs', h: 0, k: 'Peralatan' }; G.drawer(n ? 'Tambah barang' : b.n, 'Daftar harga kontrak', '<form data-sub="cs.brgSimpan" data-id="' + esc(b.id || '') + '"><div class="fleet-form">' + G.fld('Nama barang', G.inp('y_n', b.n, { attr: 'required' }), 'wide') + G.fld('Jenis', G.sel('y_k', ['Peralatan', 'Chemical', 'Consumable'], b.k)) + G.fld('Satuan', G.inp('y_s', b.s)) + G.fld('Harga satuan', G.inp('y_h', b.h ? G.nf(b.h) : '', { mode: 'decimal' })) + '<div class="fleet-actions"><button class="btn primary" type="submit">Simpan</button>' + (n ? '' : G.btn('Nonaktifkan', 'cs.brgNon', { id: b.id })) + '</div></div></form>'); },
    brgSimpan: function (el) { var id = el.getAttribute('data-id'), o = { n: G.val('y_n'), k: G.val('y_k'), s: G.val('y_s'), h: G.angka(G.val('y_h')) }; if (!(o.h >= 0)) return G.toast('Harga tidak terbaca. Contoh: 20.000', true); return tulis({ 'cs-barang': function (l) { return id ? l.map(function (x) { return x.id === id ? Object.assign({}, x, o) : x; }) : l.concat([Object.assign({ id: G.uid('B') }, o)]); } }, 'Barang tersimpan'); },
    brgNon: function (el) { var id = el.getAttribute('data-id'), on = barang(id).aktif === false; return tulis({ 'cs-barang': function (l) { return l.map(function (x) { return x.id === id ? Object.assign({}, x, { aktif: on }) : x; }); } }, on ? 'Barang aktif lagi' : 'Barang dinonaktifkan'); },
    aturForm: function () {
      var a = atur(), t = a.ttd || {}, f = a.form || {};
      G.drawer('Pengaturan Cleaning Service', G.monthName(S.bln), '<form data-sub="cs.aturSimpan"><div class="fleet-form">' + G.fld('Kontrak', G.sel('a_k', [['', 'Pilih kontrak…']].concat((DB.peek('kontrak') || []).map(function (k) { return [k.id, k.nama]; })), a.k), 'wide') + '<h4 class="section-title wide" style="margin:6px 0 0">Harga satuan per m²</h4>' + KL.map(function (k) { return G.fld(k[1], G.inp('a_h_' + k[0], hg(k[0]) ? G.nf(hg(k[0])) : '', { mode: 'decimal' })); }).join('') + '<h4 class="section-title wide" style="margin:6px 0 0">Volume kontrak per bulan (m²)</h4>' + KL.map(function (k) { return G.fld(k[1], G.inp('a_v_' + k[0], vk(k[0]) ? G.nf(vk(k[0])) : '', { mode: 'decimal' })); }).join('') +
        '<h4 class="section-title wide" style="margin:6px 0 0">Penanda tangan laporan</h4>' + G.fld('Koordinator lapangan', G.inp('a_lap', t.lap)) + G.fld('Pengawas', G.inp('a_was', t.was)) + G.fld('Jabatan pengawas', G.inp('a_jab', t.jab)) + '<h4 class="section-title wide" style="margin:6px 0 0">Formulir permintaan alat</h4><p class="small muted wide" style="margin:0">Boleh dikosongkan. Kolomnya tetap tercetak di formulir.</p>' + FORM.map(function (x) { return G.fld(x[1], G.inp('a_f_' + x[0], f[x[0]])); }).join('') + G.masaAtur('cs', S.bln) + '<div class="fleet-actions"><button class="btn primary" type="submit">Simpan</button></div></div></form>');
    },
    aturSimpan: function () {
      var h = {}, vv = {}, fr = {}, salah; FORM.forEach(function (x) { fr[x[0]] = G.val('a_f_' + x[0]); }); KL.forEach(function (k) { h[k[0]] = G.angkaDari('a_h_' + k[0], hg(k[0])); vv[k[0]] = G.angkaDari('a_v_' + k[0], vk(k[0])); if (isNaN(h[k[0]]) || isNaN(vv[k[0]])) salah = 1; }); if (salah) return G.toast('Angka tidak terbaca. Contoh: 500,25 atau 100.000', true);
      var o = { k: G.val('a_k'), harga: h, vol: vv, ttd: { lap: G.val('a_lap'), was: G.val('a_was'), jab: G.val('a_jab') }, form: fr }; return tulis({ master: G.simpanAtur('cs', S.bln, o, G.val('a_lama')) }, 'Pengaturan Cleaning Service tersimpan');
    },
    impor: async function (el) {
      var f = el.files[0], d; el.value = ''; if (!f || D.tahan()) return; G.loading('Membaca ' + f.name + '…');
      try { d = await baca(f); } catch (e) { return G.toast(e.message, true); } finally { G.loading(false); }
      var m = d.bln, lama = (await DB.get(nama(m))).length, h0 = atur(m).harga || {}, hb = Object.keys(d.harga).some(function (g) { return h0[g] && Math.abs(h0[g] - d.harga[g]) > .005; }), by = {}, js = 0, al = jml(d.alat.map(function (x) { return x.q * x.h; })), baru = d.area.filter(function (a) { return !ab(a.id); }).length;
      d.area.forEach(function (a) { by[a.id] = a; }); d.isi.forEach(function (x) { js += by[x.a].m * jml(x.b) / 4 * jml(x.f) * d.harga[by[x.a].g]; }); var n = Math.round(js + al);
      if (!(await G.ask('Laporan ' + G.monthName(m), '<ul class="lst"><li><span>Area</span><b>' + d.area.length + (baru && area().length ? ' (' + baru + ' baru)' : '') + '</b></li><li><span>Jasa kebersihan</span><b>' + G.rp(js) + '</b></li><li><span>Alat dan bahan</span><b>' + G.rp(al) + '</b></li><li><span>Jumlah</span><b>' + G.rp(n) + '</b></li></ul>' + (d.nilai && Math.abs(d.nilai - n) > 1 ? '<div class="note warn">Di file tertulis ' + G.rp(d.nilai) + '. Cek lagi sheet Rekapitulasi.</div>' : '') + (hb ? '<div class="note warn">Harga satuan di file berbeda dari Pengaturan Cleaning Service. Bulan ini memakai harga di file.</div>' : '') + (lama ? '<div class="note warn">Nilai ' + G.monthName(m) + ' yang ada sekarang akan diganti.</div>' : '') + '<div class="note">Rekap ' + G.monthName(m) + ' akan memakai laporan ini. Reservasi tetap tersimpan dan menjadi pembanding.</div>', 'Simpan'))) return;
      var ch = {};
      ch['cs-area'] = function (l) { var id = {}; l.forEach(function (x) { id[x.id] = x; }); d.area.forEach(function (a) { if (id[a.id]) Object.assign(id[a.id], { l: a.l, m: a.m, f: a.f, aktif: true }); else l.push(a); }); return l; };
      ch[nama(m)] = function () { return d.isi.map(function (x) { return Object.assign({ lap: 1, m: by[x.a].m, h: d.harga[by[x.a].g] }, x); }); };
      ch['cs-barang'] = function (l) { var id = {}; l.forEach(function (x) { id[x.id] = x; }); d.brg.forEach(function (b) { if (id[b.id]) id[b.id].h = b.h; else l.push(b); }); return l; };
      ch['cs-alat'] = function (l) { var id = {}; d.alat.forEach(function (x) { id[x.id] = x; }); return l.map(function (x) { if (x.bln !== m) return x; if (id[x.id]) { var z = G.cap(Object.assign({}, x, id[x.id], { batal: false })); delete id[x.id]; return z; } return Object.assign({}, x, { batal: true }); }).concat(d.alat.filter(function (x) { return id[x.id]; }).map(G.cap)); };
      if (!atur(m).harga) ch.master = function (x) { x.cs = Object.assign({ harga: d.harga }, x.cs); return x; };
      S.bln = m; S.tab = 'rekap'; return tulis(ch, 'Laporan ' + G.monthName(m) + ' tersimpan');
    },
    pdf: function () {
      var r = rekap(), k = G.mod.kontrak.satu(atur().k) || {}, t = atur().ttd || {};
      return G.pdfTabel({ file: 'Laporan Cleaning Service ' + S.bln, judul: ['REKAPITULASI BIAYA CLEANING SERVICE'], info: info(), kolom: [['No', 26, 'c'], ['Uraian', 270], ['Volume kontrak (m²)', 90, 'r'], ['Volume dikerjakan (m²)', 100, 'r'], ['Nilai kebersihan', 70, 'r'], ['Harga satuan (Rp)', 90, 'r'], ['Jumlah (Rp)', 110, 'r']],
        baris: [['A. Pekerjaan jasa cleaning service']].concat(r.l.map(function (g, i) { return [i + 1, 'Jasa kebersihan area ' + g.nama.toLowerCase() + ' (' + g.n + ' area)', vk(g.k) ? G.nf(vk(g.k)) : '-', G.nf(g.vol), G.pct(g.rt), G.nf(g.h), G.nf(Math.round(g.nilai))]; }), [['B. Alat dan bahan']], alat().map(function (x, i) { return [i + 1, x.n, '', G.nf(x.q) + ' ' + x.s, '', G.nf(x.h), G.nf(Math.round(x.q * x.h))]; })), total: [['Jumlah', G.nf(r.tot), 6]], ttd: [['Pengawas', '', t.was, t.jab], ['Koordinator Lapangan', '', t.lap, ''], [k.vendor || 'Pelaksana', '', k.dir, k.dir ? 'Direktur' : '']] });
    },
    excel: function () {
      var r = rekap(), nf = '#,##0.00', p = '0.0%';
      return G.excel('Laporan Cleaning Service ' + S.bln, [{ nama: 'Rekapitulasi', judul: 'REKAPITULASI BIAYA CLEANING SERVICE', info: info(), kolom: [['No', 6], ['Uraian', 44], ['Area', 8], ['Volume kontrak (m²)', 18, nf], ['Volume dikerjakan (m²)', 20, nf], ['Nilai kebersihan', 12, p], ['Harga satuan', 15, nf], ['Jumlah', 20, '#,##0']], baris: r.l.map(function (g, i) { return [i + 1, 'Jasa kebersihan area ' + g.nama.toLowerCase(), g.n, vk(g.k) || '', g.vol, g.rt, g.h, Math.round(g.nilai)]; }).concat([[5, 'Alat dan bahan', '', '', '', '', '', Math.round(r.alat)]]), total: ['', 'Jumlah', '', '', r.vol, r.rt, '', r.tot] },
        { nama: 'Nilai per area', judul: 'NILAI KEBERSIHAN PER AREA ' + G.monthName(S.bln).toUpperCase(), kolom: [['Kelompok', 26], ['Area', 52], ['Luas (m²)', 13, nf], ['Luasan dikerjakan (m²)', 16, nf], ['Frekuensi rencana', 12, nf]].concat(MG.map(function (m) { return ['Nilai minggu ' + m, 11, p]; }), [['Frekuensi', 11, nf], ['Rata-rata nilai', 11, p], ['Volume (m²)', 16, nf], ['Harga satuan', 14, nf], ['Tagihan', 18, '#,##0']]), baris: area().filter(function (a) { return isiB().some(function (x) { return x.a === a.id; }); }).map(function (a) { var h = hitung(a); return [KL.filter(function (k) { return k[0] === a.g; })[0][1], a.n, a.l, h.m, a.f].concat(h.b, [jml(h.f), h.rt, h.vol, h.h, Math.round(h.nilai)]); }) },
        { nama: 'Alat dan bahan', judul: 'ALAT DAN BAHAN ' + G.monthName(S.bln).toUpperCase(), kolom: [['No', 6], ['Barang', 50], ['Jumlah', 10, '#,##0'], ['Satuan', 10], ['Harga satuan', 15, '#,##0'], ['Jumlah harga', 17, '#,##0'], ['Keterangan', 30]], baris: alat().map(function (x, i) { return [i + 1, x.n, x.q, x.s, x.h, x.q * x.h, x.ket || '']; }) }]);
    }
  };
})(typeof self !== 'undefined' ? self : this);
