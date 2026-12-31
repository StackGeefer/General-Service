/*
 * ATK & Inventaris: permohonan barang kantor dan rumah dinas, memakai mesin js/reservasi.js.
 *  - atk-daftar          : daftar barang (terenkripsi) [{ id, jns: 'atk' | 'inventaris', g: kelompok, n, s: satuan, h: harga satuan, th: tahun harga bila lama, stok }]
 *                          stok yang belum diisi tidak punya nilai, jadi tampil sebagai tanda -
 *  - reservasi-atk-YYYY  : lok = ruangan atau lokasi barangnya, b[].lk = keterangan barang
 */
(function (root) {
  'use strict';
  var G = root.GS, esc = G.esc, S = { bln: '' }, NAMA = { atk: 'ATK', inventaris: 'Inventaris' };

  function daftar(k) { return (DB.peek('atk-daftar') || []).filter(function (x) { return x.jns === k && x.aktif !== false; }); }
  function atur(bln) { bln = bln || S.bln || G.today().slice(0, 7); return { k: '', ttd: G.atur('layanan', bln).ttd }; }
  function jenis(o, ph, satuan) {
    return Object.assign({ barang: true, stok: 'atk.stok', tambah: '+ Tulis sendiri', prio: true, mohon: true, harga: true, katalogT: 'Pilih barang', barisT: 'Barang yang diminta', katalogKosong: 'Belum ada barang dipilih.',
      katalog: function () { return daftar(o.k); }, baru: { q: 1 }, pdf: function (r, d) { return R.mohon(r, d); },
      kolom: [{ k: 'n', t: 'Nama barang', w: 6, hp: 5, wajib: true }, { k: 'lk', t: ph, w: 6 }, { k: 'q', t: 'Jumlah', w: 2, num: true }, { k: 's', t: 'Satuan', w: 2, saran: satuan }, { k: 'h', t: 'Harga satuan', w: 2, num: true }] }, o);
  }
  var R = G.rsv.daftar({
    id: 'atk', nama: 'ATK & Inventaris', ket: 'Permohonan alat tulis kantor dan inventaris', data: ['atk-daftar'], perlu: ['rdp'], area: [], atur: atur, tanpaSpk: true,
    jenis: [
      jenis({ k: 'atk', t: 'ATK', kepala: function () { return 'Alat tulis kantor (ATK)'; }, cariPh: 'Cari, mis. kertas, pulpen, map…', lok: 'Untuk ruangan', lokPh: 'Boleh dikosongkan' }, 'Keterangan, mis. warna', ['Pcs', 'Rim', 'Kotak', 'Pack', 'Set', 'Blok']),
      jenis({ k: 'inventaris', t: 'Inventaris', kepala: function () { return 'Inventaris'; }, cariPh: 'Cari, mis. meja, kursi, lemari…', lok: 'Lokasi', lokPh: 'Ketik ruangan kantor atau alamat RDP', lokWajib: true, saranLok: function () { return G.mod.rdp.rumah().map(function (h) { return h.alamat; }); } }, 'Keterangan, mis. pengganti yang rusak', ['Unit', 'Set', 'Pcs'])
    ],
    lokasi: function () { return []; },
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

  G.mod.atk = { bln: function (el) { S.bln = el.getAttribute('data-v'); G.render(); }, muat: function () { return R.muat(); }, stok: stok, stokSimpan: stokSimpan };
})(typeof self !== 'undefined' ? self : this);
