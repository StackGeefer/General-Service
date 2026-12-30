/*
 * Perbaikan LTC: permohonan perbaikan sipil dan material rumah dinas, memakai mesin js/reservasi.js.
 *  - perbaikan-daftar          : daftar pekerjaan dan material kontrak (terenkripsi) [{ id, jns, g: kelompok, n, s: satuan, h: harga satuan }]
 *  - reservasi-perbaikan-YYYY  : lok = alamat rumah dinas, huni = penghuninya saat permohonan dibuat, b[].lk = bagian rumah
 * Reservasinya ikut tampil di Daftar RDP lewat G.mod.perbaikan.kerja(). Request sipil sebelum menu ini ada di kerja-YYYY (js/rdp.js).
 */
(function (root) {
  'use strict';
  var G = root.GS, esc = G.esc, S = { bln: '' };

  function rdp() { return G.mod.rdp; }
  function rumah(a) { return rdp().rumah().filter(function (h) { return h.alamat === a; })[0]; }
  function daftar(k) { return (DB.peek('perbaikan-daftar') || []).filter(function (x) { return x.jns === k && x.aktif !== false; }); }
  function atur(bln) { bln = bln || S.bln || G.today().slice(0, 7); return { k: G.rsv.kontrak(/sipil/i, bln), ttd: G.atur('layanan', bln).ttd }; }
  function jenis(o, ph, satuan) {
    return Object.assign({ tambah: '+ Tulis sendiri', lok: 'RDP', lokPh: 'Ketik jalan atau nomor rumah', lokWajib: true, lokDulu: true, saranLok: function () { return rdp().rumah().map(function (h) { return h.alamat; }); },
      jam: true, prio: true, pic: 'Pelaksana', mohon: true, harga: true, katalog: function () { return daftar(o.k); }, baru: { q: 1 }, pdf: function (r, d) { return R.mohon(r, d); },
      kolom: [{ k: 'n', t: o.t, w: 6, hp: 5, wajib: true }, { k: 'lk', t: ph, w: 6 }, { k: 'q', t: 'Jumlah', w: 2, num: true }, { k: 's', t: 'Satuan', w: 2, saran: satuan }, { k: 'h', t: 'Harga satuan', w: 2, num: true }] }, o);
  }
  var R = G.rsv.daftar({
    id: 'perbaikan', nama: 'Perbaikan LTC', ket: 'Permohonan perbaikan dan material rumah dinas', data: ['perbaikan-daftar'], perlu: ['rdp'], area: [], atur: atur, tanpaSpk: true,
    jenis: [
      jenis({ k: 'jasa', t: 'Pekerjaan', p: 'Perbaikan', kepala: function () { return 'Perbaikan LTC'; }, katalogT: 'Pilih pekerjaan', cariPh: 'Cari, mis. kran, atap, cat…', barisT: 'Pekerjaan yang diminta', katalogKosong: 'Belum ada pekerjaan dipilih.' }, 'Bagian rumah, mis. kamar mandi depan', ['m2', 'm3', "m'", 'Unit', 'Bh', 'Kg', 'Set', 'Lot']),
      jenis({ k: 'material', t: 'Material', kepala: function () { return 'Material RDP'; }, katalogT: 'Pilih material', cariPh: 'Cari, mis. kompor, kasur…', barisT: 'Material yang diminta', katalogKosong: 'Belum ada material dipilih.' }, 'Keterangan, mis. untuk kamar utama', ['Unit', 'Set', 'Pcs'])
    ],
    lokasi: function () { return []; },
    lengkapi: function (r) { var h = rumah(r.lok); r.huni = h ? h.nama || '' : ''; },
    info: function (f) {
      var h = rumah(f.lok), a = [], l = f.lok ? R.semua().filter(function (r) { return r.lok === f.lok && r.id !== f.id && r.status === 'Terjadwal'; }) : [];
      if (h) a.push((h.nama ? 'Penghuni ' + h.nama + (h.status ? ', ' + h.status : '') : 'Rumah ini tercatat kosong') + (h.kondisi && h.kondisi !== 'Baik' ? ', kondisi ' + h.kondisi : ''));
      else if (f.lok) a.push('Alamat ini belum ada di Daftar RDP');
      if (l.length) a.push('Masih ada ' + l.length + ' permohonan yang belum selesai di rumah ini (No. ' + l.map(function (r) { return r.no; }).join(', ') + ')');
      return a.length ? '<div class="note">' + a.map(function (s) { return esc(s) + '.'; }).join(' ') + '</div>' : '';
    },
    riwayat: async function () {
      await rdp().muatKerja(); var t = R.bulan(S.bln).reduce(function (a, r) { return a + R.nilai(r); }, 0);
      return { ket: t ? 'Perkiraan biaya ' + G.rp(t) : '', tab: '<span class="spacer"></span>' + R.tombol(S.bln), isi: R.riwayat(S.bln) + rdp().tabelLama(lama(), S.bln) };
    }
  });
  G.rsv.bulan(S, 'perbaikan');
  function lama() { return rdp().kerja().filter(function (k) { return k.jenis === 'Sipil'; }); }

  G.mod.perbaikan = {
    bln: function (el) { S.bln = el.getAttribute('data-v'); G.render(); },
    muat: function () { return R.muat(); }, lama: lama,
    kerja: function () { return rdp().dariRsv(R, 'perbaikan', function () { return { jenis: 'Sipil' }; }); },
    // Dari Daftar RDP: rumah dan penghuninya langsung terisi
    mulai: function (h) { return R.mulai(Object.assign({ jns: 'jasa' }, h ? rdp().pemohon(h) : {})); }
  };
})(typeof self !== 'undefined' ? self : this);
