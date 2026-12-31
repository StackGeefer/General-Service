/*
 * ATK & Inventaris: permohonan barang kantor dan rumah dinas, memakai mesin js/reservasi.js.
 *  - atk-daftar          : daftar barang (terenkripsi) [{ id, jns: 'atk' | 'inventaris', g: kelompok, n, s: satuan, h: harga satuan, th: tahun harga bila lama, stok }]
 *                          stok yang belum diisi tidak punya nilai, jadi tampil sebagai tanda -
 *  - reservasi-atk-YYYY  : lok = ruangan atau lokasi barangnya, b[].lk = keterangan barang, pot = { id barang: jumlah yang sudah diambil dari stok }
 * Reservasi langsung mengurangi stok. Yang batal atau yang jumlahnya berubah dikembalikan ke stok. Barang yang stoknya belum diisi tidak dihitung.
 * Inventaris yang selesai dikirim dicatat di rumah atau lokasinya lewat G.mod.rdp.taruh().
 */
(function (root) {
  'use strict';
  var G = root.GS, esc = G.esc, S = { bln: '' }, NAMA = { atk: 'ATK', inventaris: 'Inventaris' };

  function semuaB() { return DB.peek('atk-daftar') || []; }
  function daftar(k) { return semuaB().filter(function (x) { return x.jns === k && x.aktif !== false; }); }
  // Di pilihan barang, yang ada stoknya didahulukan
  function pilihan(k) { var l = daftar(k); return l.filter(function (x) { return x.stok > 0; }).concat(l.filter(function (x) { return !(x.stok > 0); })); }
  function bulat(n) { return Math.round(n * 1000) / 1000; }
  // Yang diambil dari stok oleh reservasi r. lama = reservasi sebelum diubah, yang jatahnya masih bisa dipakai lagi
  function ambil(r, lama) {
    var o = {}, pl = (lama && lama.pot) || {}; if (r.status === 'Batal') return o;
    (r.b || []).forEach(function (b) {
      var x = daftar(r.jns).filter(function (z) { return z.n === b.n; })[0], q = +(r.status === 'Selesai' && b.r != null ? b.r : b.q) || 0, sisa;
      if (!x || x.stok == null) return; sisa = x.stok + (pl[x.id] || 0) - (o[x.id] || 0); q = bulat(Math.min(q, Math.max(0, sisa))); if (q > 0) o[x.id] = bulat((o[x.id] || 0) + q);
    });
    return o;
  }
  function atur(bln) { bln = bln || S.bln || G.today().slice(0, 7); return { k: '', ttd: G.atur('layanan', bln).ttd }; }
  function jenis(o, ph, satuan) {
    return Object.assign({ barang: true, stok: 'atk.stok', tambah: '+ Tulis sendiri', prio: true, mohon: true, harga: true, katalogT: 'Pilih barang', barisT: 'Barang yang diminta', katalogKosong: 'Belum ada barang dipilih.',
      katalog: function () { return pilihan(o.k); }, baru: { q: 1 }, pdf: function (r, d) { return R.mohon(r, d); },
      kolom: [{ k: 'n', t: 'Nama barang', w: 6, hp: 5, wajib: true }, { k: 'lk', t: ph, w: 6 }, { k: 'q', t: 'Jumlah', w: 2, num: true }, { k: 's', t: 'Satuan', w: 2, saran: satuan }, { k: 'h', t: 'Harga satuan', w: 2, num: true }] }, o);
  }
  var R = G.rsv.daftar({
    id: 'atk', nama: 'ATK & Inventaris', ket: 'Permohonan alat tulis kantor dan inventaris', data: ['atk-daftar', 'ac'], perlu: ['rdp', 'atk-daftar', 'inventaris'], area: [], atur: atur, tanpaSpk: true,
    jenis: [
      jenis({ k: 'atk', t: 'ATK', kepala: function () { return 'Alat tulis kantor (ATK)'; }, cariPh: 'Cari, mis. kertas, pulpen, map…', lok: 'Untuk ruangan', lokPh: 'Boleh dikosongkan' }, 'Keterangan, mis. warna', ['Pcs', 'Rim', 'Kotak', 'Pack', 'Set', 'Blok']),
      jenis({ k: 'inventaris', t: 'Inventaris', kepala: function () { return 'Inventaris'; }, cariPh: 'Cari, mis. meja, kursi, lemari…', lok: 'Lokasi', lokPh: 'Ketik ruangan kantor atau alamat RDP', lokWajib: true, saranLok: function () { return G.mod.rdp.tempat(); } }, 'Keterangan, mis. pengganti yang rusak', ['Unit', 'Set', 'Pcs'])
    ],
    lokasi: function () { return []; },
    turut: function (r, lama) { return { pot: ambil(r, lama) }; },
    ikut: function (r, lama) {
      var p = r.pot || {}, q = (lama && lama.pot) || {}, d = {}, ch = {}; Object.keys(p).concat(Object.keys(q)).forEach(function (i) { d[i] = bulat((p[i] || 0) - (q[i] || 0)); });
      if (Object.keys(d).some(function (i) { return d[i]; })) ch['atk-daftar'] = function (l) { return l.map(function (x) { return d[x.id] && x.stok != null ? Object.assign({}, x, { stok: Math.max(0, bulat(x.stok - d[x.id])) }) : x; }); };
      return r.jns === 'inventaris' ? Object.assign(ch, G.mod.rdp.taruh(r, lama)) : ch;
    },
    // Barang yang sudah tercatat di lokasinya, lalu yang diambil dari stok gudang dan yang kurang
    info: function (f, j) {
      var w = [], ln = R.satu(f.id), dr = [], kr = [], p = ambil({ jns: f.jns, b: f.b, status: '' }, ln), n = {}, l = j.k === 'inventaris' && f.lok ? G.mod.rdp.isiLokasi(f.lok) : [];
      if (l.length) w.push('Sudah ada di ' + f.lok + ': ' + l.map(function (x) { return x.n + ' ' + G.nf(x.q); }).join(', ') + '.');
      f.b.forEach(function (b) { if (b.n && b.q > 0) n[b.n] = (n[b.n] || 0) + b.q; });
      daftar(j.k).forEach(function (x) {
        if (!n[x.n] || x.stok == null) return; var m = p[x.id] || 0, ss = bulat(x.stok + (((ln || {}).pot || {})[x.id] || 0) - m);
        if (m) dr.push(x.n + ' ' + G.nf(m) + ' (sisa ' + G.nf(ss) + ')'); if (n[x.n] > m) kr.push(x.n + ' kurang ' + G.nf(bulat(n[x.n] - m)));
      });
      if (dr.length) w.push('Diambil dari stok gudang: ' + dr.join(', ') + '.');
      return (w.length ? '<div class="note">' + w.map(function (s) { return '<div>' + esc(s) + '</div>'; }).join('') + '</div>' : '') + (kr.length ? '<div class="note warn">Stok gudang tidak cukup: ' + esc(kr.join(', ')) + '. Permohonan tetap bisa disimpan untuk pengadaan.</div>' : '');
    },
    riwayat: async function () {
      var t = R.bulan(S.bln).reduce(function (a, r) { return a + R.nilai(r); }, 0);
      return { ket: t ? 'Perkiraan biaya ' + G.rp(t) : '', tab: '<span class="spacer"></span>' + R.tombol(S.bln), isi: R.riwayat(S.bln) };
    }
  });
  G.rsv.bulan(S, 'atk');

  // Harga dan stok diisi langsung di daftarnya. Yang dikosongkan berarti belum diketahui
  function angka(v) { return v == null || v === '' ? '' : G.nf(v); }
  function stok(el) {
    var k = el.getAttribute('data-v'), l = daftar(k), g = '';
    if (!l.length) return G.toast('Daftar barangnya belum dimuat', true);
    function kol(x, f, t) { return '<input class="input sm num" inputmode="decimal" data-k="' + f + '" value="' + angka(x[f]) + '" data-asal="' + angka(x[f]) + '" placeholder="' + t + '" aria-label="' + t + ' ' + esc(x.n) + '">'; }
    G.drawer('Harga dan stok ' + NAMA[k], l.length + ' barang', '<form data-sub="atk.stokSimpan" data-v="' + k + '"><div class="dipilih hasil dg" style="max-height:none"><div style="grid-template-columns:minmax(0,1fr) 84px 116px"><b>Barang</b><b style="text-align:right">Stok</b><b style="text-align:right">Harga (Rp)</b></div>' + l.map(function (x) {
      var h = x.g === g ? '' : '<h4 class="section-title" style="margin:14px 12px 4px">' + esc(x.g) + '</h4>'; g = x.g;
      return h + '<div data-id="' + esc(x.id) + '"><span>' + esc(x.n) + '<small class="muted">per ' + esc(x.s) + (x.th ? ', harga ' + x.th : '') + '</small></span>' + kol(x, 'stok', 'stok') + kol(x, 'h', 'harga') + '</div>';
    }).join('') + '</div><div class="fleet-actions" style="margin-top:14px"><button class="btn primary" type="submit">Simpan harga dan stok</button></div></form>');
  }
  async function stokSimpan(el) {
    var ub = {}, salah = false;
    G.$$('[data-id]', el).forEach(function (d) {
      G.$$('[data-k]', d).forEach(function (e) {
        var v = e.value.trim(), n = v === '' ? '' : G.angka(v), f = e.getAttribute('data-k'), id = d.getAttribute('data-id'); e.classList.toggle('salah', v !== '' && !(n >= 0)); if (v !== '' && !(n >= 0)) salah = true;
        if (v !== e.getAttribute('data-asal')) (ub[id] = ub[id] || {})[f] = n;
      });
    });
    if (salah) return G.toast('Angka tidak terbaca. Contoh: 1.250,5', true); if (!Object.keys(ub).length) return G.toast('Belum ada yang diubah', true);
    G.loading('Menyimpan…');
    try {
      // Hanya isian yang diubah yang ditulis, jadi perubahan orang lain di barang lain tidak tertimpa
      await DB.save({ 'atk-daftar': function (l) { return l.map(function (x) { var u = ub[x.id]; if (!u) return x; x = Object.assign({}, x, u); ['h', 'stok'].forEach(function (f) { if (x[f] === '') delete x[f]; }); if ('h' in u) delete x.th; return x; }); } }, 'harga dan stok ' + NAMA[el.getAttribute('data-v')]);
      G.toast('Harga dan stok tersimpan');
    } catch (e) { return G.toast('Belum tersimpan. ' + e.message, true); } finally { G.loading(false); }
    G.closeDrawer(); G.bacaIsian('atk'); return G.render();
  }

  G.mod.atk = {
    // Dari Daftar RDP: rumah dan penghuninya langsung terisi
    mulai: function (o) { return R.mulai(Object.assign({ jns: 'inventaris' }, o)); },
    bln: function (el) { S.bln = el.getAttribute('data-v'); G.render(); }, muat: function () { return R.muat(); }, stok: stok, stokSimpan: stokSimpan };
})(typeof self !== 'undefined' ? self : this);
