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
  function satuan(k) { return (KAT.filter(function (x) { return x[0] === k; })[0] || ['', 'Paket'])[1]; }
  function th(t) { return 'rapat-' + t.slice(0, 4); }
  // File tempat data tersimpan. Data lama tanpa tanggal rapat tetap berada di file tahun yang sedang dibuka.
  function fileOf(r) { return r.tgl ? th(r.tgl) : R.th; }
  function semua(t) { return DB.peek(t || R.th) || []; }
  function namaBlanko(b) { return b.k + (b.w ? ' ' + b.w : ''); }
  function menit(s) { var p = String(s).split(':'); return +p[0] * 60 + +p[1]; }
  function durasi(r) { if (!r.jam1 || !r.jam2) return 0; var m = menit(r.jam2) - menit(r.jam1); return (m < 0 ? m + 1440 : m) / 60; }
  function txtRiil(r) { return r.riil.map(function (x) { return x.n + ' ' + G.nf(x.q) + ' ' + x.s; }).join(', '); }
  function txtBlanko(r) { return r.blanko.map(function (b) { return namaBlanko(b) + ' ' + G.nf(b.q) + ' ' + b.s; }).join(', '); }

  // Konversi: jumlah riil x faktor menu, dibulatkan ke atas, digabung per paket + waktu.
  function konversi(riil) {
    var o = {}, urut = [], sisa = [];
    riil.forEach(function (x) {
      if (!x.n || !x.q) return;
      var m = menuOf(x.n), cocok = m && m.ke && +m.f > 0 && (!m.s || !x.s || m.s.toLowerCase() === x.s.toLowerCase());
      if (!cocok) { sisa.push(x); return; }
      var w = /^Paket Buah/.test(m.ke) ? '' : x.w || '', k = m.ke + '|' + w;
      if (!o[k]) { o[k] = { k: m.ke, w: w, q: 0, s: satuan(m.ke) }; urut.push(k); }
      o[k].q += x.q * m.f;
    });
    return { blanko: urut.map(function (k) { o[k].q = Math.ceil(o[k].q - 1e-9); return o[k]; }), sisa: sisa };
  }

  // Ketentuan SE rapat tatap muka: hanya mengingatkan, tidak memblokir.
  function aturan(f) {
    var w = [], ok = [], h = f.tgl && f.tglMinta ? G.diffDays(f.tglMinta, f.tgl) : null, d = durasi(f);
    if (h !== null) { if (h < 0) w.push('Tanggal rapat lebih dulu dari tanggal permintaan.'); else if (h < 2) w.push('Permintaan H-' + h + '. Batas mendesak di SE adalah H-2.'); else if (h < 5) w.push('Permintaan H-' + h + '. Normalnya H-5.'); else ok.push('Permintaan H-' + h + ', sesuai SE.'); }
    var ringan = f.blanko.some(function (b) { return /Snack|Buah/.test(b.k) && b.q; }), utama = f.blanko.some(function (b) { return /Makan/.test(b.k) && b.q; });
    if (d) {
      var a = menit(f.jam1) / 60, z = a + d;
      if (d < 3) { if (ringan || utama) w.push('Durasi ' + G.nf(d) + ' jam. SE tidak menyediakan konsumsi untuk rapat di bawah 3 jam.'); }
      else if (d >= 7) ok.push('Durasi ' + G.nf(d) + ' jam: makanan ringan dan makanan utama.');
      else if (a >= 9.5 && z <= 14) { ok.push('Durasi ' + G.nf(d) + ' jam di jam makan siang: makanan utama.'); }
      else { ok.push('Durasi ' + G.nf(d) + ' jam: makanan ringan.'); if (utama && !(a <= 12 && z >= 12.5)) w.push('Jam rapat ini hanya mendapat makanan ringan menurut SE.'); }
    }
    return (w.length ? '<div class="note warn"><ul>' + w.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>' : '') + (ok.length ? '<div class="note ok"><ul>' + ok.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>' : '') || '<p class="muted small" style="margin:0">Isi tanggal dan jam rapat untuk memeriksa ketentuan SE.</p>';
  }

  // ---------- Form ----------
  function baru() { var s = set(); return { tglMinta: G.today(), tgl: '', tgl2: '', jam1: '', jam2: '', fungsi: '', pemohon: '', manual: false, jabatan: '', dari: '', kepada: s.kepada || '', perihal: s.perihal || '', judul: '', peserta: '', ruang: s.ruang || '', layout: s.layout || 'Round Table', infocus: false, vip: false, lain: '', cc: s.cc || '', gl: s.gl || '', wbs: '', kota: s.kota || 'Rantau', catatan: '', nomorKons: '', riil: [{ g: 'Makan', n: '', q: '', s: '', w: '' }], blanko: [], auto: true, setuju: { nama: '', jab: '' }, proses: Object.assign({}, s.proses) }; }
  function baca() {
    var f = R.f;
    ['tglMinta', 'tgl', 'tgl2', 'jam1', 'jam2', 'jabatan', 'dari', 'judul', 'peserta', 'ruang', 'layout', 'infocus', 'vip', 'lain', 'cc', 'gl', 'wbs', 'catatan', 'nomorKons', 'kepada', 'perihal'].forEach(function (k) { if ($('#r_' + k)) f[k] = G.val('r_' + k); });
    if (f.manual && $('#r_pemohonm')) f.pemohon = G.val('r_pemohonm');
    if ($('#r_setuju')) f.setuju = { nama: G.val('r_setuju'), jab: G.val('r_setujuj') };
    if ($('#r_proses')) f.proses = { nama: G.val('r_proses'), jab: G.val('r_prosesj') };
    G.$$('[data-ri]').forEach(function (tr) { var x = f.riil[+tr.getAttribute('data-ri')]; if (!x) return; G.$$('[data-k]', tr).forEach(function (e) { var k = e.getAttribute('data-k'); x[k] = k === 'q' ? +e.value || '' : e.value.trim(); }); });
    G.$$('[data-bi]').forEach(function (tr) { var x = f.blanko[+tr.getAttribute('data-bi')]; if (!x) return; G.$$('[data-k]', tr).forEach(function (e) { var k = e.getAttribute('data-k'); x[k] = k === 'q' ? +e.value || '' : e.value; }); x.s = satuan(x.k); });
    if (f.auto) f.blanko = konversi(f.riil).blanko;
    return f;
  }
  function cellSel(k, opts, cur, chg, label) { return '<select class="select sm" data-k="' + k + '" data-chg="' + chg + '" aria-label="' + label + '">' + G.opts(opts, cur) + '</select>'; }
  function tabelRiil(f) {
    var ed = ['Makan', 'Minum', 'Perlengkapan'];
    return '<div id="rRiil">' + f.riil.map(function (x, i) {
      return '<div class="item-row" data-ri="' + i + '">' + cellSel('g', ed, x.g, 'rapat.riil', 'Jenis') + '<input class="input sm" data-k="n" data-chg="rapat.riilNama" list="ml_' + x.g + '" value="' + esc(x.n) + '" placeholder="Nama pesanan" aria-label="Nama pesanan" autocomplete="off">' +
        cellSel('w', WAKTU.map(function (w) { return [w, w || 'Waktu']; }), x.w, 'rapat.riil', 'Waktu') + '<input class="input sm num" data-k="q" data-chg="rapat.riil" type="number" min="0" inputmode="numeric" value="' + esc(x.q) + '" placeholder="Qty" aria-label="Jumlah"><input class="input sm sat" data-k="s" data-chg="rapat.riil" value="' + esc(x.s) + '" placeholder="Satuan" aria-label="Satuan" autocomplete="off">' +
        '<button type="button" class="icon-btn" data-act="rapat.riilHapus" data-v="' + i + '" aria-label="Hapus baris">×</button></div>';
    }).join('') + ed.map(function (g) { return '<datalist id="ml_' + g + '">' + menu().filter(function (m) { return m.g === g; }).map(function (m) { return '<option value="' + esc(m.n) + '">'; }).join('') + '</datalist>'; }).join('') + G.btn('Tambah pesanan', 'rapat.riilTambah', { cls: 'sm' }) + '</div>';
  }
  function tabelBlanko(f) {
    var sisa = konversi(f.riil).sisa;
    return '<div id="rBlanko">' + (f.blanko.length ? f.blanko.map(function (b, i) {
      return '<div class="item-row bl" data-bi="' + i + '">' + cellSel('k', KAT.map(function (k) { return k[0]; }), b.k, 'rapat.blk', 'Paket') + cellSel('w', WAKTU.map(function (w) { return [w, w || 'Waktu']; }), b.w, 'rapat.blk', 'Waktu') + '<input class="input sm num" data-k="q" data-chg="rapat.blk" type="number" min="0" inputmode="numeric" value="' + esc(b.q) + '" aria-label="Jumlah"><span class="muted small sat">' + esc(b.s) + '</span><button type="button" class="icon-btn" data-act="rapat.blkHapus" data-v="' + i + '" aria-label="Hapus baris">×</button></div>';
    }).join('') : '<p class="muted small">Terisi otomatis setelah pesanan riil diisi.</p>') +
      (sisa.length ? '<div class="note warn small">Belum ikut dikonversi: ' + esc(sisa.map(function (x) { return x.n + ' ' + G.nf(x.q) + ' ' + x.s; }).join(', ')) + '. Tambahkan ke paket di atas bila perlu, atau atur faktornya di Pengaturan.</div>' : '') +
      '<div class="toolbar">' + G.btn('Tambah paket', 'rapat.blkTambah', { cls: 'sm' }) + (f.auto ? '<span class="small muted">Dihitung otomatis</span>' : G.btn('Hitung ulang otomatis', 'rapat.auto', { cls: 'sm' }) + '<span class="small muted">Sudah diubah manual</span>') + '</div></div>';
  }
  function form() {
    var f = R.f;
    return '<form id="rapatForm" data-sub="rapat.simpan"><div class="card card-pad"><h4 class="section-title">' + (R.edit ? 'Ubah reservasi ' + (f.no ? 'No. ' + f.no : '') : 'Permohonan') + '</h4><div class="fleet-form">' +
      G.fld('Tanggal permintaan', G.inp('r_tglMinta', f.tglMinta, { type: 'date', chg: 'rapat.ubah', attr: 'required' })) + G.fld('Fungsi pemohon', G.sel('r_fungsi', [['', 'Pilih fungsi…']].concat(G.fungsiList([f.fungsi])), f.fungsi, 'rapat.fungsi')) +
      G.fld('Diajukan oleh', f.manual ? '<span class="combo">' + G.inp('r_pemohonm', f.pemohon, { ph: 'Ketik nama', chg: 'rapat.ubah' }) + G.btn('Pilih dari daftar', 'rapat.daftar', { cls: 'sm' }) + '</span>' : G.sel('r_pemohon', G.userOpts(f.fungsi), f.pemohon, 'rapat.pemohon')) +
      G.fld('Jabatan', G.inp('r_jabatan', f.jabatan, { chg: 'rapat.jabatan' })) +
      G.fld('Judul kegiatan', G.inp('r_judul', f.judul, { attr: 'required', chg: 'rapat.ubah' }), 'wide') +
      G.fld('Tanggal rapat', G.inp('r_tgl', f.tgl, { type: 'date', chg: 'rapat.ubah', attr: 'required' })) + G.fld('Sampai tanggal', G.inp('r_tgl2', f.tgl2, { type: 'date', chg: 'rapat.ubah' }), '', 'Kosongkan bila satu hari') +
      G.fld('Jam mulai', G.inp('r_jam1', f.jam1, { type: 'time', chg: 'rapat.ubah' })) + G.fld('Jam selesai', G.inp('r_jam2', f.jam2, { type: 'time', chg: 'rapat.ubah' })) +
      G.fld('Jumlah peserta', G.inp('r_peserta', f.peserta, { attr: 'required', chg: 'rapat.ubah', ph: 'Mis. 25' })) + G.fld('Ruang rapat', G.inp('r_ruang', f.ruang, { chg: 'rapat.ubah' })) +
      G.fld('Layout ruangan', G.sel('r_layout', ['U-Shape', 'Round Table', 'Class Room'], f.layout, 'rapat.ubah')) +
      '<div class="fleet-fld"><span>Fasilitas tambahan</span><div class="cekrow"><label class="cekbox"><input type="checkbox" id="r_infocus" data-chg="rapat.ubah"' + (f.infocus ? ' checked' : '') + '> Infocus &amp; Screen</label><label class="cekbox"><input type="checkbox" id="r_vip" data-chg="rapat.ubah"' + (f.vip ? ' checked' : '') + '> VIP Arrangement</label></div></div>' +
      G.fld('Fasilitas lainnya', G.inp('r_lain', f.lain, { chg: 'rapat.ubah' }), 'wide') + '</div></div>' +
      '<div class="card card-pad"><h4 class="section-title">Pesanan riil</h4><p class="muted small ket">Tulis yang benar-benar dipesan, misalnya Dimsum 30 Pack.</p>' + tabelRiil(f) + '</div>' +
      '<div class="card card-pad"><h4 class="section-title">Blanko (hasil konversi)</h4><p class="muted small ket">Ini yang tercetak di Form Permohonan.</p>' + tabelBlanko(f) + '</div>' +
      '<details class="card set-sec"' + (R.buka ? ' open' : '') + '><summary><span class="set-t">Pembebanan dan tanda tangan</span><span class="set-chev" aria-hidden="true"></span></summary><div class="set-body"><div class="fleet-form">' +
      G.fld('Kepada', G.inp('r_kepada', f.kepada), 'wide') + G.fld('Dari', G.inp('r_dari', f.dari)) + G.fld('Perihal', G.inp('r_perihal', f.perihal)) +
      G.fld('Cost Center', G.inp('r_cc', f.cc)) + G.fld('G/L Account', G.inp('r_gl', f.gl)) + G.fld('WBS / Internal Order', G.inp('r_wbs', f.wbs)) + G.fld('Nomor form konsumsi', G.inp('r_nomorKons', f.nomorKons), '', 'Angka di depan /' + esc(set().kode || 'PHR60520')) +
      G.fld('Disetujui oleh (opsional)', G.inp('r_setuju', f.setuju && f.setuju.nama)) + G.fld('Jabatan penyetuju', G.inp('r_setujuj', f.setuju && f.setuju.jab)) +
      G.fld('Diproses oleh', G.inp('r_proses', f.proses && f.proses.nama)) + G.fld('Jabatan pemroses', G.inp('r_prosesj', f.proses && f.proses.jab)) + G.fld('Catatan', G.inp('r_catatan', f.catatan), 'wide') + '</div></div></details>' +
      '<div class="toolbar formfoot"><button class="btn primary" type="submit">' + (R.edit ? 'Simpan perubahan' : 'Simpan reservasi') + '</button>' + G.btn(R.edit ? 'Batal ubah' : 'Kosongkan', 'rapat.kosong', { cls: 'ghost' }) + '</div></form>';
  }
  function samping() {
    var hari = G.today(), l = semua(th(hari)).filter(function (r) { return r.status !== 'Batal' && r.tgl >= hari; }).sort(function (a, b) { return a.tgl.localeCompare(b.tgl); });
    return '<div class="card card-pad"><h4 class="section-title">Ketentuan SE</h4><div id="rAturan">' + aturan(R.f) + '</div></div>' +
      '<div class="card card-pad"><h4 class="section-title">Rapat mendatang (' + l.length + ')</h4>' + (l.length ? '<div class="fleet-day">' + l.slice(0, 12).map(function (r) { return '<button type="button" class="fleet-day-row rowbtn" data-act="rapat.buka" data-id="' + esc(r.id) + '"><span><b>' + esc(r.judul) + '</b><br><span class="small muted">' + esc(r.pemohon + ' · ' + r.peserta + ' orang') + '</span></span><span class="small nowrap">' + esc(G.fmtShort(r.tgl)) + '</span></button>'; }).join('') + '</div>' : '<p class="muted small" style="margin:0">Belum ada reservasi untuk hari ini dan seterusnya.</p>') + '</div>';
  }
  async function view(v) {
    await DB.get(th(G.today())); R.f = R.f || baru();
    v.innerHTML = '<div class="fleet-grid">' + (G.canEdit() ? form() : '') + '<div class="fleet-side lekat">' + samping() + '</div></div>';
  }
  function segar(bagian) {
    var f = R.f;
    if (bagian === 'form') { var e = $('#rapatForm'); if (e) { var d = $('details.set-sec', e); R.buka = d && d.open; e.outerHTML = form(); } }
    if (bagian === 'riil') $('#rRiil').outerHTML = tabelRiil(f);
    if ($('#rBlanko')) $('#rBlanko').outerHTML = tabelBlanko(f);
    if ($('#rAturan')) $('#rAturan').innerHTML = aturan(f);
  }
  function isiPemohon(f, nama) {
    var p = G.orang(nama), s = set(); f.pemohon = nama; if (!p) return;
    f.jabatan = p.jabatan; f.dari = p.jabatan;
    // Pemroses tidak boleh orang yang sama dengan pemohon
    if (s.proses && nama === s.proses.nama && s.proses2) f.proses = Object.assign({}, s.proses2); else if (s.proses2 && f.proses.nama === s.proses2.nama) f.proses = Object.assign({}, s.proses);
  }

  async function simpan() {
    var f = baca(), riil = f.riil.filter(function (x) { return x.n && x.q; }), bl = f.blanko.filter(function (x) { return x.k && x.q; });
    if (!f.fungsi || !f.pemohon) return G.toast('Pilih fungsi dan nama pemohon', true);
    if (!f.judul || !f.tgl || !f.peserta) return G.toast('Lengkapi judul, tanggal rapat, dan jumlah peserta', true);
    if (f.tgl2 && f.tgl2 < f.tgl) return G.toast('Sampai tanggal tidak boleh sebelum tanggal rapat', true);
    if (f.riil.some(function (x) { return !x.n !== !x.q; })) return G.toast('Ada pesanan yang nama atau jumlahnya masih kosong', true);
    if (!riil.length && !bl.length && !(await G.ask('Tanpa konsumsi?', 'Reservasi ini belum berisi pesanan makan atau minum.', 'Tetap simpan'))) return;
    var lama = R.edit ? cari(R.edit) : null, id = R.edit || G.uid('R'), rec = {}, hasil = null, ch = {};
    ['tglMinta', 'tgl', 'tgl2', 'jam1', 'jam2', 'fungsi', 'pemohon', 'jabatan', 'dari', 'kepada', 'perihal', 'judul', 'peserta', 'ruang', 'layout', 'infocus', 'vip', 'lain', 'cc', 'gl', 'wbs', 'kota', 'catatan', 'nomorKons', 'setuju', 'proses', 'auto'].forEach(function (k) { rec[k] = f[k]; });
    rec.dari = rec.dari || rec.jabatan; rec.riil = riil; rec.blanko = bl;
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
  function cari(id) { var o = null; [R.th, th(G.today())].forEach(function (t) { if (!o && t) o = semua(t).filter(function (r) { return r.id === id; })[0]; }); return o; }
  function buka(r) {
    function kv(k, v) { return '<dt>' + k + '</dt><dd>' + (esc(v) || '-') + '</dd>'; }
    function lst(a, kosong) { return a.length ? '<ul class="lst">' + a.map(function (x) { return '<li><span>' + esc(x[0]) + '</span><b>' + esc(x[1]) + '</b></li>'; }).join('') + '</ul>' : '<p class="muted small" style="margin:0">' + kosong + '</p>'; }
    var ed = G.canEdit(), sisa = r.sumber ? [] : konversi(r.riil).sisa;
    G.drawer(r.judul, (r.no ? 'Reservasi No. ' + r.no : 'Belum bernomor') + ' ' + G.badge(r.status, stCls(r.status)),
      '<div class="toolbar">' + G.btn('PDF Form Permohonan', 'rapat.pdf1', { cls: 'primary', id: r.id, dis: !r.blanko.length }) + G.btn('PDF Permintaan Konsumsi', 'rapat.pdf2', { cls: 'primary', id: r.id, dis: !r.riil.length }) + '</div>' +
      '<dl class="kv2">' + kv('Tanggal permintaan', G.fmtDate(r.tglMinta)) + kv('Tanggal rapat', r.tgl ? G.fmtHari(r.tgl) + (r.tgl2 ? ' sampai ' + G.fmtDate(r.tgl2) : '') : '') + kv('Jam', r.jam1 ? r.jam1.replace(':', '.') + (r.jam2 ? ' - ' + r.jam2.replace(':', '.') : '') + ' WIB' : '') + kv('Pemohon', r.pemohon + ', ' + r.jabatan) + kv('Fungsi', r.fungsi) + kv('Peserta', r.peserta) + kv('Ruang dan layout', r.ruang + ', ' + r.layout) + kv('Diproses oleh', r.proses ? r.proses.nama : '') + (r.catatan ? kv('Catatan', r.catatan) : '') + (r.info ? kv('Info data', r.info) : '') + '</dl>' +
      '<div class="dua"><div><h4 class="section-title">Pesanan riil</h4>' + lst(r.riil.map(function (x) { return [x.n + (x.ket ? ' ' + x.ket : '') + (x.w ? ' (' + x.w + ')' : ''), G.nf(x.q) + ' ' + x.s]; }), 'Belum ada data riil.') + '</div><div><h4 class="section-title">Blanko</h4>' + lst(r.blanko.map(function (b) { return [namaBlanko(b), G.nf(b.q) + ' ' + b.s]; }), 'Blanko belum dibuat.') + '</div></div>' +
      (sisa.length ? '<div class="note warn small">Tidak ikut dikonversi otomatis: ' + esc(sisa.map(function (x) { return x.n; }).join(', ')) + '.</div>' : '') +
      (ed ? '<div class="toolbar">' + G.btn('Ubah', 'rapat.ubahData', { id: r.id }) + G.btn('Pakai lagi', 'rapat.salin', { id: r.id, title: 'Buat reservasi baru dengan isi yang sama' }) + (r.status === 'Diajukan' ? G.btn('Tandai selesai', 'rapat.selesai', { id: r.id }) : '') + (r.status === 'Batal' ? G.btn('Aktifkan lagi', 'rapat.aktif', { id: r.id }) : G.btn('Batalkan', 'rapat.batal', { id: r.id, cls: 'danger' })) + '</div>' : '') +
      (r.at ? '<p class="small muted" style="margin:0">Terakhir diubah ' + esc(r.by + ', ' + G.stampTxt(r.at)) + '</p>' : r.sumber ? '<p class="small muted" style="margin:0">Data dari Excel Blanko dan Reservasi November.</p>' : ''));
  }
  function stCls(s) { return { Selesai: 'ok', Batal: 'bad' }[s] || 'ro'; }
  async function status(id, st) {
    var r = cari(id); if (!r) return;
    if (st === 'Batal' && !(await G.ask('Batalkan reservasi ini?', '<p>' + esc(r.judul) + '</p><p class="muted small">Reservasi tidak dihapus dan bisa diaktifkan lagi.</p>', 'Batalkan reservasi', true))) return;
    var ch = {}; ch[fileOf(r)] = function (l) { return l.map(function (x) { return x.id === id ? G.cap(Object.assign({}, x, { status: st })) : x; }); };
    G.loading('Menyimpan…');
    try { await DB.save(ch, 'reservasi tatap muka'); G.closeDrawer(); G.toast('Status diubah: ' + st); G.render(); } catch (e) { G.toast('Belum tersimpan. ' + e.message, true); } finally { G.loading(false); }
  }

  // ---------- Riwayat ----------
  function saring() {
    var x = R.flt;
    return semua().filter(function (r) {
      return (!x.bln || (r.tgl || '').slice(0, 7) === x.bln) && (!x.fungsi || r.fungsi === x.fungsi) && (!x.st || (x.st === 'noblanko' ? !r.blanko.length && r.riil.length : x.st === 'noriil' ? !r.riil.length : r.status === x.st)) &&
        (!x.q || G.match(x.q, [r.no, r.judul, r.pemohon, r.fungsi, txtRiil(r), txtBlanko(r)]));
    }).sort(function (a, b) { return (b.tgl || '').localeCompare(a.tgl || '') || b.no - a.no; });
  }
  function jumlah(l) { var o = {}; l.forEach(function (r) { if (r.status !== 'Batal') r.blanko.forEach(function (b) { o[b.k] = (o[b.k] || 0) + (+b.q || 0); }); }); return o; }
  async function riwayat(v) {
    var ts = await DB.names('rapat-'), cur = th(G.today()); if (ts.indexOf(cur) < 0) ts.push(cur); ts.sort().reverse();
    if (!R.th || ts.indexOf(R.th) < 0) R.th = cur;
    var all = await DB.get(R.th), x = R.flt, l = saring(), j = jumlah(l), bl = G.uniq(all.map(function (r) { return (r.tgl || '').slice(0, 7); })).sort().reverse();
    v.innerHTML = '<div class="card card-pad toolbar filt">' + (ts.length > 1 ? G.sel('rr_t', ts.map(function (t) { return [t, 'Tahun ' + t.slice(6)]; }), R.th, 'rapat.rT') : '') + G.filt('rr_b', 'Semua bulan', bl.map(function (m) { return [m, G.monthName(m)]; }), x.bln, 'rapat.rB') + G.filt('rr_f', 'Semua fungsi', G.uniq(all.map(function (r) { return r.fungsi; })).sort(), x.fungsi, 'rapat.rF') +
      G.filt('rr_s', 'Semua status', ['Diajukan', 'Selesai', 'Batal', ['noblanko', 'Blanko belum dibuat'], ['noriil', 'Tanpa data riil']], x.st, 'rapat.rS') +
      '<input class="input grow" id="rr_q" data-inp="rapat.rQ" placeholder="Cari judul, pemohon, menu…" value="' + esc(x.q) + '">' + G.btn('Export Excel', 'rapat.excel', { cls: 'primary', dis: !l.length }) + '</div>' +
      '<div class="kpis">' + G.kpi('Reservasi', G.nf(l.length), x.bln ? G.monthName(x.bln) : 'Tahun ' + R.th.slice(6)) + KAT.filter(function (k) { return j[k[0]] || !/Regular/.test(k[0]); }).map(function (k) { return G.kpi(k[0].replace('Paket Buah - Porsi', 'Buah'), G.nf(j[k[0]]), k[1]); }).join('') + '</div>' +
      G.table(['No', 'Tanggal', 'Kegiatan', '#Peserta', 'Pesanan riil', 'Blanko', 'Status'], l.slice(0, R.lim).map(function (r) {
        return { act: 'rapat.buka', id: r.id, cls: 'clickable' + (r.status === 'Batal' ? ' redup' : ''), c: ['<b>' + (r.no || '-') + '</b>', '<span class="nowrap">' + (esc(G.fmtShort(r.tgl)) || G.badge('tanpa tanggal', 'warn')) + '</span>', '<b>' + esc(r.judul) + '</b><div class="small muted">' + esc(r.pemohon + ' · ' + r.fungsi) + '</div>', esc(r.peserta || '-'), '<span class="small">' + (esc(txtRiil(r)) || '<span class="muted">-</span>') + '</span>', '<span class="small">' + (esc(txtBlanko(r)) || G.badge('belum dibuat', 'warn')) + '</span>', G.badge(r.status, stCls(r.status))] };
      }), 'Tidak ada reservasi yang cocok') + (l.length > R.lim ? '<div class="center" style="padding:14px">' + G.btn('Tampilkan lebih banyak (' + (l.length - R.lim) + ' lagi)', 'rapat.lagi') + '</div>' : '');
  }
  async function excel() {
    var l = saring().slice().reverse(), nm = R.flt.bln ? G.monthName(R.flt.bln) : 'Tahun ' + R.th.slice(6);
    await G.excel('Reservasi Tatap Muka ' + nm, [
      { nama: 'Blanko', judul: 'MONITORING RESERVASI TATAP MUKA - ' + nm.toUpperCase(), kolom: [['No', 6], ['Tanggal Permintaan', 18], ['Kepada', 30], ['Dari', 28], ['Perihal', 30], ['Judul', 40], ['Jumlah Peserta', 14], ['Ruang Rapat', 14], ['Periode Rapat', 18], ['Layout Ruangan', 14], ['Fasilitas Tambahan', 18], ['Cost Center', 12], ['G/L Account', 13]].concat([1, 2, 3, 4, 5].map(function (n) { return ['Permintaan ' + n, 26]; }), [['Diajukan - Nama', 24], ['Diajukan - Jabatan', 28], ['Diproses - Nama', 20], ['Diproses - Jabatan', 28], ['Status', 11]]),
        baris: l.map(function (r) { var p = r.blanko.map(function (b) { return namaBlanko(b) + ' ' + b.q + ' ' + b.s; }); if (p.length > 5) p = p.slice(0, 4).concat(p.slice(4).join(', ')); while (p.length < 5) p.push(''); return [r.no || '', G.fmtDate(r.tglMinta), r.kepada || set().kepada, r.dari, r.perihal || set().perihal, r.judul, r.peserta, r.ruang, G.fmtDate(r.tgl) + (r.tgl2 ? ' sd ' + G.fmtDate(r.tgl2) : ''), r.layout, [r.infocus ? 'Infocus & Screen' : '', r.vip ? 'VIP Arrangement' : '', r.lain].filter(Boolean).join(', ') || 'Tidak Ada', r.cc, r.gl].concat(p, [r.pemohon, r.jabatan, r.proses ? r.proses.nama : '', r.proses ? r.proses.jab : '', r.status]); }) },
      { nama: 'Pesanan Riil', judul: 'PESANAN KONSUMSI RIIL - ' + nm.toUpperCase(), kolom: [['No', 6], ['Tanggal', 18], ['Judul', 42], ['Fungsi', 11], ['Jenis', 13], ['Pesanan', 26], ['Waktu', 9], ['Qty', 8], ['Satuan', 11], ['Keterangan', 18]], baris: l.reduce(function (a, r) { return a.concat(r.riil.map(function (x) { return [r.no || '', G.fmtDate(r.tgl), r.judul, r.fungsi, x.g, x.n, x.w || '', x.q, x.s, x.ket || '']; })); }, []) }]);
  }
  function lengkap(r) { var s = set(); return Object.assign({}, r, { kepada: r.kepada || s.kepada, perihal: r.perihal || s.perihal, kota: r.kota || s.kota }); }
  function mulai(r, salin) {
    R.edit = salin ? null : r.id; R.f = Object.assign(baru(), JSON.parse(JSON.stringify(lengkap(r))), { manual: !G.orang(r.pemohon), auto: !!r.auto });
    R.f.setuju = R.f.setuju || { nama: '', jab: '' }; R.f.proses = R.f.proses || Object.assign({}, set().proses);
    if (salin) { ['id', 'no', 'at', 'by', 'dibuat', 'sumber', 'info', 'status'].forEach(function (k) { delete R.f[k]; }); Object.assign(R.f, { tglMinta: G.today(), tgl: '', tgl2: '', nomorKons: '' }); }
    if (!R.f.riil.length) R.f.riil = [{ g: 'Makan', n: '', q: '', s: '', w: '' }];
    G.closeDrawer(); if (G.route() === 'rapat') G.render(); else location.hash = '#/rapat';
  }

  G.routes.rapat = { t: 'Reservasi Tatap Muka', s: 'Form rapat, konsumsi, dan konversi Blanko', need: ['master'], view: view };
  G.routes['rapat-riwayat'] = { t: 'Riwayat Reservasi', s: 'Rekap reservasi, pesanan riil, dan Blanko', need: ['master'], view: riwayat };
  G.mod.rapat = {
    KAT: KAT, durasi: durasi, namaBlanko: namaBlanko, konversi: konversi, simpan: simpan, excel: excel,
    ubah: function () { baca(); segar(); },
    fungsi: function (el) { var f = baca(); f.fungsi = el.value; f.pemohon = f.jabatan = f.dari = ''; f.manual = f.fungsi !== '' && !G.pekerja(f.fungsi).length; segar('form'); },
    pemohon: function (el) { var f = baca(); if (el.value === '*') { f.manual = true; f.pemohon = ''; segar('form'); $('#r_pemohonm').focus(); return; } isiPemohon(f, el.value); segar('form'); },
    jabatan: function () { var l = R.f.jabatan, f = baca(); if (!f.dari || f.dari === l) { f.dari = f.jabatan; if ($('#r_dari')) $('#r_dari').value = f.dari; } },
    daftar: function () { var f = baca(); f.manual = false; f.pemohon = ''; segar('form'); },
    riil: function (el) { baca(); segar(el.getAttribute('data-k') === 'g' ? 'riil' : ''); },
    riilNama: function (el) { var i = +el.closest('[data-ri]').getAttribute('data-ri'), f = baca(), m = menuOf(f.riil[i].n); if (m) { f.riil[i].n = m.n; f.riil[i].s = m.s; f.riil[i].g = m.g; if (!f.riil[i].w) f.riil[i].w = /siang/i.test(m.n) ? 'Siang' : /malam/i.test(m.n) ? 'Malam' : /sarapan/i.test(m.n) ? 'Pagi' : ''; if (f.auto) f.blanko = konversi(f.riil).blanko; } segar('riil'); var q = $('[data-ri="' + i + '"] [data-k="q"]'); if (q && !q.value) q.focus(); },
    riilTambah: function () { var f = baca(), z = f.riil[f.riil.length - 1]; f.riil.push({ g: z ? z.g : 'Makan', n: '', q: '', s: '', w: '' }); segar('riil'); var a = G.$$('[data-ri] [data-k="n"]'); a[a.length - 1].focus(); },
    riilHapus: function (el) { var f = baca(); f.riil.splice(+el.getAttribute('data-v'), 1); if (!f.riil.length) f.riil.push({ g: 'Makan', n: '', q: '', s: '', w: '' }); if (f.auto) f.blanko = konversi(f.riil).blanko; segar('riil'); },
    blk: function () { R.f.auto = false; baca(); segar(); },
    blkTambah: function () { var f = baca(); f.auto = false; f.blanko.push({ k: 'Snack Box', w: '', q: '', s: 'Box' }); segar(); },
    blkHapus: function (el) { var f = baca(); f.auto = false; f.blanko.splice(+el.getAttribute('data-v'), 1); segar(); },
    auto: function () { R.f.auto = true; baca(); segar(); },
    kosong: function () { R.f = baru(); R.edit = null; segar('form'); },
    buka: function (el) { var r = cari(el.getAttribute('data-id')); if (r) buka(r); },
    pdf1: function (el) { return G.pdf('permohonan', lengkap(cari(el.getAttribute('data-id')))); }, pdf2: function (el) { return G.pdf('konsumsi', lengkap(cari(el.getAttribute('data-id')))); },
    ubahData: function (el) { mulai(cari(el.getAttribute('data-id'))); }, salin: function (el) { mulai(cari(el.getAttribute('data-id')), true); },
    selesai: function (el) { return status(el.getAttribute('data-id'), 'Selesai'); }, batal: function (el) { return status(el.getAttribute('data-id'), 'Batal'); }, aktif: function (el) { return status(el.getAttribute('data-id'), 'Diajukan'); },
    rT: function (el) { R.th = el.value; R.flt.bln = ''; G.render(); }, rB: function (el) { R.flt.bln = el.value; R.lim = 60; G.render(); }, rF: function (el) { R.flt.fungsi = el.value; R.lim = 60; G.render(); }, rS: function (el) { R.flt.st = el.value; R.lim = 60; G.render(); }, rQ: function (el) { R.flt.q = el.value; R.lim = 60; G.renderKeep(el); }, lagi: function () { R.lim += 120; G.renderKeep(); }
  };
})(typeof self !== 'undefined' ? self : this);
