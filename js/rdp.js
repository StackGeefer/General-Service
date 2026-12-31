/*
 * RDP: data rumah dinas. Request perbaikan AC, listrik, dan sipil menempel ke rumah atau lokasi yang sama.
 * Fasilitas wajib tiap rumah mengikuti PRL penghuninya. Daftarnya (SK GM) ada di master.rdp (terenkripsi):
 *  - kelas : [{ n, min }] kelompok PRL dari yang tertinggi
 *  - std   : [{ id, g, n, s, j: [jumlah per kelas], ket }]
 * Yang sudah ada di rumah dicatat di rumah itu: fas = { id: 1 }. pid = pekerja yang dihubungkan bila ejaan namanya berbeda.
 * Inventaris di rumah: luar = [{ id, n, q, s, ket, src: reservasi asalnya }]. Yang namanya cocok dengan fasilitas di daftar SK GM penghuninya
 * (master.rdp.cocok) otomatis mencentang fasilitas itu, sisanya tampil sebagai barang di luar SK GM. Inventaris di kantor dan lokasi lain
 * ada di data `inventaris` [{ id, lok, n, q, s, ket, src }].
 * Request baru dibuat di menu Listrik dan AC (js/listrik.js) dan Perbaikan LTC (js/perbaikan.js). kerja-YYYY hanya berisi catatan lama.
 */
