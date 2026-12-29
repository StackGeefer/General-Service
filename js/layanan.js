/*
 * Layanan Service: reservasi pelayanan (pantry, event, LPG, dan lainnya) dan tagihan bulanannya.
 * Reservasi yang selesai (js/reservasi.js) langsung menjadi baris tagihan bulan itu.
 *  - layanan-YYYY : konsumsi rapat dan biaya di luar reservasi. bln = periode tagihan, rsv dan rb = asal Reservasi Tatap Muka dan urutan paket Blanko-nya
 * Management fee, GL, WBS, volume kontrak, dan daftar barang (brg) ada di master.layanan (terenkripsi),
 * per masa berlaku (G.atur).
 */
(function (root) {
  'use strict';
  var G = root.GS, esc = G.esc, D = G.draf('layanan'), S = { tab: 'rsv', bln: '', f: '', q: '', cek: '' };
  // Susunan dan judulnya mengikuti Kebutuhan Operasional nomor 1-6 di rincian harga kontrak
  var KT = [['konsumsi', 'Kebutuhan Makanan dan Minuman Rapat'], ['pantry', 'Kebutuhan Pantry Kantor dan Mess'], ['event', 'Penyelenggaraan Events'], ['gas', 'Operasional RDP (Tabung Gas)'], ['mess', 'Biaya Operasional Mess Meditran Medan'], ['lengkap', 'Reimbursable Cost, perlengkapan'], ['pos', 'Reimbursable Cost, pos dan kurir'], ['mob', 'Mobilisasi / Transport']], RC = '6. Reimbursable Cost';

  function atur(m) { return G.atur('layanan', m || S.bln); }
  function fee() { return atur().fee || 0; }
  function glw(k, m) { return (atur(m).gl || {})[k] || ['', '']; }
  function berkas(m) { return 'layanan-' + m.slice(0, 4); }
  function semua() { return DB.peek(berkas(S.bln)) || []; }
  function xb(id) { return semua().filter(function (x) { return x.id === id; })[0]; }
  function isi() { return semua().filter(function (x) { return !x.batal && x.bln === S.bln; }).map(function (x) { var q = D.o[x.id + '|q'], h = D.o[x.id + '|h']; return q == null && h == null ? x : Object.assign({}, x, q == null ? {} : { q: q }, h == null ? {} : { h: h }); }).concat(dariR(S.bln)).sort(function (a, b) { return a.tgl.localeCompare(b.tgl) || String(a.id).localeCompare(String(b.id)); }); }
  // Reservasi yang selesai di bulan m, satu baris tagihan per barang
  function dariR(m) {
    return R.selesai(m).reduce(function (a, r) { return a.concat(r.b.map(function (x, i) { return { id: r.id + '-' + i, res: r.id, bln: m, kat: r.jns === 'bunga' ? 'pos' : r.jns, tgl: r.tgl, tgl2: r.tgl2, urai: x.n, keg: G.uniq([r.keg, r.lok, x.lk]).join(', '), fungsi: r.fungsi, q: R.isi(r, x), s: x.s || '', h: x.h || 0, ket: 'Reservasi No. ' + r.no + (x.no ? ', resi ' + x.no : '') }; }).filter(function (x) { return x.q; })); }, []);
  }
  function nl(x) { return Math.round((x.q || 0) * (x.h || 0)); }
  function jml(l) { return l.reduce(function (s, x) { return s + nl(x); }, 0); }
  function paket(x) { return (G.mod.rapat.KAT.filter(function (k) { return String(x.urai).indexOf(k[0]) === 0; })[0] || [''])[0]; }
  function pagu(k) { return G.mod.rapat.pagu(k, S.bln); }
  function tglTxt(x) { return x.tgl2 && x.tgl2 !== x.tgl ? G.fmtShort(x.tgl).replace(/ \d{4}$/, '') + ' - ' + G.fmtShort(x.tgl2) : G.fmtShort(x.tgl); }

  // Paket Blanko dari reservasi yang tidak batal di bulan ini
  function blanko() {
    var o = []; (DB.peek('rapat-' + S.bln.slice(0, 4)) || []).forEach(function (r) { if (r.status !== 'Batal' && (r.tgl || '').slice(0, 7) === S.bln) r.blanko.forEach(function (b, i) { if (b.k && b.q) o.push({ r: r, i: i, b: b, k: r.id + '|' + i }); }); });
    return o;
  }
  // Baris tagihan yang tidak cocok lagi dengan Blanko-nya: jumlah atau paketnya diganti, reservasinya pindah bulan, atau dibatalkan
  function beda(x, b) { var p = paket(x); return !x.rsv ? '' : !b ? 'tidak ada lagi di Blanko bulan ini' : p && b.b.k !== p ? 'Blanko ' + G.mod.rapat.namaBlanko(b.b) + ' ' + G.nf(b.b.q) : +b.b.q !== +x.q ? 'Blanko ' + G.nf(b.b.q) : ''; }
  function cek(l) {
    var bl = blanko(), by = {}, ada = {}; bl.forEach(function (x) { by[x.k] = x; }); semua().forEach(function (x) { if (x.rsv) ada[x.rsv + '|' + x.rb] = 1; });
    var ks = l.filter(function (x) { return x.kat === 'konsumsi'; });
    return { by: by, belum: bl.filter(function (x) { return !ada[x.k]; }), harga: l.filter(function (x) { return !(x.h > 0); }), beda: ks.filter(function (x) { return beda(x, by[x.rsv + '|' + x.rb]); }), tanpa: ks.filter(function (x) { return !x.rsv; }), lebih: ks.filter(function (x) { var p = pagu(paket(x)); return p && x.h > p + .5; }) };
  }
  function rekap(l) {
    var o = { k: {}, kena: 0, gl: {} }; KT.forEach(function (k) { o.k[k[0]] = { n: 0, v: 0 }; });
    l.forEach(function (x) { var k = o.k[x.kat] || o.k.lengkap; k.n++; k.v += nl(x); if (x.kat !== 'mob') o.kena += nl(x); });
    o.fee = Math.round(o.kena * fee() / 100); o.tot = o.kena + o.fee + o.k.mob.v;
    function gl(k, v) { if (!v) return; var g = glw(k), i = g.join('|'); (o.gl[i] = o.gl[i] || { g: g, v: 0, k: [] }).v += v; o.gl[i].k.push(k === 'fee' ? 'Management fee' : KT.filter(function (t) { return t[0] === k; })[0][1]); }
    KT.forEach(function (k) { gl(k[0], o.k[k[0]].v); }); gl('fee', o.fee); return o;
  }
  async function tulis(ch, msg, diam) {
    G.loading('Menyimpan…');
    try { await DB.save(ch, 'layanan service'); if (!diam) G.closeDrawer(); G.toast(msg); await G.render(); return true; } catch (e) { G.toast('Belum tersimpan. ' + e.message, true); return false; } finally { G.loading(false); }
  }
  function ganti(id, o) { var c = {}; c[berkas(S.bln)] = function (l) { return l.map(function (x) { return x.id === id ? G.cap(Object.assign({}, x, o)) : x; }); }; return c; }

  // ---------- Reservasi ----------
  var SAT = ['Pcs', 'Unit', 'Dus', 'Kg', 'Galon', 'Tabung', 'Paket', 'Set', 'Buah', 'Meter', 'Bulan'];
  // Satu jenis reservasi: barang dari daftar di pengaturan, ditambah saran umum. Harga boleh dikosongkan dan diisi saat selesai
  function jenis(o, judul, saran, depan) {
    function brg() { return (atur().brg || []).filter(function (x) { return x.k === o.k; }); }
    return Object.assign({ harga: true, tambah: 'Tambah barang', pdf: function (r, d) { return R.perintah(r, d); }, kenal: function (n) { return brg().filter(function (x) { return x.n === n; })[0]; },
      kolom: (depan || []).concat([{ k: 'n', t: judul, w: 6, wajib: true, saran: function () { return brg().map(function (x) { return x.n; }).concat(saran); } }, { k: 'q', t: 'Jumlah', w: 2, hp: 3, num: true }, { k: 's', t: 'Satuan', w: 2, hp: 3, saran: SAT }, { k: 'h', t: 'Harga satuan', w: 2, hp: 5, num: true }]) }, o);
  }
  // Pantry memakai Formulir Permintaan Konsumsi, sama seperti permintaan bulanan yang dilampirkan di tagihan
  function pdfPantry(r, d) {
    var m = DB.peek('master') || {}, s = m.rapat || {}, g = {}, x = glw('pantry', r.tgl.slice(0, 7)), p = s.proses || {}; (m.menu || []).forEach(function (y) { g[y.n.toLowerCase()] = y.g; });
    return G.pdf('konsumsi', { no: r.no, nomorKons: r.nomor, tgl: r.tgl, tgl2: r.tgl2, tglMinta: r.dibuat || r.tgl, dari: d.jabMinta, gl: x[0], wbs: x[1], cc: s.cc, fungsi: r.fungsi, judul: 'Kebutuhan ' + (r.lok || 'pantry'), catatan: r.ket, pemohon: r.user, jabatan: d.jabMinta, penyetuju: r.user === p.nama && s.proses2 ? s.proses2 : p,
      riil: r.b.map(function (y) { var n = y.n.toLowerCase(); return { g: g[n] || (/aqua|pristine|cleo|mineral|galon|botol|teh|jus|susu|sirup/.test(n) ? 'Minum' : /kopi|gula|kue|snack|roti|buah/.test(n) ? 'Makan' : 'Perlengkapan'), n: y.n, q: R.isi(r, y), s: y.s || '' }; }) });
  }
  var R = G.rsv.daftar({
    id: 'layanan', nama: 'Layanan Service', ket: 'Reservasi kebutuhan operasional menurut kontrak', data: ['rdp'], area: [], atur: atur, spkWas: true, tautan: [['#/rapat', '1. Makanan dan Minuman Rapat']],
    jenis: [
      jenis({ k: 'pantry', no: 2, p: '2. Pantry Kantor dan Mess', t: 'Kebutuhan Pantry Kantor dan Mess', barisT: 'Barang yang diminta', gs: true, lok: 'Pantry', lokPh: 'Mis. pantry kantor', saranLok: ['Pantry kantor', 'Pantry mess'], pdf: pdfPantry }, 'Barang', ['Air mineral botol', 'Air mineral galon', 'Biji kopi', 'Teh celup', 'Gula', 'Tisu']),
      jenis({ k: 'event', no: 3, p: '3. Penyelenggaraan Events', t: 'Penyelenggaraan Events', judulT: 'Penyelenggaraan Events (Tenda, Kursi, Dekorasi, dll)', barisT: 'Kebutuhan acara', tambah: 'Tambah kebutuhan', keg: 'Nama kegiatan', kegPh: 'Mis. Pelatihan keselamatan kerja', kegWajib: true, lok: 'Tempat', lokPh: 'Mis. gedung pertemuan', jam: true }, 'Kebutuhan', ['AC portable', 'Dekorasi', 'Meja bulat', 'Meja panjang', 'Kursi', 'Sarung kursi', 'Kain meja', 'Tenda', 'Panggung', 'Sound system', 'Spanduk']),
      jenis({ k: 'gas', no: 4, p: '4. Operasional RDP', t: 'Operasional RDP (Tabung Gas)', judulT: 'Operasional RDP (Pembelian dan Isi Ulang Tabung Gas)', barisT: 'LPG yang dikirim', tambah: 'Tambah lokasi', gs: true, baru: { lk: 'Gudang GS/SCM', n: 'Refill LPG 12 Kg', s: 'Tabung' } }, 'Material', ['Refill LPG 12 Kg', 'Tabung LPG 12 Kg', 'Regulator dan selang'], [{ k: 'lk', t: 'Dikirim ke', w: 6, wajib: true, saran: function () { return ['Gudang GS/SCM'].concat((DB.peek('rdp') || []).map(function (x) { return x.alamat; })); } }]),
      jenis({ k: 'mess', no: 5, p: '5. Mess Meditran Medan', t: 'Biaya Operasional Mess Meditran Medan', barisT: 'Kebutuhan mess', tambah: 'Tambah kebutuhan', gs: true, baru: { q: 1, s: 'Bulan' } }, 'Kebutuhan', ['PDAM', 'Listrik', 'Internet', 'Kebersihan']),
      jenis({ k: 'lengkap', g: RC, no: 6, judulT: 'Reimbursable Cost', t: 'Perlengkapan', barisT: 'Barang yang diminta', keg: 'Untuk kegiatan', kegPh: 'Mis. perlengkapan ruang rapat', lok: 'Dikirim ke', lokPh: 'Mis. kantor besar' }, 'Barang', ['Buku catatan', 'Pulpen', 'Karpet', 'Kertas A4', 'Map', 'Baterai']),
      jenis({ k: 'pos', g: RC, no: 6, judulT: 'Reimbursable Cost', t: 'Kirim surat', barisT: 'Surat atau paket yang dikirim', tambah: 'Tambah kiriman', resi: true, baru: { q: 1, s: 'Kiriman' }, txt: function (x, q) { return x.n + ' ke ' + x.lk + (x.uk ? ', ' + x.uk : '') + (q > 1 ? ', ' + G.nf(q) + ' ' + x.s : ''); } }, 'Isi kiriman', ['Dokumen', 'Paket'], [{ k: 'lk', t: 'Tujuan', w: 4, wajib: true, saran: [] }, { k: 'uk', t: 'Layanan', w: 2, saran: ['Reguler', 'Kilat', 'Kargo'] }]),
      jenis({ k: 'bunga', g: RC, no: 6, judulT: 'Reimbursable Cost', t: 'Karangan bunga', barisT: 'Karangan bunga', keg: 'Acara atau ucapan', kegPh: 'Mis. selamat atas peresmian kantor', kegWajib: true, lok: 'Dikirim ke', lokPh: 'Alamat pengiriman', baru: { n: 'Karangan bunga papan', q: 1, s: 'Buah' } }, 'Jenis', ['Karangan bunga papan', 'Bunga meja', 'Buket bunga']),
      // Di kontrak tidak termasuk Kebutuhan Operasional. Reservasi lamanya tetap terbaca
      jenis({ k: 'mob', lama: true, t: 'Mobilisasi', barisT: 'Pekerjaan', tambah: 'Tambah pekerjaan', keg: 'Kegiatan', kegPh: 'Mis. angkut perlengkapan acara', lok: 'Dari dan ke', lokPh: 'Mis. Rantau ke Medan' }, 'Pekerjaan', ['Mobilisasi', 'Sewa kendaraan', 'Angkut barang'])
    ],
    lokasi: function () { return []; }, riwayat: bagian
  });
  G.rsv.bulan(S, 'layanan');

  // ---------- Riwayat dan rekap ----------
  async function bagian() {
    await Promise.all([DB.get(berkas(S.bln)), DB.get('rapat-' + S.bln.slice(0, 4)), G.mod.kontrak.muat(), R.muat(S.bln)]);
    var l = isi(), ed = G.canEdit(), T = S.tab;
    return { ket: T === 'rsv' ? '' : l.length ? l.length + ' baris tagihan' : 'belum ada tagihan',
      tab: G.chips([['rsv', 'Reservasi'], ['rekap', 'Rekap tagihan'], ['konsumsi', 'Konsumsi rapat'], ['lain', 'Biaya lain']], T, 'layanan.tab') + '<span class="spacer"></span>' + (T === 'rsv' ? R.tombol(S.bln) : (T === 'lain' ? '' : G.btn(T === 'konsumsi' ? 'PDF rekap konsumsi' : 'PDF rekap tagihan', 'layanan.pdf', { dis: !l.length })) + G.btn('Export Excel', 'layanan.excel', { dis: !l.length }) + (ed && T !== 'rekap' ? G.btn(T === 'lain' ? 'Catat di luar reservasi' : 'Tambah baris', 'layanan.form') : '')),
      isi: (T === 'rsv' ? R.riwayat(S.bln) : ({ rekap: hRekap, konsumsi: hKonsumsi, lain: hLain })[T](l)) + D.html() };
  }
  function hRekap(l) {
    var r = rekap(l), c = cek(l), kid = atur().k, ed = G.canEdit(), ks = l.filter(function (x) { return x.kat === 'konsumsi'; }), fs = G.uniq(ks.map(function (x) { return x.fungsi || 'Tanpa fungsi'; })).map(function (f) { var a = ks.filter(function (x) { return (x.fungsi || 'Tanpa fungsi') === f; }); return [f, jml(a), a.length]; }).sort(function (a, b) { return b[1] - a[1]; }), mx = fs.length ? fs[0][1] : 0;
    var hal = [[c.harga, 'harga', 'baris belum ada harganya'], [c.lebih, 'lebih', 'baris di atas harga maksimal kontrak'], [c.beda, 'beda', 'baris berbeda dengan Blanko'], [c.tanpa, 'tanpa', 'baris konsumsi tanpa reservasi'], [c.belum, 'belum', 'paket Blanko belum masuk tagihan']].filter(function (x) { return x[0].length; });
    return (l.length ? '<div class="kpis">' + G.kpi('Tagihan ' + G.monthName(S.bln), G.jt(r.tot), G.rp(r.tot)) + G.kpi('Konsumsi', G.jt(r.k.konsumsi.v), r.k.konsumsi.n + ' baris') + G.kpi('Biaya lain', G.jt(r.tot - r.k.konsumsi.v - r.fee)) + G.kpi('Management fee', G.jt(r.fee), G.nf(fee()) + '% selain mobilisasi') + '</div>' + G.mod.kontrak.tautan(kid, S.bln, r.tot) +
      (hal.length ? '<div class="card card-pad"><h4 class="section-title">Perlu dicek</h4><ul class="lst">' + hal.map(function (h) { return '<li><span><b>' + h[0].length + '</b> ' + h[2] + '</span>' + G.btn('Lihat', 'layanan.cek', { cls: 'sm', v: h[1] }) + '</li>'; }).join('') + '</ul></div>' : '') +
      G.table(['Komponen', 'GL account', 'WBS', '#Baris', '#Nilai'], KT.filter(function (k) { return r.k[k[0]].n; }).map(function (k) { return { act: 'layanan.buka', id: k[0], cls: 'clickable', c: ['<b>' + esc(k[1]) + '</b>', esc(glw(k[0])[0]) || '-', esc(glw(k[0])[1]) || '-', r.k[k[0]].n, G.rp(r.k[k[0]].v)] }; }).concat([{ c: ['<b>Management fee ' + G.nf(fee()) + '%</b>', esc(glw('fee')[0]) || '-', esc(glw('fee')[1]) || '-', '', G.rp(r.fee)] }]), '', [['<b>Jumlah tanpa PPN</b>', '', '', '', '<b>' + G.rp(r.tot) + '</b>']]) +
      '<div class="dua kartu"><div class="card card-pad"><h4 class="section-title">Pembebanan per GL dan WBS</h4><ul class="lst">' + Object.keys(r.gl).map(function (k) { var g = r.gl[k]; return '<li><span>' + (esc(g.g.filter(Boolean).join(' / ')) || 'GL dan WBS belum diisi') + '<div class="small muted">' + esc(g.k.join(', ')) + '</div></span><b>' + G.rp(g.v) + '</b></li>'; }).join('') + '</ul></div>' +
      '<div class="card card-pad"><h4 class="section-title">Konsumsi per fungsi</h4>' + (fs.length ? '<ul class="lst bar">' + fs.map(function (f) { return '<li><span>' + esc(f[0]) + G.meter(f[1] / mx, '', f[0] + ' ' + G.rp(f[1])) + '</span><b>' + G.rp(f[1]) + '</b></li>'; }).join('') + '</ul>' : '<p class="muted" style="margin:0">Belum ada konsumsi.</p>') + '</div></div>' :
      '<div class="card card-pad">' + G.empty('Belum ada tagihan ' + G.monthName(S.bln), 'Rekap terisi dari reservasi yang selesai.' + (ed ? ' Konsumsi rapat diambil dari Rapat Tatap Muka di tab Konsumsi rapat.' : '')) + '</div>' + G.mod.kontrak.tautan(kid, S.bln, 0)) +
      (ed ? '<div class="toolbar formfoot">' + G.btn('GL, WBS, management fee, dan volume kontrak', 'layanan.aturForm') + '</div>' : '') + G.mod.kontrak.grafik(kid, S.bln);
  }

  // ---------- Konsumsi ----------
  function hKonsumsi(l) {
    var ed = G.canEdit(), c = cek(l), ks = l.filter(function (x) { return x.kat === 'konsumsi'; }), pil = { harga: c.harga, lebih: c.lebih, beda: c.beda, tanpa: c.tanpa }[S.cek], sr = (pil || ks).filter(function (x) { return x.kat === 'konsumsi' && (!S.f || x.fungsi === S.f) && (!S.q || G.match(S.q, [x.keg, x.urai, x.fungsi])); }), fs = G.uniq(ks.map(function (x) { return x.fungsi; })).sort(), rows = [];
    G.uniq(sr.map(function (x) { return x.fungsi || ' '; })).sort().forEach(function (f) {
      var a = sr.filter(function (x) { return (x.fungsi || ' ') === f; }); rows.push({ grup: '<b>' + esc(f.trim() || 'Tanpa fungsi') + '</b><span>' + a.length + ' baris, ' + G.rp(jml(a)) + '</span>' });
      a.forEach(function (x) {
        var b = c.by[x.rsv + '|' + x.rb], p = pagu(paket(x)), t = [beda(x, b), x.rsv ? '' : 'tanpa reservasi'].filter(Boolean);
        rows.push({ c: ['<span class="nowrap">' + tglTxt(x) + '</span>', '<div>' + esc(x.keg) + (b && b.r.no ? '<div class="small muted">Reservasi ' + esc(b.r.no) + '</div>' : '') + '</div>', '<div>' + esc(x.urai) + (t.length ? '<div class="small kurang">' + esc(t.join(', ')) + '</div>' : '') + '</div>',
          ed ? kol(x, 'q', 'Jumlah') : G.nf(x.q) + ' ' + esc(x.s), ed ? kol(x, 'h', 'Harga satuan', p && x.h > p + .5 ? 'maksimal ' + G.nf(p) : '') : G.rp(x.h), G.rp(nl(x)), ed ? '<div class="fleet-acts">' + G.btn('Ubah', 'layanan.form', { cls: 'sm', id: x.id }) + '</div>' : ''] });
      });
    });
    var kw = atur().kuota || {}, vp = G.mod.rapat.KAT.map(function (k) { var a = ks.filter(function (x) { return paket(x) === k[0]; }), q = a.reduce(function (s, x) { return s + (+x.q || 0); }, 0); return { k: k, q: q, v: jml(a), w: kw[k[0]] || 0 }; }).filter(function (x) { return x.q || x.w; }), kos = c.harga.filter(function (x) { return x.kat === 'konsumsi'; }).length;
    return (c.belum.length ? '<div class="note kepala"><span>' + c.belum.length + ' paket Blanko dari Rapat Tatap Muka belum masuk tagihan bulan ini.</span>' + (ed ? G.btn('Ambil dari reservasi', 'layanan.ambil', { cls: 'sm primary' }) : '') + '</div>' : '') +
      (kos && ed ? '<div class="note warn kepala"><span>' + kos + ' baris belum ada harganya. Isi di kolom harga sesuai tagihan.</span></div>' : '') +
      (ks.length ? '<div class="toolbar filt"><input class="input grow" type="search" id="ly_q" value="' + esc(S.q) + '" placeholder="Cari kegiatan…" data-inp="layanan.cari" aria-label="Cari kegiatan">' + G.filt('ly_f', 'Semua fungsi', fs, S.f, 'layanan.fungsi') + G.filt('ly_c', 'Semua baris', [['harga', 'Belum ada harga'], ['lebih', 'Di atas harga maksimal'], ['beda', 'Beda dengan Blanko'], ['tanpa', 'Tanpa reservasi']], S.cek === 'belum' ? '' : S.cek, 'layanan.saring') + '</div>' : '') +
      G.table(['Tanggal', 'Kegiatan', 'Permintaan', '#Jumlah', '#Harga satuan', '#Nilai', ''], rows, ks.length ? 'Tidak ada baris yang cocok' : 'Belum ada konsumsi di bulan ini', sr.length ? [['<b>Jumlah</b>', '', '', '', '', '<b>' + G.rp(jml(sr)) + '</b>', '']] : null) +
      (c.belum.length ? '<details class="card set-sec"' + (S.cek === 'belum' ? ' open' : '') + '><summary><span class="set-t">Belum masuk tagihan (' + c.belum.length + ')</span><span class="set-chev" aria-hidden="true"></span></summary><div class="set-body"><ul class="lst">' + c.belum.map(function (x) { return '<li><span>' + esc(G.fmtShort(x.r.tgl) + ', ' + x.r.fungsi) + '<div class="small muted">' + esc(x.r.judul) + '</div></span><b>' + esc(G.mod.rapat.namaBlanko(x.b) + ' ' + G.nf(x.b.q)) + '</b></li>'; }).join('') + '</ul></div></details>' : '') +
      (ks.length ? '<div class="card card-pad"><h4 class="section-title">Volume dan harga per paket</h4>' + G.table(['Paket', '#Volume kontrak', '#Terpakai', 'Capaian', '#Harga rata-rata', '#Harga maksimal', '#Nilai'], vp.map(function (x) { var y = x.w ? x.q / x.w : NaN; return { c: ['<b>' + esc(x.k[0]) + '</b>', x.w ? G.nf(x.w) : '-', G.nf(x.q), x.w ? '<div>' + G.meter(y, y > 1 ? 'warn' : '') + '<div class="small ' + (y > 1 ? 'kurang' : 'muted') + '">' + G.pct(y, 0) + (y > 1 ? ', di atas volume kontrak' : '') + '</div></div>' : '-', x.q ? G.rp(x.v / x.q) : '-', pagu(x.k[0]) ? G.rp(pagu(x.k[0])) : '-', G.rp(x.v)] }; })) + '</div>' : '');
  }
  function kol(x, k, lb, ket) { return '<div class="kolq"><input class="input sm num' + (D.o[x.id + '|' + k] != null ? ' ubah' : '') + (k === 'h' && !x.h ? ' salah' : '') + '" inputmode="decimal" value="' + (x[k] ? G.nf(x[k]) : '') + '" data-chg="layanan.isi" data-id="' + esc(x.id) + '" data-k="' + k + '" aria-label="' + lb + ' ' + esc(x.urai + ', ' + x.keg) + '">' + (ket ? '<div class="small kurang">' + ket + '</div>' : '') + '</div>'; }

  // ---------- Biaya lain ----------
  function hLain(l) {
    var ed = G.canEdit(), a = l.filter(function (x) { return x.kat !== 'konsumsi'; }), rows = [], bt = semua().filter(function (x) { return x.batal && x.bln === S.bln; });
    KT.slice(1).forEach(function (k) { var b = a.filter(function (x) { return x.kat === k[0]; }); if (!b.length) return; rows.push({ grup: '<b>' + esc(k[1]) + '</b><span>' + G.rp(jml(b)) + '</span>' }); b.forEach(function (x) { rows.push({ c: ['<span class="nowrap">' + tglTxt(x) + '</span>', '<div>' + esc(x.urai) + (x.keg || x.res ? '<div class="small muted">' + esc([x.keg, x.res && x.ket].filter(Boolean).join('. ')) + '</div>' : '') + '</div>', G.nf(x.q) + ' ' + esc(x.s), x.h ? G.rp(x.h) : '<span class="kurang">belum diisi</span>', G.rp(nl(x)), ed ? '<div class="fleet-acts">' + (x.res ? G.btn('Ubah hasil', 'rsv.hasil', { cls: 'sm', id: x.res }) : G.btn('Ubah', 'layanan.form', { cls: 'sm', id: x.id })) + '</div>' : ''] }); }); });
    return G.table(['Tanggal', 'Uraian', '#Jumlah', '#Harga satuan', '#Nilai', ''], rows, 'Belum ada biaya lain di bulan ini', a.length ? [['<b>Jumlah</b>', '', '', '', '<b>' + G.rp(jml(a)) + '</b>', '']] : null) +
      (bt.length ? '<details class="card set-sec"><summary><span class="set-t">Dibatalkan (' + bt.length + ')</span><span class="set-chev" aria-hidden="true"></span></summary><div class="set-body"><ul class="lst">' + bt.map(function (x) { return '<li><span>' + esc(G.fmtShort(x.tgl) + ', ' + x.urai) + '<div class="small muted">' + esc(x.keg || '') + '</div></span><span><b>' + G.rp(nl(x)) + '</b> ' + (ed ? G.btn('Pulihkan', 'layanan.batal', { cls: 'sm', id: x.id }) : '') + '</span></li>'; }).join('') + '</ul></div></details>' : '');
  }
  function form(x) {
    var b = !x, ks = x ? x.kat === 'konsumsi' : S.tab === 'konsumsi'; x = x || { kat: ks ? 'konsumsi' : 'pantry', tgl: S.bln === G.today().slice(0, 7) ? G.today() : S.bln + '-01', q: 1, s: ks ? 'Box' : '', h: 0 };
    var pk = []; G.mod.rapat.KAT.forEach(function (k) { pk.push(k[0]); if (!/^Paket Buah/.test(k[0])) ['Pagi', 'Siang', 'Sore', 'Malam'].forEach(function (w) { pk.push(k[0] + ' ' + w); }); });
    G.drawer(b ? 'Tambah tagihan' : x.urai, 'Periode ' + G.monthName(S.bln), '<form data-sub="layanan.simpan" data-id="' + esc(x.id || '') + '"><div class="fleet-form">' + G.fld('Komponen', G.sel('y_kat', KT, x.kat), 'wide') + G.fld('Tanggal', G.inp('y_tgl', x.tgl, { type: 'date', attr: 'required' })) + G.fld('Sampai tanggal', G.inp('y_tgl2', x.tgl2, { type: 'date' })) + G.fld('Uraian', G.inp('y_urai', x.urai, { list: 'y_dl', attr: 'required' }), 'wide', 'Untuk konsumsi pilih paketnya') + G.fld('Kegiatan', G.inp('y_keg', x.keg), 'wide') + G.fld('Fungsi', G.sel('y_f', [['', '-']].concat(G.fungsiList()), x.fungsi)) + G.fld('Satuan', G.inp('y_s', x.s)) + G.fld('Jumlah', G.inp('y_q', x.q ? G.nf(x.q) : '', { mode: 'decimal' })) + G.fld('Harga satuan', G.inp('y_h', x.h ? G.nf(x.h) : '', { mode: 'decimal', ph: '18.000 atau 18rb' })) + G.fld('Keterangan', G.inp('y_ket', x.ket), 'wide') +
      '<datalist id="y_dl">' + G.uniq(pk.concat(semua().filter(function (z) { return z.kat !== 'konsumsi'; }).map(function (z) { return z.urai; }))).map(function (s) { return '<option value="' + esc(s) + '">'; }).join('') + '</datalist><div class="fleet-actions"><button class="btn primary" type="submit">Simpan</button>' + (b ? '' : G.btn('Batalkan baris ini', 'layanan.batal', { cls: 'danger', id: x.id })) + '</div></div></form>');
  }

  function info() { var k = G.mod.kontrak.satu(atur().k) || {}; return [['Pekerjaan', k.judul || 'Pelayanan General Service'], ['Perusahaan', k.vendor || '-'], ['Nomor kontrak', k.no || '-'], ['Periode', G.monthName(S.bln)]]; }
  function perF(l) { var ks = l.filter(function (x) { return x.kat === 'konsumsi'; }); return G.uniq(ks.map(function (x) { return x.fungsi || '-'; })).sort().map(function (f) { return [f, ks.filter(function (x) { return (x.fungsi || '-') === f; })]; }); }

  G.mod.layanan = {
    tab: function (el) { if (D.tahan()) return; S.tab = el.getAttribute('data-v'); S.cek = ''; G.render(); }, bln: function (el) { if (D.tahan()) return; S.bln = el.getAttribute('data-v'); S.cek = ''; G.render(); }, buka: function (el) { S.tab = el.getAttribute('data-id') === 'konsumsi' ? 'konsumsi' : 'lain'; S.cek = ''; G.render(); },
    cek: function (el) { S.cek = el.getAttribute('data-v'); S.f = S.q = ''; S.tab = S.cek === 'harga' && !isi().some(function (x) { return x.kat === 'konsumsi' && !(x.h > 0); }) ? 'lain' : 'konsumsi'; root.scrollTo(0, 0); G.render(); },
    cari: function (el) { S.q = el.value; G.renderKeep(el); }, fungsi: function (el) { S.f = el.value; G.renderKeep(); }, saring: function (el) { S.cek = el.value; G.renderKeep(); },
    form: function (el) { if (!D.tahan()) form(xb(el.getAttribute('data-id'))); },
    isi: function (el) {
      var id = el.getAttribute('data-id'), k = el.getAttribute('data-k'), n = G.angka(el.value), a = xb(id); el.classList.toggle('salah', isNaN(n) || n < 0); if (isNaN(n) || n < 0) return G.toast('Angka tidak terbaca. Contoh: 18.000 atau 18rb', true);
      if (n === (a[k] || 0)) D.lepas(id + '|' + k); else D.isi(id + '|' + k, n); G.renderKeep();
    },
    batalDraf: function () { D.kosong(); G.renderKeep(); },
    simpanDraf: async function () { var o = Object.assign({}, D.o), ch = {}; ch[berkas(S.bln)] = function (l) { return l.map(function (x) { var q = o[x.id + '|q'], h = o[x.id + '|h']; return q == null && h == null ? x : G.cap(Object.assign({}, x, q == null ? {} : { q: q }, h == null ? {} : { h: h })); }); }; if (await tulis(ch, 'Tagihan ' + G.monthName(S.bln) + ' tersimpan', true)) { D.kosong(); G.renderKeep(); } },
    // Harga paket dihitung dari harga pesanan riil bila reservasinya sudah mencatat harga
    ambil: async function () {
      if (D.tahan()) return; var a = cek(isi()).belum, ch = {};
      if (!(await G.ask('Ambil ' + a.length + ' paket dari reservasi?', '<p>Tanggal, kegiatan, fungsi, dan jumlah diambil dari Blanko ' + G.monthName(S.bln) + '. Harga tetap paketnya terisi bila pesanan riilnya sudah ada harga satuannya. Sisanya diisi sesuai tagihan.</p>', 'Ambil'))) return;
      ch[berkas(S.bln)] = function (l) {
        var ada = {}; l.forEach(function (x) { if (x.rsv) ada[x.rsv + '|' + x.rb] = 1; });
        return l.concat(a.filter(function (x) { return !ada[x.k]; }).map(function (x) { var hrg = G.mod.rapat.banding(x.r); return G.cap({ id: G.uid('Y'), bln: S.bln, kat: 'konsumsi', tgl: x.r.tgl, tgl2: x.r.tgl2 || '', keg: x.r.judul, urai: G.mod.rapat.namaBlanko(x.b), fungsi: x.r.fungsi, q: +x.b.q, s: x.b.s, h: hrg ? pagu(x.b.k) : 0, rsv: x.r.id, rb: x.i, ket: '' }); }));
      };
      S.cek = ''; return tulis(ch, a.length + ' paket masuk tagihan ' + G.monthName(S.bln));
    },
    simpan: function (el) {
      var id = el.getAttribute('data-id'), o = { kat: G.val('y_kat'), tgl: G.val('y_tgl'), tgl2: G.val('y_tgl2'), urai: G.val('y_urai'), keg: G.val('y_keg'), fungsi: G.val('y_f'), s: G.val('y_s'), q: G.angka(G.val('y_q')), h: G.angka(G.val('y_h')), ket: G.val('y_ket') }, ch = {};
      if (isNaN(o.q) || isNaN(o.h)) return G.toast('Angka tidak terbaca. Contoh: 18.000 atau 18rb', true); if (!o.q) return G.toast('Isi jumlahnya', true); if (o.tgl2 && o.tgl2 < o.tgl) return G.toast('Tanggal akhir lebih awal dari tanggal mulai', true);
      if (id) return tulis(ganti(id, o), 'Tagihan tersimpan'); ch[berkas(S.bln)] = function (l) { return l.concat([G.cap(Object.assign({ id: G.uid('Y'), bln: S.bln }, o))]); }; return tulis(ch, 'Tagihan tersimpan');
    },
    batal: async function (el) { var id = el.getAttribute('data-id'), a = xb(id); if (!a.batal && !(await G.ask('Batalkan baris ini?', esc(a.urai) + ' sebesar ' + G.rp(nl(a)) + ' tidak dihitung lagi. Bisa dipulihkan dari tab Biaya lain.', 'Batalkan baris', true))) return; return tulis(ganti(id, { batal: !a.batal }), a.batal ? 'Baris dipulihkan' : 'Baris dibatalkan'); },
    aturForm: function () {
      var a = atur(), kw = a.kuota || {}, t = a.ttd || {};
      G.drawer('Pengaturan Layanan Service', G.monthName(S.bln), '<form data-sub="layanan.aturSimpan"><div class="fleet-form">' + G.fld('Kontrak', G.sel('a_k', [['', 'Pilih kontrak…']].concat((DB.peek('kontrak') || []).map(function (k) { return [k.id, k.nama]; })), a.k), 'wide') + G.fld('Management fee (%)', G.inp('a_fee', a.fee ? G.nf(a.fee) : '', { mode: 'decimal' }), 'wide', 'Dihitung dari semua komponen selain mobilisasi') +
        KT.concat([['fee', 'Management fee']]).map(function (k) { return G.fld('GL ' + k[1], G.inp('a_g_' + k[0], glw(k[0])[0])) + G.fld('WBS', G.inp('a_w_' + k[0], glw(k[0])[1])); }).join('') + '<h4 class="section-title wide" style="margin:6px 0 0">Volume konsumsi kontrak per bulan</h4>' + G.mod.rapat.KAT.map(function (k, i) { return G.fld(k[0], G.inp('a_q_' + i, kw[k[0]] ? G.nf(kw[k[0]]) : '', { mode: 'decimal' })); }).join('') +
        '<h4 class="section-title wide" style="margin:6px 0 0">Penanda tangan laporan</h4>' + G.fld('Pengawas', G.inp('a_was', t.was)) + G.fld('Jabatan', G.inp('a_jab', t.jab)) + G.masaAtur('layanan', S.bln) + '<div class="fleet-actions"><button class="btn primary" type="submit">Simpan</button></div></div></form>', true);
    },
    aturSimpan: function () {
      var o = { k: G.val('a_k'), fee: G.angka(G.val('a_fee')), gl: {}, kuota: {}, ttd: { was: G.val('a_was'), jab: G.val('a_jab') } }, salah = isNaN(o.fee); KT.concat([['fee']]).forEach(function (k) { o.gl[k[0]] = [G.val('a_g_' + k[0]), G.val('a_w_' + k[0])]; }); G.mod.rapat.KAT.forEach(function (k, i) { o.kuota[k[0]] = G.angkaDari('a_q_' + i, (atur().kuota || {})[k[0]]); if (isNaN(o.kuota[k[0]])) salah = true; });
      if (salah) return G.toast('Angka tidak terbaca. Contoh: 5 atau 800', true); return tulis({ master: G.simpanAtur('layanan', S.bln, o, G.val('a_lama')) }, 'Pengaturan Layanan Service tersimpan');
    },
    pdf: function () {
      var l = isi(), r = rekap(l), k = G.mod.kontrak.satu(atur().k) || {}, t = atur().ttd || {}, ttd = [[k.vendor || 'Pelaksana', '', k.dir, k.dir ? 'Direktur' : ''], ['Pengawas', '', t.was, t.jab]];
      if (S.tab === 'konsumsi') return G.pdfTabel({ file: 'Rekap Konsumsi ' + S.bln, judul: ['REKAP PENYEDIAAN KONSUMSI'], info: info(), kolom: [['No', 24, 'c'], ['Tanggal', 74], ['Rincian kegiatan', 260], ['Permintaan', 130], ['Jumlah', 44, 'r'], ['Satuan', 44, 'c'], ['Harga satuan (Rp)', 76, 'r'], ['Nominal (Rp)', 88, 'r']], baris: perF(l).reduce(function (a, f) { return a.concat([['Fungsi ' + f[0] + ', ' + G.rp(jml(f[1]))]], f[1].map(function (x, i) { return [i + 1, tglTxt(x), x.keg, x.urai, G.nf(x.q), x.s, G.nf(x.h), G.nf(nl(x))]; })); }, []), total: [['Total konsumsi', G.nf(r.k.konsumsi.v), 7]], ttd: ttd });
      return G.pdfTabel({ file: 'Rekap Tagihan Layanan Service ' + S.bln, judul: ['REKAP TAGIHAN PELAYANAN GENERAL SERVICE'], info: info(), kolom: [['No', 26, 'c'], ['Komponen biaya', 300], ['GL account', 100, 'c'], ['WBS', 130, 'c'], ['Jumlah (Rp)', 130, 'r']], baris: KT.filter(function (x) { return r.k[x[0]].n; }).map(function (x, i) { return [i + 1, x[1], glw(x[0])[0], glw(x[0])[1], G.nf(r.k[x[0]].v)]; }).concat([['', 'Management fee ' + G.nf(fee()) + '%', glw('fee')[0], glw('fee')[1], G.nf(r.fee)], ['Pembebanan per GL dan WBS']], Object.keys(r.gl).map(function (g) { return ['', r.gl[g].k.join(', '), r.gl[g].g[0], r.gl[g].g[1], G.nf(r.gl[g].v)]; })), total: [['Jumlah tanpa PPN', G.nf(r.tot), 4]], ttd: ttd });
    },
    excel: function () {
      var l = isi(), r = rekap(l), nf = '#,##0', c = cek(l), n = 0;
      return G.excel('Layanan Service ' + S.bln, [{ nama: 'Rekap', judul: 'REKAP TAGIHAN PELAYANAN GENERAL SERVICE', info: info(), kolom: [['No', 6], ['Komponen biaya', 40], ['GL account', 16], ['WBS', 18], ['Baris', 8], ['Jumlah', 20, nf]], baris: KT.filter(function (x) { return r.k[x[0]].n; }).map(function (x, i) { return [i + 1, x[1], glw(x[0])[0], glw(x[0])[1], r.k[x[0]].n, r.k[x[0]].v]; }).concat([['', 'Management fee ' + G.nf(fee()) + '%', glw('fee')[0], glw('fee')[1], '', r.fee]]), total: ['', 'Jumlah tanpa PPN', '', '', '', r.tot] },
        { nama: 'Per GL dan WBS', judul: 'PEMBEBANAN PER GL DAN WBS', kolom: [['GL account', 16], ['WBS', 18], ['Komponen', 60], ['Jumlah', 20, nf]], baris: Object.keys(r.gl).map(function (g) { return [r.gl[g].g[0], r.gl[g].g[1], r.gl[g].k.join(', '), r.gl[g].v]; }), total: ['', '', 'Jumlah', r.tot] },
        { nama: 'Konsumsi', judul: 'REKAP PENYEDIAAN KONSUMSI ' + G.monthName(S.bln).toUpperCase(), kolom: [['No', 6], ['Tanggal', 13], ['Rincian kegiatan', 60], ['Fungsi', 12], ['Permintaan', 28], ['Jumlah', 10, nf], ['Satuan', 9], ['Harga satuan', 15, nf], ['Nominal', 17, nf], ['Reservasi', 11], ['Jumlah Blanko', 10, nf]], baris: perF(l).reduce(function (a, f) { return a.concat(f[1].map(function (x) { var b = c.by[x.rsv + '|' + x.rb]; return [++n, G.tglX(x.tgl), x.keg, x.fungsi || '', x.urai, x.q, x.s, x.h, nl(x), b ? b.r.no || '' : '', b ? +b.b.q : '']; })); }, []), total: ['', '', 'Jumlah', '', '', '', '', '', r.k.konsumsi.v, '', ''] },
        { nama: 'Biaya lain', judul: 'BIAYA LAIN ' + G.monthName(S.bln).toUpperCase(), kolom: [['Komponen', 28], ['Tanggal', 13], ['Uraian', 46], ['Kegiatan', 46], ['Jumlah', 10, nf], ['Satuan', 9], ['Harga satuan', 15, nf], ['Nilai', 17, nf], ['Keterangan', 30]], baris: l.filter(function (x) { return x.kat !== 'konsumsi'; }).map(function (x) { return [(KT.filter(function (k) { return k[0] === x.kat; })[0] || ['', ''])[1], G.tglX(x.tgl), x.urai, x.keg || '', x.q, x.s, x.h, nl(x), x.ket || '']; }) }]);
    }
  };
})(typeof self !== 'undefined' ? self : this);