(function (root) {
  'use strict';
  var G = root.GS, esc = G.esc, $ = G.$;
  var KOND = ['Baik', 'Rusak Ringan', 'Rusak Sedang', 'Rusak Berat', 'Tinggal Tapak', 'Belum dicek'], KAC = ['Baik', 'Sedang', 'Rusak', 'Belum dicek'];
  var ST = ['Baru', 'Dikerjakan', 'Selesai', 'Batal'];
  // Jenis perbaikan. Kuncinya sama dengan nama tab
  var JNS = { ac: 'AC', listrik: 'Listrik', sipil: 'Sipil' };
  var D = { tab: 'rumah', x: { jalan: '', kead: '', kond: '', status: '', fas: '', q: '' }, lim: 60, ac: { kond: '', area: '', q: '' }, acl: 60, k: { st: 'buka', q: '' }, inv: { n: '', t: '', q: '' }, invl: 60 };

  function rumah() { return DB.peek('rdp') || []; }
  function ac() { return (DB.peek('ac') || []).filter(function (a) { return a.aktif !== false; }); }
  function acSemua() { return DB.peek('ac') || []; }
  function kf(t) { return 'kerja-' + String(t || G.today()).slice(0, 4); }
  function kerja() { return (D.kf || []).reduce(function (a, n) { return a.concat(DB.peek(n) || []); }, []); }
  // Semua perbaikan untuk ditampilkan: catatan lama di sini ditambah reservasi dari menu Listrik dan AC serta Perbaikan LTC
  function semuaK() { return kerja().concat(G.mod.listrik.kerja(), G.mod.perbaikan.kerja()); }
  function nmJ(j) { return j === 'Sipil' ? 'Perbaikan LTC' : j; }
  function punyaAc(k, id) { return k.ac === id || (k.acs || []).indexOf(id) >= 0; }
  function luar(h) { return h.luar || []; }
  function lainnya() { return DB.peek('inventaris') || []; }
  function rm(id) { return rumah().filter(function (h) { return h.id === id; })[0]; }
  function unitAc(id) { return acSemua().filter(function (a) { return a.id === id; })[0]; }
  function buka(k) { return k.status === 'Baru' || k.status === 'Dikerjakan'; }
  function kc(k) { return { Baik: 'ok', Sedang: 'warn', 'Rusak Ringan': 'warn', 'Rusak Sedang': 'warn', Rusak: 'bad', 'Rusak Berat': 'bad', 'Tinggal Tapak': 'bad' }[k] || ''; }
  function sc(s) { return { Baru: 'bad', Dikerjakan: 'warn', Selesai: 'ok' }[s] || ''; }
  function acNama(a) { return 'AC ' + a.pk + ' PK' + (a.no ? ' #' + a.no : ''); }

  async function muatKerja() { D.kf = (await DB.names('kerja-')).slice(-3); if (D.kf.indexOf(kf()) < 0) D.kf.push(kf()); await Promise.all(D.kf.map(function (n) { return DB.get(n); }).concat([G.mod.listrik.muat(), G.mod.perbaikan.muat()])); }
  async function view(v) {
    await Promise.all(['rdp', 'ac', 'inventaris'].map(function (n) { return DB.get(n); }).concat([muatKerja()]));
    var k = semuaK().filter(buka), n = function (j) { return k.filter(function (z) { return z.jenis === j; }).length; };
    v.innerHTML = '<div class="toolbar filt">' + G.chips([['rumah', 'Rumah', rumah().length], ['inv', 'Inventaris', semuaInv().length], ['ac', 'AC', ac().length], ['listrik', 'Listrik'], ['sipil', 'Perbaikan LTC']], D.tab, 'rdp.tab') + '<span class="spacer"></span>' +
      (G.canEdit() ? (D.tab === 'rumah' ? G.btn('Tambah rumah', 'rdp.tambah') : D.tab === 'inv' ? G.btn('Tambah lokasi lain', 'rdp.invBuka') + G.btn('Request inventaris', 'rdp.invReq', { cls: 'primary' }) : G.btn('Request ' + (D.tab === 'ac' ? 'perbaikan AC' : D.tab === 'sipil' ? 'perbaikan LTC' : D.tab), 'rdp.req', { cls: 'primary', v: JNS[D.tab] })) : '') + '</div>' + (D.tab === 'rumah' ? tabRumah() : D.tab === 'inv' ? tabInv() : D.tab === 'ac' ? tabAc(n('AC')) : tabKerja(JNS[D.tab]));
  }

  // ---------- Fasilitas wajib ----------
  function std() { return ((DB.peek('master') || {}).rdp || {}); }
  function kata(s) { return G.norm(String(s || '').replace(/\(.*?\)/g, ' ')).split(' ').filter(Boolean).map(function (w) { return /^(m|mhd|muh|moh|muhamad|mohammad|mohamad)$/.test(w) ? 'muhammad' : w; }); }
  // Jarak ejaan dua nama, berhenti menghitung di atas 2
  function jarak(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 9; var p = [], i, j, c; for (j = 0; j <= b.length; j++) p[j] = j;
    for (i = 1; i <= a.length; i++) { c = [i]; for (j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; }
    return p[b.length];
  }
  // Pekerja yang menempati rumah. pasti = dihubungkan atau namanya sama persis, selain itu hanya dugaan
  function penghuni(h) {
    var l = (DB.peek('master') || {}).pekerja || [], p = h.pid && l.filter(function (x) { return x.id === h.pid; })[0]; if (p) return { p: p, pasti: true };
    l = G.pekerja(); p = l.filter(function (x) { return G.norm(x.nama) === G.norm(h.nama); }); if (p.length) return { p: p.filter(function (x) { return x.fungsi === h.fungsi; })[0] || p[0], pasti: true };
    var a = kata(h.nama), t = a.join(''), d = l.filter(function (x) { var b = kata(x.nama), s = a.length < b.length ? a : b, z = s === a ? b : a; return jarak(t, b.join('')) <= (t.length > 7 ? 2 : 1) || (s.some(function (w) { return w.length > 3 && w !== 'muhammad'; }) && s.every(function (w) { return z.indexOf(w) >= 0; })); });
    return { p: d.length === 1 ? d[0] : null, pasti: false };
  }
  // Fasilitas SK GM yang dipenuhi sebuah barang, menurut namanya. cocok = [{ re, sk: [[id fasilitas, kali]], semua, lusin }]
  // Dari beberapa kemungkinan dipakai yang pertama ada di daftar penghuninya, kecuali semua
  function cocokSk(x, ada) {
    var n = G.norm(x.n), c = (std().cocok || []).filter(function (z) { return new RegExp(z.re).test(n); })[0], l = c ? c.sk.filter(function (s) { return ada[s[0]]; }) : [];
    return (c && c.semua ? l : l.slice(0, 1)).map(function (s) { return { id: s[0], q: (+x.q || 0) * (s[1] || 1) * (c.lusin && /^(pcs|buah|bh)$/i.test(x.s || '') ? 1 / 12 : 1) }; });
  }
  // null = rumah ini tidak punya fasilitas wajib (kosong, TKJP, mitra kerja, dan lainnya)
  function fasil(h) {
    if (h.keadaan !== 'Terisi' || h.status !== 'Pekerja' || !(std().std || []).length) return null;
    var o = penghuni(h), prl = o.pasti ? parseInt(o.p.prl, 10) || 0 : 0, k = (std().kelas || []).findIndex(function (z) { return prl >= z.min; });
    if (k < 0) return { o: o, prl: prl, l: null };
    var l = std().std.filter(function (z) { return z.j[k] > 0; }).map(function (z) { return { z: z, q: z.j[k], man: !!(h.fas || {})[z.id], brg: [], t: /\(AC\)/.test(z.n) ? ac().filter(function (c) { return c.rdp === h.id; }).length : 0 }; }), by = {}, sisa = [];
    l.forEach(function (x) { by[x.z.id] = x; });
    luar(h).forEach(function (x) { var m = cocokSk(x, by); m.forEach(function (s) { by[s.id].t += s.q; by[s.id].brg.push(x); }); if (!m.length) sisa.push(x); });
    l.forEach(function (x) { x.ada = x.man || x.t >= x.q; });
    return { o: o, prl: prl, kelas: std().kelas[k].n, l: l, sisa: sisa, n: l.filter(function (z) { return z.ada; }).length };
  }
  function luarSk(h, f) { f = f || fasil(h); return f && f.l ? f.sisa : luar(h); }
  function fasBadge(h) { var f = fasil(h), n = luarSk(h, f).length; return (n ? G.badge(f && f.l ? '+' + n + ' di luar SK GM' : n + ' inventaris', 'ro') + ' ' : '') + (!f ? '' : !f.l ? G.badge(f.o.pasti ? 'PRL belum ada' : 'Nama belum terhubung', 'warn') : G.badge('Fasilitas ' + f.n + '/' + f.l.length, f.n === f.l.length ? 'ok' : h.fasAt ? 'warn' : '')); }
  function fasKurang(h) { var f = fasil(h); return !!f && (!f.l || f.n < f.l.length); }
  function kotakFas(h) {
    var f = fasil(h), ed = G.canEdit(), g = '';
    if (!f && (luar(h).length || h.keadaan === 'Kosong')) return formFas(h, '', null);
    if (!f) return h.keadaan === 'Terisi' && (std().std || []).length ? '<div><h4 class="section-title">Fasilitas wajib</h4><p class="muted small" style="margin:0">Tidak ada. Daftar SK GM hanya untuk pekerja' + (h.status ? ', rumah ini ditempati ' + esc(h.status) : '') + '.</p></div>' : '';
    if (!f.l) {
      return '<div><h4 class="section-title">Fasilitas wajib</h4><div class="note warn">' + (f.o.pasti ? 'PRL ' + esc(f.o.p.nama) + ' belum diisi di Data Pekerja, jadi daftar fasilitasnya belum bisa ditentukan.' : esc(h.nama) + ' belum terhubung ke Data Pekerja.' + (f.o.p ? ' Mungkin <b>' + esc(f.o.p.nama) + '</b>, ' + esc(f.o.p.fungsi) + '.' : '')) + '</div>' +
        (!ed ? '' : f.o.pasti ? '<div class="toolbar">' + G.btn('Buka Data Pekerja', 'rdp.kePekerja', { cls: 'sm' }) + '</div>' : '<div class="toolbar">' + (f.o.p ? G.btn('Ya, hubungkan', 'rdp.hubung', { cls: 'sm primary', id: h.id, v: f.o.p.id }) : '') + G.sel('h_pid', [['', f.o.p ? 'Atau pilih nama lain…' : 'Pilih nama pekerja…']].concat(G.pekerja().slice().sort(function (a, b) { return a.nama.localeCompare(b.nama); }).map(function (p) { return [p.id, p.nama + ' · ' + p.fungsi]; })), '', 'rdp.hubungPilih') + '</div>') + '</div>' + formFas(h, '', null);
    }
    return formFas(h, '<div class="kepala"><h4 class="section-title">Fasilitas wajib sesuai SK GM (' + f.n + ' dari ' + f.l.length + ')</h4>' + (ed ? G.btn('Centang semua', 'rdp.fasSemua', { cls: 'sm' }) : '') + '</div><p class="muted small" style="margin:0 0 6px">' + esc(f.o.p.nama + ', PRL ' + f.prl + ', ' + f.kelas) + (h.fasAt ? '. Dicek ' + esc(G.stampTxt(h.fasAt)) + ' oleh ' + esc(h.fasBy) : '. Belum pernah dicek') + '. Yang tercatat di inventaris sudah dicentang.</p><div class="fas">' + f.l.map(function (x) {
      var j = x.z.g !== g ? '<h5>' + esc(g = x.z.g) + '</h5>' : '', k = [x.z.ket, /\(AC\)/.test(x.z.n) ? 'tercatat ' + x.t + ' AC' : ''].concat(x.brg.map(barang)).filter(Boolean).join(', ');
      return j + '<label class="cekbox"><input type="checkbox" data-f="' + esc(x.z.id) + '"' + (x.ada ? ' checked' : '') + '><span>' + esc(x.z.n) + (k ? ' <small class="muted">' + esc(k) + '</small>' : '') + '</span><b>' + G.nf(x.q) + ' ' + esc(x.z.s) + '</b></label>';
    }).join('') + '</div>', f);
  }
  function barang(x) { return x.n + ' ' + G.nf(x.q) + ' ' + String(x.s || '').toLowerCase(); }
  // Satu form untuk checklist SK GM (atas) dan barang di luar SK GM (bawah). f = fasilitas wajib rumah ini, kosong bila tidak punya daftar
  function formFas(h, atas, f) {
    var ed = G.canEdit(), a = luarSk(h, f), sk = {}, jd = f ? 'Di luar SK GM' : 'Inventaris di rumah ini'; ((f && f.l) || []).forEach(function (x) { sk[x.z.n] = 1; });
    if (!ed && !atas && !a.length) return '';
    return '<form data-sub="rdp.fasSimpan" data-id="' + esc(h.id) + '"><fieldset' + (ed ? '' : ' disabled') + '>' + atas + '<div class="luar"><div class="kepala"><h4 class="section-title">' + jd + ' (<span id="fLuarN">' + a.length + '</span>)</h4>' + (ed ? G.btn(f ? '+ Tambah di luar SK GM' : '+ Tambah barang', 'rdp.luarTambah', { cls: 'sm' }) : '') + '</div><p class="muted small" style="margin:0 0 6px">' + (f ? 'Barang di rumah ini yang tidak termasuk daftar SK GM untuk penghuninya.' : 'Rumah ini tidak punya daftar SK GM yang bisa dicocokkan.') + '</p><div id="fLuar">' + a.map(barisLuar).join('') + '</div>' +
      dlIsi('f_ln', (std().std || []).map(function (z) { return z.n; }).filter(function (n) { return !sk[n]; }).concat(rumah().reduce(function (o, z) { return o.concat(luar(z).map(function (x) { return x.n; })); }, []))) + dlIsi('f_ls', ['Unit', 'Buah', 'Set', 'Pasang']) + '</div></fieldset>' + (ed ? '<div class="toolbar"><button class="btn primary sm" type="submit">' + (f ? 'Simpan fasilitas' : 'Simpan inventaris') + '</button></div>' : '') + '</form>';
  }
  function barisLuar(x) {
    function i(k, v, ph, o) { return '<input class="input sm' + (k === 'q' ? ' num' : '') + '" data-l="' + k + '" value="' + esc(v == null ? '' : v) + '" placeholder="' + ph + '" aria-label="' + ph + '"' + (o || '') + ' autocomplete="off">'; }
    return '<div class="luar-row" data-luar="' + esc(x.id || '') + '">' + i('n', x.n, 'Nama barang', ' list="f_ln"') + i('q', x.q ? G.nf(x.q) : '', 'Jumlah', ' inputmode="decimal"') + i('s', x.s, 'Satuan', ' list="f_ls"') + i('ket', x.ket, 'Keterangan') + (G.canEdit() ? '<button type="button" class="icon-btn" data-act="rdp.luarHapus" aria-label="Hapus barang ini">×</button>' : '') + '</div>';
  }

  // ---------- Rumah ----------
  function saring() {
    var x = D.x;
    return rumah().filter(function (h) { return (!x.jalan || h.jalan === x.jalan) && (!x.kead || h.keadaan === x.kead) && (!x.kond || h.kondisi === x.kond) && (!x.status || h.status === x.status) && (!x.fas || (x.fas === 'luar' ? luarSk(h).length > 0 : fasKurang(h))) && (!x.q || G.match(x.q, [h.alamat, h.nama, h.perusahaan, h.fungsi, h.status, h.ket].concat(luar(h).map(function (z) { return z.n; })))); });
  }
  function tabRumah() {
    var a = rumah(), x = D.x, l = saring(), isi = a.filter(function (h) { return h.keadaan === 'Terisi'; }).length, siap = a.filter(function (h) { return h.keadaan === 'Kosong' && h.kondisi === 'Baik'; }).length;
    var acn = {}, kn = {}; ac().forEach(function (c) { if (c.rdp) acn[c.rdp] = (acn[c.rdp] || 0) + 1; }); semuaK().filter(buka).forEach(function (k) { if (k.rdp) kn[k.rdp] = (kn[k.rdp] || 0) + 1; });
    return '<div class="kpis">' + G.kpi('Semua rumah', a.length, '', 'rdp.kead', '', !x.kead && !x.kond && !x.fas) + G.kpi('Terisi', isi, '', 'rdp.kead', 'Terisi', x.kead === 'Terisi') + G.kpi('Kosong', a.length - isi, siap ? siap + ' dalam kondisi baik' : '', 'rdp.kead', 'Kosong', x.kead === 'Kosong') + G.kpi('Rusak berat', a.filter(function (h) { return h.kondisi === 'Rusak Berat'; }).length, '', 'rdp.kond', 'Rusak Berat', x.kond === 'Rusak Berat') + G.kpi('Tinggal tapak', a.filter(function (h) { return h.kondisi === 'Tinggal Tapak'; }).length, '', 'rdp.kond', 'Tinggal Tapak', x.kond === 'Tinggal Tapak') + ((std().std || []).length ? G.kpi('Fasilitas belum lengkap', a.filter(fasKurang).length, 'rumah pekerja', 'rdp.fFas', '1', x.fas === '1') : '') + '</div>' +
      '<div class="card card-pad toolbar filt">' + G.filt('rd_j', 'Semua jalan', G.uniq(a.map(function (h) { return h.jalan; })).sort(), x.jalan, 'rdp.fJalan') + G.filt('rd_s', 'Semua status penghuni', G.uniq(a.map(function (h) { return h.status; })).sort(), x.status, 'rdp.fStatus') + G.filt('rd_k', 'Semua kondisi', KOND, x.kond, 'rdp.fKond') + ((std().std || []).length ? G.filt('rd_l', 'Semua fasilitas', [['1', 'Fasilitas belum lengkap'], ['luar', 'Ada barang di luar SK GM']], x.fas, 'rdp.fLuar') : '') + '<input class="input grow" id="rd_q" data-inp="rdp.q" placeholder="Cari alamat, penghuni, perusahaan…" value="' + esc(x.q) + '">' + G.btn('Export Excel', 'rdp.excel', { cls: 'primary', dis: !l.length }) + '</div>' +
      G.table(['Alamat', 'Penghuni', 'Fungsi', 'Status', 'Bangunan', 'Kondisi', 'Catatan'], l.slice(0, D.lim).map(function (h) {
        return { act: 'rdp.buka', id: h.id, cls: 'clickable', c: ['<b>' + esc(h.alamat) + '</b>', h.nama ? '<b>' + esc(h.nama) + '</b><div class="small muted">' + esc(h.perusahaan) + '</div>' : G.badge('Kosong'), esc(h.fungsi) || G.nol, esc(h.status) || G.nol, esc(h.bangunan) || G.nol, G.badge(h.kondisi, kc(h.kondisi)), [acn[h.id] ? acn[h.id] + ' AC' : '', kn[h.id] ? G.badge(kn[h.id] + ' perbaikan', 'warn') : '', fasBadge(h)].filter(Boolean).join(' ') || G.nol] };
      }), 'Tidak ada rumah yang cocok') + lagi(l.length, D.lim, 'rdp.lagi');
  }
  function lagi(n, lim, act) { return n > lim ? '<div class="center" style="padding:14px">' + G.btn('Tampilkan lebih banyak (' + (n - lim) + ' lagi)', act) + '</div>' : ''; }
  function drawerRumah(id) {
    var h = rm(id) || { alamat: '', jalan: '', nama: '', perusahaan: '', fungsi: '', status: '', jenis: '', keadaan: 'Kosong', bangunan: 'Permanent', kondisi: 'Baik', ket: '' }, ed = G.canEdit(), a = ac().filter(function (c) { return c.rdp === id; }), k = semuaK().filter(function (z) { return z.rdp === id; }).sort(function (p, q) { return q.tgl.localeCompare(p.tgl); });
    G.drawer(id ? h.alamat : 'Tambah rumah', id ? 'Rumah No. urut ' + h.no + ' ' + G.badge(h.keadaan, h.keadaan === 'Terisi' ? 'ok' : '') : 'Daftar RDP',
      (!id ? '' : kotakFas(h) + '<div><div class="kepala"><h4 class="section-title">AC di rumah ini (' + a.length + ')</h4>' + (ed ? G.btn('Tambah AC', 'rdp.acTambah', { cls: 'sm', id: id }) : '') + '</div>' + (a.length ? '<ul class="lst">' + a.map(function (c) { return '<li><span>' + esc(acNama(c)) + '</span>' + G.badge(c.kondisi, kc(c.kondisi)) + '</li>'; }).join('') + '</ul>' : '<p class="muted small" style="margin:0">Belum ada AC tercatat.</p>') + '</div>' +
      '<div><div class="kepala"><h4 class="section-title">Perbaikan dan penambahan (' + k.length + ')</h4>' + (ed ? '<span class="fleet-acts">' + Object.keys(JNS).map(function (j) { return G.btn('Request ' + nmJ(JNS[j]), 'rdp.req', { cls: 'sm', v: JNS[j], id: id }); }).join('') + G.btn('Request inventaris', 'rdp.invReq', { cls: 'sm', id: id }) + '</span>' : '') + '</div>' + (k.length ? k.map(kartuKerja).join('') : '<p class="muted small" style="margin:0">Belum ada perbaikan tercatat.</p>') + '</div>') +
      '<form data-sub="rdp.simpan" data-id="' + esc(id) + '"><h4 class="section-title">Data rumah</h4><fieldset' + (ed ? '' : ' disabled') + '><div class="fleet-form">' +
      G.fld('Alamat', G.inp('h_alamat', h.alamat, { attr: 'required', chg: 'rdp.hAlamat', ph: 'Mis. Jln. Contoh No. 10' }), 'wide') + G.fld('Jalan', G.inp('h_jalan', h.jalan, { list: 'h_jn', attr: 'required' }) + dl('h_jn', 'jalan'), 'wide', 'Untuk saringan Semua jalan') +
      G.fld('Keadaan', G.sel('h_keadaan', ['Terisi', 'Kosong'], h.keadaan)) + G.fld('Kondisi', G.sel('h_kondisi', KOND, h.kondisi)) + G.fld('Nama penghuni', G.inp('h_nama', h.nama)) + G.fld('Perusahaan', G.inp('h_perusahaan', h.perusahaan, { list: 'h_pl' }) + dl('h_pl', 'perusahaan')) + G.fld('Fungsi', G.inp('h_fungsi', h.fungsi, { list: 'h_fl' }) + dl('h_fl', 'fungsi')) +
      G.fld('Status penghuni', G.sel('h_status', [['', '-']].concat(G.uniq(['Pekerja', 'TKJP', 'Mitra Kerja', 'Pihak III', 'Mess'].concat(h.status))), h.status)) + G.fld('Jenis', G.inp('h_jenis', h.jenis, { list: 'h_jl' }) + dl('h_jl', 'jenis')) + G.fld('Bangunan', G.sel('h_bangunan', ['Permanent', 'Semi Permanent', 'Bangsal'], h.bangunan)) + G.fld('Keterangan', G.inp('h_ket', h.ket), 'wide') + '</div></fieldset>' + (ed ? '<div class="toolbar formfoot"><button class="btn primary" type="submit">Simpan</button></div>' : '') + '</form>' +
      ((h.log || []).length ? '<div><h4 class="section-title">Riwayat penghuni</h4><ul class="lst">' + h.log.slice().reverse().map(function (g) { return '<li><span>' + esc((g.nama || 'Kosong') + (g.perusahaan ? ', ' + g.perusahaan : '')) + '</span><span class="small muted">sampai ' + esc(G.stampTxt(g.at)) + '</span></li>'; }).join('') + '</ul></div>' : ''), true);
  }
  function dlIsi(id, a) { return '<datalist id="' + id + '">' + G.uniq(a).sort().map(function (x) { return '<option value="' + esc(x) + '">'; }).join('') + '</datalist>'; }
  function dl(id, k) { return dlIsi(id, rumah().map(function (h) { return h[k]; })); }
  async function tulis(ch, msg, tutup) {
    G.loading('Menyimpan…');
    try { await DB.save(ch, 'RDP'); if (tutup !== false) G.closeDrawer(); G.toast(msg); G.render(); return true; } catch (e) { G.toast('Belum tersimpan. ' + e.message, true); return false; } finally { G.loading(false); }
  }

  // ---------- Inventaris ----------
  // Semua inventaris: di rumah dinas, lalu di kantor dan lokasi lain. AC ada di tab AC
  function semuaInv() {
    return rumah().reduce(function (a, h) { if (!luar(h).length) return a; var ls = luarSk(h), sk = !!(fasil(h) || {}).l; return a.concat(luar(h).map(function (x) { return { lok: h.alamat, h: h, x: x, t: 'rumah', sk: sk ? (ls.indexOf(x) < 0 ? 'SK GM' : 'Di luar SK GM') : '' }; })); }, [])
      .concat(lainnya().slice().sort(function (p, q) { return p.lok.localeCompare(q.lok); }).map(function (x) { return { lok: x.lok, x: x, t: 'lain', sk: '' }; }));
  }
  function saringInv() { var f = D.inv; return semuaInv().filter(function (z) { return (!f.n || z.x.n === f.n) && (!f.t || (f.t === 'luar' ? z.sk === 'Di luar SK GM' : z.t === f.t)) && (!f.q || G.match(f.q, [z.lok, z.x.n, z.x.ket, z.h ? z.h.nama : ''])); }); }
  function jumlah(l) { return l.reduce(function (a, z) { return a + (+z.x.q || 0); }, 0); }
  function tabInv() {
    var a = semuaInv(), f = D.inv, l = saringInv();
    return '<div class="card card-pad toolbar filt">' + G.filt('iv_n', 'Semua barang', G.uniq(a.map(function (z) { return z.x.n; })).sort(), f.n, 'rdp.invN') + G.filt('iv_t', 'Semua lokasi', [['rumah', 'Rumah dinas'], ['lain', 'Kantor dan lokasi lain'], ['luar', 'Di luar SK GM']], f.t, 'rdp.invT') + '<input class="input grow" type="search" id="iv_q" data-inp="rdp.invQ" placeholder="Cari lokasi, barang, penghuni…" value="' + esc(f.q) + '" aria-label="Cari inventaris">' + G.btn('Export Excel', 'rdp.invExcel', { dis: !l.length }) + '</div>' +
      '<p class="small muted" style="margin:0 0 10px">' + G.nf(l.length) + ' catatan' + (f.n ? ', jumlah ' + G.nf(jumlah(l)) + ' ' + esc((l[0] || { x: {} }).x.s || '') : '') + '. Unit AC ada di tab AC.</p>' +
      G.table(['Lokasi', 'Barang', 'Jumlah', 'Keterangan'], l.slice(0, D.invl).map(function (z) {
        return { act: z.h ? 'rdp.buka' : 'rdp.invBuka', id: z.h ? z.h.id : z.lok, cls: 'clickable', c: ['<div><b>' + esc(z.lok) + '</b>' + (z.h ? '<div class="small muted">' + esc(z.h.nama || 'Kosong') + '</div>' : '') + '</div>', esc(z.x.n), '<span class="nowrap">' + G.nf(z.x.q) + ' ' + esc(z.x.s || '') + '</span>', [z.sk ? G.badge(z.sk, z.sk === 'SK GM' ? 'ok' : 'ro') : '', esc(z.x.ket || '')].filter(Boolean).join(' ') || G.nol] };
      }), a.length ? 'Tidak ada inventaris yang cocok' : 'Belum ada inventaris tercatat') + lagi(l.length, D.invl, 'rdp.invLagi');
  }
  // Barang di satu lokasi selain rumah dinas
  function drawerInv(lok) {
    var a = lok ? lainnya().filter(function (x) { return x.lok === lok; }) : [{ q: 1, s: 'Unit' }], ed = G.canEdit();
    G.drawer(lok || 'Tambah lokasi lain', 'Inventaris kantor dan lokasi lain', '<form data-sub="rdp.invSimpan" data-id="' + esc(lok) + '"><fieldset' + (ed ? '' : ' disabled') + '>' + G.fld('Lokasi', G.inp('iv_lok', lok, { attr: 'required', list: 'iv_l', ph: 'Mis. Kantor HSSE' }) + dlIsi('iv_l', lainnya().map(function (x) { return x.lok; }).concat(ac().filter(function (c) { return !c.rdp; }).map(function (c) { return c.lokasi; })))) +
      '<div class="luar"><div class="kepala"><h4 class="section-title">Barang (<span id="fLuarN">' + a.length + '</span>)</h4>' + (ed ? G.btn('+ Tambah barang', 'rdp.luarTambah', { cls: 'sm' }) : '') + '</div><div id="fLuar">' + a.map(barisLuar).join('') + '</div>' + dlIsi('f_ln', namaBarang()) + dlIsi('f_ls', ['Unit', 'Pcs', 'Set']) + '</div></fieldset>' +
      (ed ? '<div class="toolbar formfoot"><button class="btn primary" type="submit">Simpan</button>' + (lok ? G.btn('Request inventaris', 'rdp.invReq', { v: lok }) : '') + '</div>' : '') + '</form>', true);
  }
  function namaBarang() { return (DB.peek('atk-daftar') || []).filter(function (x) { return x.jns === 'inventaris'; }).map(function (x) { return x.n; }).concat(semuaInv().map(function (z) { return z.x.n; })); }
  // Isi baris barang di form. er(pesan) dipanggil bila ada yang salah
  function bacaBarang(el, lama, er) {
    return G.$$('.luar-row', el).map(function (d) { var id = d.getAttribute('data-luar'), o = Object.assign({}, lama.filter(function (x) { return x.id === id; })[0], { id: id || G.uid('L') }); G.$$('[data-l]', d).forEach(function (e) { var k = e.getAttribute('data-l'), v = e.value.trim(); o[k] = k === 'q' ? (v ? G.angka(v) : 1) : v; }); return o; }).filter(function (o) {
      if (!o.n) { if (o.ket) er('Isi nama barangnya'); return false; }
      if (!(o.q > 0)) er('Jumlah ' + o.n + ' tidak terbaca. Contoh: 1'); return true;
    });
  }

  // ---------- AC ----------
  // Tanggal terakhir tiap unit AC selesai dikerjakan
  function akhirAc() { var o = {}; semuaK().forEach(function (k) { var t = k.selesai || k.tgl; if (k.status === 'Selesai') [k.ac].concat(k.acs || []).forEach(function (u) { if (u && !(o[u] > t)) o[u] = t; }); }); return o; }
  function tabAc(nk) {
    var a = ac(), x = D.ac, ta = akhirAc(), l = a.concat(x.kond ? [] : acSemua().filter(function (c) { return c.aktif === false; })).filter(function (c) { return (!x.kond || c.kondisi === x.kond) && (!x.area || c.area === x.area) && (!x.q || G.match(x.q, [c.lokasi, c.area, c.no, c.pk + ' pk', c.rdp ? (rm(c.rdp) || {}).alamat : ''])); }), ct = function (k) { return a.filter(function (c) { return c.kondisi === k; }).length; };
    return '<div class="kpis">' + G.kpi('Semua AC', a.length, 'unit', 'rdp.acK', '', !x.kond) + ['Baik', 'Sedang', 'Rusak'].map(function (k) { return G.kpi(k, ct(k), Math.round(ct(k) / (a.length || 1) * 100) + '%', 'rdp.acK', k, x.kond === k); }).join('') + G.kpi('Request berjalan', nk, '') + '</div>' + tabKerja('AC') +
      '<div class="card card-pad toolbar filt">' + G.filt('ac_a', 'Semua area', G.uniq(a.map(function (c) { return c.area; })).sort(), x.area, 'rdp.acA') + '<input class="input grow" id="ac_q" data-inp="rdp.acQ" placeholder="Cari lokasi…" value="' + esc(x.q) + '">' + G.btn('Export Excel', 'rdp.acExcel', { dis: !l.length }) + (G.canEdit() ? G.btn('Tambah AC', 'rdp.acTambah') + G.btn('Catat AC yang sudah terpasang', 'rdp.acEdit', { cls: 'ghost' }) : '') + '</div>' +
      G.table(['No', 'Lokasi', 'Area', 'PK', 'Kondisi', ''], l.slice(0, D.acl).map(function (c) {
        return { cls: c.aktif === false ? 'redup' : '', c: [esc(c.no || '-'), '<b>' + esc(c.lokasi) + '</b>' + (c.aktif === false ? ' ' + G.badge('nonaktif') : '') + (c.rdp && rm(c.rdp) ? '<div class="small muted">' + esc(rm(c.rdp).alamat) + '</div>' : ''), esc(c.area), esc(c.pk), G.badge(c.kondisi, kc(c.kondisi)) + (ta[c.id] ? '<div class="small muted">Dikerjakan ' + esc(G.fmtShort(ta[c.id])) + '</div>' : ''), G.canEdit() ? '<div class="fleet-acts">' + G.btn('Ubah', 'rdp.acEdit', { cls: 'sm', id: c.id }) + G.btn('Request', 'rdp.req', { cls: 'sm', v: 'AC', id: c.id }) + '</div>' : ''] };
      }), 'Tidak ada AC yang cocok') + lagi(l.length, D.acl, 'rdp.acLagi');
  }
  function drawerAc(id, h) {
    var k = id ? semuaK().filter(function (z) { return punyaAc(z, id); }).sort(function (p, q) { return q.tgl.localeCompare(p.tgl); }) : [], c = unitAc(id) || { lokasi: h ? rm(h).alamat : '', area: h ? 'PERUMAHAN / GS' : '', pk: '1', kondisi: 'Baik', rdp: h || '' };
    G.drawer(id ? c.lokasi : 'Catat AC yang sudah terpasang', id ? 'AC No. ' + c.no : 'Data AC', '<form data-sub="rdp.acSimpan" data-id="' + esc(id || '') + '"><div class="fleet-form">' + G.fld('Lokasi', G.inp('c_lokasi', c.lokasi, { attr: 'required' }), 'wide') + G.fld('Rumah dinas (bila di RDP)', G.sel('c_rdp', [['', 'Bukan di RDP']].concat(rumah().map(function (r) { return [r.id, r.alamat]; })), c.rdp), 'wide') +
      G.fld('Area', G.inp('c_area', c.area, { list: 'c_al' }) + '<datalist id="c_al">' + G.uniq(ac().map(function (z) { return z.area; })).map(function (z) { return '<option value="' + esc(z) + '">'; }).join('') + '</datalist>') + G.fld('PK', G.inp('c_pk', c.pk, { mode: 'decimal' })) + G.fld('Kondisi', G.sel('c_kondisi', KAC, c.kondisi)) +
      '<div class="fleet-actions"><button class="btn primary" type="submit">' + (c.aktif === false ? 'Simpan dan aktifkan lagi' : 'Simpan') + '</button>' + (id && c.aktif !== false ? G.btn('Nonaktifkan AC', 'rdp.acNon', { cls: 'danger', id: id }) : '') + '</div></div></form>' + (k.length ? '<div><h4 class="section-title">Perbaikan (' + k.length + ')</h4>' + k.map(kartuKerja).join('') + '</div>' : '') +
      ((c.log || []).length ? '<div><h4 class="section-title">Riwayat kondisi</h4><ul class="lst">' + c.log.slice().reverse().map(function (g) { return '<li><span>' + esc(g.dari + ' menjadi ' + g.ke) + '</span><span class="small muted">' + esc(G.stampTxt(g.at)) + '</span></li>'; }).join('') + '</ul></div>' : ''));
  }
  function ubahKondisiAc(id, ke) { return function (l) { return l.map(function (c) { return c.id === id && c.kondisi !== ke ? G.cap(Object.assign({}, c, { kondisi: ke, log: (c.log || []).concat([{ dari: c.kondisi, ke: ke, at: new Date().toISOString() }]) })) : c; }); }; }

  // ---------- Request perbaikan ----------
  function teksKerja(k) {
    var a = k.ac && unitAc(k.ac);
    return 'Request ' + k.jenis + ' ' + G.dmy(k.tgl) + '\n\nLokasi : ' + k.lokasi + (a ? '\nUnit : ' + acNama(a) : '') + '\nKeluhan : ' + k.keluhan + '\nPelapor : ' + (k.pelapor || '-') + '\nHp No : ' + (G.hp(k.hp) || '-') + (k.pelaksana ? '\nPelaksana : ' + k.pelaksana : '') + '\nStatus : ' + k.status;
  }
  function kartuKerja(k) {
    var a = k.ac && unitAc(k.ac);
    return '<div class="kerja"><div class="kerja-h"><b>' + esc(k.lokasi) + '</b>' + G.badge(k.status, sc(k.status)) + (k.prio === 'Mendesak' && buka(k) ? G.badge('Mendesak', 'bad') : '') + '</div><div>' + esc(k.keluhan) + '</div><div class="small muted">' + esc([nmJ(k.jenis) + (a ? ', ' + acNama(a) : ''), G.fmtShort(k.tgl), k.pelapor, k.pelaksana ? 'Pelaksana ' + k.pelaksana : '', k.tindakan].filter(Boolean).join(' · ')) + '</div><div class="fleet-acts">' + (k.rsv ? G.btn('Buka', 'rsv.bukaDari', { cls: 'sm', id: k.id, v: k.rsv }) : G.btn('Copy', 'rdp.kCopy', { cls: 'sm', id: k.id })) + (!k.rsv && G.canEdit() ? G.btn('Ubah', 'rdp.kEdit', { cls: 'sm', id: k.id }) + (k.status === 'Baru' ? G.btn('Dikerjakan', 'rdp.kSt', { cls: 'sm', id: k.id, v: 'Dikerjakan' }) : '') + (buka(k) ? G.btn('Selesai', 'rdp.kSt', { cls: 'sm primary', id: k.id, v: 'Selesai' }) : '') : '') + '</div></div>';
  }
  function tabKerja(j) {
    var x = D.k, a = semuaK().filter(function (k) { return k.jenis === j; }), b = a.filter(buka), l = (x.st === 'buka' ? b : a.filter(function (k) { return k.status === x.st; })).filter(function (k) { return !x.q || G.match(x.q, [k.lokasi, k.keluhan, k.pelapor, k.pelaksana]); }).sort(function (p, q) { return (q.tgl + q.id).localeCompare(p.tgl + p.id); });
    var ct = function (s) { return a.filter(function (k) { return k.status === s; }).length; };
    if (j === 'AC' && !a.length) return '';
    return '<div class="card card-pad"><div class="kepala"><h4 class="section-title">Request ' + nmJ(j) + '</h4>' + (a.length ? G.btn('Export Excel', 'rdp.kExcel', { cls: 'sm', v: j }) : '') + '</div>' + (a.length ? G.chips([['buka', 'Berjalan', b.length], ['Selesai', 'Selesai', ct('Selesai')], ['Batal', 'Batal', ct('Batal')]], x.st, 'rdp.kF') : '') + (l.length ? '<div class="kerja-list">' + l.map(kartuKerja).join('') + '</div>' : '<p class="muted small" style="margin:14px 0 0">' + (a.length ? 'Tidak ada request di bagian ini.' : 'Belum ada request ' + nmJ(j) + '. Catat lewat tombol Request di atas atau dari halaman tiap rumah.') + '</p>') + '</div>';
  }
  function drawerKerja(k) {
    var h = k.rdp ? rm(k.rdp) : null, lok = G.uniq(rumah().map(function (z) { return z.alamat; }).concat(ac().filter(function (c) { return !c.rdp; }).map(function (c) { return c.lokasi; })));
    D.draf = k;
    G.drawer('Ubah request ' + nmJ(k.jenis), h ? esc(h.alamat) : '', '<form data-sub="rdp.kSimpan" data-id="' + esc(k.id) + '"><div class="fleet-form">' + G.fld('Tanggal', G.inp('w_tgl', k.tgl, { type: 'date', attr: 'required' })) + G.fld('Prioritas', G.sel('w_prio', ['Biasa', 'Mendesak'], k.prio)) +
      G.fld('Lokasi', G.inp('w_lokasi', k.lokasi, { list: 'w_ll', attr: 'required', chg: 'rdp.wLokasi', ph: 'Ketik alamat atau nama kantor' }) + '<datalist id="w_ll">' + lok.map(function (z) { return '<option value="' + esc(z) + '">'; }).join('') + '</datalist>', 'wide') + (k.jenis === 'AC' ? '<div class="wide" id="w_acbox">' + pilihAc(k.lokasi, k.ac) + '</div>' : '') +
      G.fld('Keluhan / pekerjaan', '<textarea class="input" id="w_keluhan" rows="3" required>' + esc(k.keluhan) + '</textarea>', 'wide') + G.fld('Pelapor', G.inp('w_pelapor', k.pelapor)) + G.fld('No. HP pelapor', G.inp('w_hp', G.hp(k.hp), { mode: 'tel' })) + G.fld('Pelaksana', G.inp('w_pelaksana', k.pelaksana)) + G.fld('Status', G.sel('w_status', ST, k.status)) + G.fld('Tindakan / hasil', G.inp('w_tindakan', k.tindakan), 'wide') +
      '<div class="fleet-actions"><button class="btn primary" type="submit">Simpan</button></div></div></form>');
  }
  function acDi(lok) { var h = rumah().filter(function (z) { return z.alamat === lok; })[0]; return ac().filter(function (c) { return h ? c.rdp === h.id : c.lokasi === lok; }); }
  function pilihAc(lok, cur) { var a = acDi(lok); return G.fld('Unit AC', G.sel('w_ac', [['', a.length ? 'Belum tahu unitnya' : 'Tidak ada AC tercatat di lokasi ini']].concat(a.map(function (c) { return [c.id, acNama(c) + ' · ' + c.kondisi]; })), cur)); }
  function kerjaBy(id) { return kerja().filter(function (k) { return k.id === id; })[0]; }

  G.routes.rdp = { t: 'Daftar RDP', s: 'Rumah dinas, fasilitas, unit AC, dan request perbaikan', need: ['master'], view: view };
  G.mod.rdp = {
    // Dipakai Beranda
    jenis: JNS, muatKerja: muatKerja, kerja: kerja,
    // Dipakai menu Listrik dan AC serta Perbaikan LTC. Isian awal permohonan dari penghuni rumahnya
    pemohon: function (h) {
      var o = { lok: h.alamat }, p = h.nama ? penghuni(h) : null;
      if (p && p.pasti) { o.fungsi = p.p.fungsi; o.user = p.p.nama; } else if (p) { o.user = h.nama; o.manual = true; if (G.fungsiList([]).indexOf(h.fungsi) >= 0) o.fungsi = h.fungsi; } return o;
    },
    // Reservasi dalam bentuk request perbaikan. menu = asalnya, beda(r) = jenis dan isian lain
    dariRsv: function (R, menu, beda) {
      var by = {}, l = R.semua(); if (l.length) rumah().forEach(function (h) { by[h.alamat] = h.id; });
      return l.map(function (r) { var s = r.sls || {}; return Object.assign({ id: r.id, rsv: menu, tgl: r.tgl, prio: r.prio ? 'Mendesak' : 'Biasa', lokasi: r.lok, rdp: by[r.lok] || '', ac: '', keluhan: R.rinci(r).join('; '), pelapor: r.user, hp: r.hp, pelaksana: r.pic || '', status: r.status === 'Terjadwal' ? 'Baru' : r.status, tindakan: s.ket || '', selesai: r.status === 'Selesai' ? s.tgl : '' }, beda(r)); });
    },
    // Catatan sebelum menunya ada, untuk bagian bawah Riwayat
    tabelLama: function (l, bln) {
      l = l.filter(function (k) { return k.tgl.slice(0, 7) === bln; }).sort(function (a, b) { return b.tgl.localeCompare(a.tgl); });
      return !l.length ? '' : '<h4 class="section-title" style="margin:18px 0 10px">Catatan lama ' + G.monthName(bln) + ' (' + l.length + ')</h4>' + G.table(['Tanggal', 'Jenis', 'Lokasi', 'Pekerjaan', 'Pelaksana', 'Status'], l.map(function (k) {
        return { act: G.canEdit() ? 'rdp.kEdit' : '', id: k.id, cls: G.canEdit() ? 'clickable' : '', c: ['<b class="nowrap">' + esc(G.fmtShort(k.tgl)) + '</b>', esc(nmJ(k.jenis)), '<b>' + esc(k.lokasi) + '</b>', esc(k.keluhan), esc(k.pelaksana) || G.nol, G.badge(k.status, { Selesai: 'ok', Batal: 'bad' }[k.status] || 'warn')] };
      }));
    },
    // Nama semua lokasi yang bisa diberi inventaris, dan barang yang sudah tercatat di sana
    tempat: function () { return G.uniq(rumah().map(function (h) { return h.alamat; }).concat(lainnya().map(function (x) { return x.lok; }), ac().filter(function (c) { return !c.rdp; }).map(function (c) { return c.lokasi; }))); },
    isiLokasi: function (lok) { var h = rumah().filter(function (z) { return z.alamat === lok; })[0]; return h ? luar(h) : lainnya().filter(function (x) { return x.lok === lok; }); },
    // Perubahan data saat reservasi inventaris selesai, diubah, atau batal: barangnya dicatat di lokasinya, src = reservasinya
    taruh: function (r, lama) {
      var ch = {}, jd = r.status === 'Selesai', dl = !!lama && lama.status === 'Selesai', b = !jd ? [] : (r.b || []).map(function (x) { return { id: G.uid('L'), n: x.n, q: x.r != null ? x.r : x.q, s: x.s || '', ket: 'Reservasi No. ' + r.no, src: r.id }; }).filter(function (x) { return x.q > 0; });
      function diRumah(s) { return rumah().some(function (h) { return h.alamat === s; }); }
      if (!jd && !dl) return ch; var lk = [jd ? r.lok : '', dl ? lama.lok : ''].filter(Boolean);
      if (lk.some(diRumah)) ch.rdp = function (l) { return l.map(function (h) { var a = luar(h), z = a.filter(function (x) { return x.src !== r.id; }); if (h.alamat === r.lok) z = z.concat(b); return z.length === a.length && !(h.alamat === r.lok && b.length) ? h : G.cap(Object.assign({}, h, { luar: z })); }); };
      if (lk.some(function (s) { return !diRumah(s); })) ch.inventaris = function (l) { return l.filter(function (x) { return x.src !== r.id; }).concat(diRumah(r.lok) ? [] : b.map(function (x) { return Object.assign({ lok: r.lok }, x); })); };
      return ch;
    },
    invN: function (el) { D.inv.n = el.value; D.invl = 60; G.render(); }, invT: function (el) { D.inv.t = el.value; D.invl = 60; G.render(); }, invQ: function (el) { D.inv.q = el.value; D.invl = 60; G.renderKeep(el); }, invLagi: function () { D.invl += 120; G.renderKeep(); },
    invBuka: function (el) { drawerInv(el.getAttribute('data-id') || ''); },
    invReq: function (el) { var h = rm(el.getAttribute('data-id') || ''), l = el.getAttribute('data-v'); return G.mod.atk.mulai(h ? G.mod.rdp.pemohon(h) : l ? { lok: l } : {}); },
    invSimpan: function (el) {
      var lama = el.getAttribute('data-id'), lok = G.val('iv_lok'), er = '', b = bacaBarang(el, lainnya(), function (s) { er = er || s; });
      if (!lok) return G.toast('Isi lokasinya', true); if (rumah().some(function (h) { return G.norm(h.alamat) === G.norm(lok); })) return G.toast(lok + ' rumah dinas. Isi barangnya di tab Rumah', true);
      if (lok !== lama && lainnya().some(function (x) { return x.lok === lok; })) return G.toast(lok + ' sudah ada. Buka dari daftarnya untuk menambah barang', true); if (!lama && !b.length) er = er || 'Isi barangnya'; if (er) return G.toast(er, true);
      return tulis({ inventaris: function (l) { return l.filter(function (x) { return !lama || x.lok !== lama; }).concat(b.map(function (x) { return Object.assign({}, x, { lok: lok }); })); } }, 'Inventaris tersimpan');
    },
    invExcel: function () { return G.excel('Inventaris GS ' + G.today(), [{ nama: 'Inventaris', judul: 'DATA INVENTARIS GENERAL SERVICE - RANTAU FIELD', kolom: [['No', 6], ['Lokasi', 30], ['Penghuni', 28], ['Barang', 34], ['Jumlah', 9], ['Satuan', 10], ['Sumber', 16], ['Keterangan', 28]], baris: saringInv().map(function (z, i) { return [i + 1, z.lok, z.h ? z.h.nama : '', z.x.n, z.x.q, z.x.s, z.sk, z.x.ket || '']; }) }]); },
    rumah: rumah, acAktif: ac, unitAc: unitAc, acNama: acNama, acDi: acDi, ubahKondisiAc: ubahKondisiAc, penghuni: penghuni,
    terbuka: function () { return kerja().filter(buka); }, keKerja: function (el) { D.tab = el.getAttribute('data-v'); D.k = { st: 'buka', q: '' }; location.hash = '#/rdp'; },
    tab: function (el) { D.tab = el.getAttribute('data-v'); G.render(); }, buka: function (el) { drawerRumah(el.getAttribute('data-id')); }, tambah: function () { drawerRumah(''); },
    // Nama jalan ditebak dari alamatnya
    hAlamat: function (el) { var j = $('#h_jalan'), a = ' ' + G.norm(el.value) + ' '; if (!j.value) j.value = G.uniq(rumah().map(function (h) { return h.jalan; })).filter(function (x) { return a.indexOf(' ' + G.norm(x) + ' ') >= 0; }).sort(function (p, q) { return q.length - p.length; })[0] || ''; },
    kead: function (el) { D.x.kead = el.getAttribute('data-v'); D.x.kond = D.x.fas = ''; D.lim = 60; G.render(); }, kond: function (el) { D.x.kond = el.getAttribute('data-v'); D.x.kead = D.x.fas = ''; D.lim = 60; G.render(); },
    fLuar: function (el) { D.x.fas = el.value; D.lim = 60; G.render(); },
    fFas: function () { D.x.fas = D.x.fas === '1' ? '' : '1'; D.x.kead = D.x.kond = ''; D.lim = 60; G.render(); },
    fasSemua: function (el) { G.$$('[data-f]', el.closest('form')).forEach(function (c) { c.checked = true; }); },
    luarTambah: function () { $('#fLuar').insertAdjacentHTML('beforeend', barisLuar({ q: 1, s: 'Unit' })); $('.luar-row:last-child [data-l="n"]', $('#fLuar')).focus(); $('#fLuarN').textContent = G.$$('.luar-row').length; },
    luarHapus: function (el) { el.closest('.luar-row').remove(); $('#fLuarN').textContent = G.$$('.luar-row').length; },
    fasSimpan: async function (el) {
      var id = el.getAttribute('data-id'), a = {}, b, sk = {}, er = '', f = fasil(rm(id)), cek = G.$$('[data-f]', el), lp = [], sm = {}; cek.forEach(function (c) { a[c.getAttribute('data-f')] = c.checked; });
      function nm(s) { return G.norm(String(s).replace(/\(.*?\)/g, ' ')); }
      ((f && f.l) || []).forEach(function (x) { sk[nm(x.z.n)] = 1; });
      b = bacaBarang(el, luar(rm(id)), function (s) { er = er || s; }); b.forEach(function (o) { if (sk[nm(o.n)]) er = er || o.n + ' sudah ada di daftar SK GM rumah ini, cukup dicentang'; });
      if (er) return G.toast(er, true);
      // Inventaris yang mencentang fasilitas tidak tampil sebagai baris, jadi disimpan kembali. Centang yang dilepas berarti barangnya sudah tidak ada
      if (f && f.l) {
        f.l.forEach(function (x) { if (!a[x.z.id] && x.ada) lp = lp.concat(x.brg); });
        f.l.forEach(function (x) { if (x.brg.length && x.t >= x.q && x.brg.every(function (z) { return lp.indexOf(z) < 0; })) sm[x.z.id] = 1; if (/\(AC\)/.test(x.z.n) && x.t >= x.q) sm[x.z.id] = 1; });
        b = luar(rm(id)).filter(function (x) { return f.sisa.indexOf(x) < 0 && lp.indexOf(x) < 0; }).concat(b);
      }
      // Barang SK GM di luar daftar PRL ini (mis. dari penghuni sebelumnya) tetap tercatat
      if (await tulis({ rdp: function (l) { return l.map(function (h) { if (h.id !== id) return h; var f = Object.assign({}, h.fas), o = { luar: b }; Object.keys(a).forEach(function (k) { if (a[k] && !sm[k]) f[k] = 1; else delete f[k]; }); return G.cap(Object.assign({}, h, o, cek.length ? { fas: f, fasAt: new Date().toISOString(), fasBy: G.me() } : {})); }); } }, 'Fasilitas tersimpan', false)) drawerRumah(id);
    },
    hubung: async function (el) { var id = el.getAttribute('data-id'), p = el.getAttribute('data-v'); if (await tulis({ rdp: function (l) { return l.map(function (h) { return h.id === id ? G.cap(Object.assign({}, h, { pid: p })) : h; }); } }, 'Penghuni terhubung ke Data Pekerja', false)) drawerRumah(id); },
    hubungPilih: function (el) { var f = el.closest('.drawer, #drawer').querySelector('form[data-sub="rdp.simpan"]'); if (el.value) return G.mod.rdp.hubung({ getAttribute: function (k) { return k === 'data-id' ? f.getAttribute('data-id') : el.value; } }); },
    kePekerja: function () { G.closeDrawer(); location.hash = '#/pekerja'; },
    fJalan: function (el) { D.x.jalan = el.value; D.lim = 60; G.render(); }, fStatus: function (el) { D.x.status = el.value; D.lim = 60; G.render(); }, fKond: function (el) { D.x.kond = el.value; D.lim = 60; G.render(); }, q: function (el) { D.x.q = el.value; D.lim = 60; G.renderKeep(el); }, lagi: function () { D.lim += 120; G.renderKeep(); },
    acK: function (el) { D.ac.kond = el.getAttribute('data-v'); D.acl = 60; G.render(); }, acA: function (el) { D.ac.area = el.value; D.acl = 60; G.render(); }, acQ: function (el) { D.ac.q = el.value; D.acl = 60; G.renderKeep(el); }, acLagi: function () { D.acl += 120; G.renderKeep(); },
    acEdit: function (el) { drawerAc(el.getAttribute('data-id'), el.getAttribute('data-v')); },
    simpan: function (el) {
      var id = el.getAttribute('data-id'), n = {}; ['alamat', 'jalan', 'keadaan', 'kondisi', 'nama', 'perusahaan', 'fungsi', 'status', 'jenis', 'bangunan', 'ket'].forEach(function (k) { n[k] = G.val('h_' + k); });
      if ((rm(id) || {}).alamat !== n.alamat && rumah().some(function (z) { return z.id !== id && G.norm(z.alamat) === G.norm(n.alamat); })) return G.toast(n.alamat + ' sudah ada di daftar', true);
      if (n.keadaan === 'Terisi' && !n.nama) return G.toast('Isi nama penghuni, atau ubah keadaan menjadi Kosong', true);
      if (n.keadaan === 'Kosong') n.nama = n.perusahaan = n.fungsi = n.status = n.jenis = '';
      return tulis({ rdp: function (l) { if (!id) return l.concat([G.cap(Object.assign({ id: G.uid('H'), no: l.reduce(function (a, z) { return Math.max(a, z.no || 0); }, 0) + 1, log: [] }, n))]); return l.map(function (h) { if (h.id !== id) return h; var log = h.log || []; if (h.nama !== n.nama && h.nama) log = log.concat([{ nama: h.nama, perusahaan: h.perusahaan, status: h.status, at: new Date().toISOString() }]); return G.cap(Object.assign({}, h, n, { log: log }, h.pid && h.nama !== n.nama ? { pid: '' } : {})); }); } }, 'Data rumah tersimpan');
    },
    // AC baru diminta lewat form Listrik dan AC, lalu masuk ke data ini sesudah terpasang
    acTambah: function (el) { return G.mod.listrik.mulai('AC', rm(el.getAttribute('data-id') || ''), null, true); },
    acSimpan: function (el) {
      var id = el.getAttribute('data-id'), n = { lokasi: G.val('c_lokasi'), rdp: G.val('c_rdp'), area: G.val('c_area'), pk: G.val('c_pk'), kondisi: G.val('c_kondisi'), aktif: true };
      return tulis({ ac: function (l) { if (!id) return l.concat([G.cap(Object.assign({ id: G.uid('AC'), no: l.reduce(function (a, c) { return Math.max(a, c.no || 0); }, 0) + 1, log: [], aktif: true }, n))]); return ubahKondisiAc(id, n.kondisi)(l).map(function (c) { return c.id === id ? G.cap(Object.assign({}, c, n)) : c; }); } }, 'Data AC tersimpan');
    },
    acNon: async function (el) { var id = el.getAttribute('data-id'); if (await G.ask('Nonaktifkan AC ini?', 'AC tidak dihitung lagi. Datanya tetap tersimpan.', 'Nonaktifkan', true)) return tulis({ ac: function (l) { return l.map(function (c) { return c.id === id ? G.cap(Object.assign({}, c, { aktif: false })) : c; }); } }, 'AC dinonaktifkan'); },
    req: function (el) {
      var id = el.getAttribute('data-id') || '', j = el.getAttribute('data-v'), h = rm(id), a = unitAc(id); if (a && a.rdp) h = rm(a.rdp);
      return j === 'Sipil' ? G.mod.perbaikan.mulai(h) : G.mod.listrik.mulai(j, h, a);
    },
    wLokasi: function (el) { if ($('#w_acbox')) $('#w_acbox').innerHTML = pilihAc(el.value.trim(), ''); },
    kEdit: function (el) { drawerKerja(kerjaBy(el.getAttribute('data-id'))); }, kCopy: function (el) { return G.copy(teksKerja(kerjaBy(el.getAttribute('data-id'))), 'Request tersalin'); }, kF: function (el) { D.k.st = el.getAttribute('data-v'); G.render(); },
    kSimpan: function (el) {
      var id = el.getAttribute('data-id'), lama = id ? kerjaBy(id) : null, lok = G.val('w_lokasi'), h = rumah().filter(function (z) { return z.alamat === lok; })[0], st = G.val('w_status');
      var n = { jenis: D.draf.jenis, tgl: G.val('w_tgl'), prio: G.val('w_prio'), lokasi: lok, rdp: h ? h.id : '', ac: G.val('w_ac') || '', keluhan: G.val('w_keluhan'), pelapor: G.val('w_pelapor'), hp: G.val('w_hp').replace(/\D/g, ''), pelaksana: G.val('w_pelaksana'), status: st, tindakan: G.val('w_tindakan'), selesai: st === 'Selesai' ? (lama && lama.selesai) || G.today() : '' };
      var nid = id || G.uid('W'), ch = {};
      if (lama && kf(lama.tgl) !== kf(n.tgl)) ch[kf(lama.tgl)] = function (l) { return l.filter(function (k) { return k.id !== nid; }); };
      ch[kf(n.tgl)] = function (l) { return l.filter(function (k) { return k.id !== nid; }).concat([G.cap(Object.assign({}, lama || { dibuat: new Date().toISOString() }, n, { id: nid }))]); };
      if (!lama && n.ac && unitAc(n.ac).kondisi === 'Baik') ch.ac = ubahKondisiAc(n.ac, 'Rusak');
      if (st === 'Selesai' && (!lama || lama.status !== 'Selesai') && n.ac) ch.ac = ubahKondisiAc(n.ac, 'Baik');
      return tulis(ch, 'Request ' + n.jenis + ' tersimpan');
    },
    kSt: function (el) {
      var k = kerjaBy(el.getAttribute('data-id')), st = el.getAttribute('data-v'), ch = {};
      ch[kf(k.tgl)] = function (l) { return l.map(function (z) { return z.id === k.id ? G.cap(Object.assign({}, z, { status: st, selesai: st === 'Selesai' ? G.today() : '' })) : z; }); };
      if (st === 'Selesai' && k.ac) ch.ac = ubahKondisiAc(k.ac, 'Baik');
      return tulis(ch, st === 'Selesai' && k.ac ? 'Selesai. Kondisi AC diubah menjadi Baik.' : 'Status diubah: ' + st);
    },
    excel: function () { return G.excel('Data RDP Rantau ' + G.today(), [{ nama: 'RDP', judul: 'DATA RUMAH DINAS PERUSAHAAN - RANTAU FIELD', kolom: [['No', 6], ['Alamat', 30], ['Nama', 28], ['Perusahaan', 30], ['Fungsi', 22], ['Status', 14], ['Jenis', 14], ['Keadaan', 11], ['Bangunan', 16], ['Kondisi', 15], ['Keterangan', 26], ['PRL', 7], ['Kelas SK GM', 18], ['Fasilitas wajib', 14], ['Sudah ada', 11], ['Belum ada', 60], ['Di luar SK GM', 40]], baris: saring().map(function (h) { var f = fasil(h) || {}, l = f.l; return [h.no, h.alamat, h.nama, h.perusahaan, h.fungsi, h.status, h.jenis, h.keadaan, h.bangunan, h.kondisi, h.ket, f.prl || '', f.kelas || '', l ? l.length : '', l ? f.n : '', l ? l.filter(function (z) { return !z.ada; }).map(function (z) { return z.z.n + ' ' + z.q + ' ' + z.z.s; }).join(', ') : '', luarSk(h).map(function (z) { return z.n + ' ' + G.nf(z.q) + ' ' + z.s; }).join(', ')]; }) },
      { nama: 'Fasilitas', judul: 'FASILITAS RUMAH DINAS - SK GM DAN DI LUAR SK GM', kolom: [['No', 6], ['Alamat', 30], ['Penghuni', 28], ['PRL', 7], ['Barang', 34], ['Jumlah', 9], ['Satuan', 10], ['Sumber', 16], ['Keadaan', 12], ['Keterangan', 26]], baris: saring().reduce(function (o, h) { var f = fasil(h) || {}; return o.concat((f.l || []).map(function (z) { return [h.no, h.alamat, h.nama, f.prl || '', z.z.n, z.q, z.z.s, 'SK GM', z.ada ? 'Ada' : 'Belum ada', z.brg.map(barang).join(', ')]; }), luarSk(h).map(function (z) { return [h.no, h.alamat, h.nama, f.prl || '', z.n, z.q, z.s, f.l ? 'Di luar SK GM' : 'Inventaris', 'Ada', z.ket || '']; })); }, []) }]); },
    acExcel: function () { var ta = akhirAc(); return G.excel('Data AC Rantau ' + G.today(), [{ nama: 'AC', judul: 'PEMETAAN UNIT AC - RANTAU FIELD', kolom: [['No', 6], ['Lokasi', 32], ['Alamat RDP', 30], ['Fungsi / Area', 32], ['PK', 7], ['Kondisi', 13], ['Terakhir dikerjakan', 19]], baris: ac().map(function (c) { return [c.no, c.lokasi, c.rdp && rm(c.rdp) ? rm(c.rdp).alamat : '', c.area, +c.pk || c.pk, c.kondisi, G.tglX(ta[c.id])]; }) }]); },
    kExcel: function (el) { var j = el.getAttribute('data-v'); return G.excel('Request ' + nmJ(j) + ' ' + G.today(), [{ nama: 'Request ' + nmJ(j), judul: 'REQUEST ' + (j === 'Sipil' ? '' : 'PERBAIKAN ') + nmJ(j).toUpperCase(), kolom: [['No', 6], ['Tanggal', 13], ['Lokasi', 32], ['Unit', 16], ['Keluhan', 40], ['Prioritas', 11], ['Pelapor', 24], ['No. HP', 16], ['Pelaksana', 24], ['Status', 12], ['Tindakan', 34], ['Tanggal selesai', 18]], baris: semuaK().filter(function (k) { return k.jenis === j; }).sort(function (a, b) { return a.tgl.localeCompare(b.tgl); }).map(function (k, i) { return [i + 1, G.tglX(k.tgl), k.lokasi, k.ac && unitAc(k.ac) ? acNama(unitAc(k.ac)) : '', k.keluhan, k.prio, k.pelapor, G.hp(k.hp), k.pelaksana, k.status, k.tindakan, G.tglX(k.selesai)]; }) }]); }
  };
})(typeof self !== 'undefined' ? self : this);
