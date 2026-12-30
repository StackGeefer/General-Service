/*
 * Listrik dan AC: reservasi perbaikan dan pemasangan listrik serta AC, memakai mesin js/reservasi.js.
 *  - listrik-daftar         : daftar pekerjaan kedua kontrak (terenkripsi) [{ id, jns, g: kelompok, n, s: satuan, h: harga satuan, sf: Penambahan untuk unit baru dan perlengkapan, pk }]
 *  - reservasi-listrik-YYYY : lok = alamat rumah dinas atau nama kantor, b[].i = unit AC (data ac), atau 'baru:1.5' untuk AC baru 1,5 PK
 *  - AC baru yang selesai dipasang masuk ke data ac, ditandai rsv = id reservasi. Reservasi lama menyimpan ukurannya di b[].pk dan jenisnya di sft
 * Reservasinya ikut tampil di Daftar RDP lewat G.mod.listrik.kerja(). Request lama sebelum menu ini ada di kerja-YYYY (js/rdp.js).
 */
(function (root) {
  'use strict';
  var G = root.GS, esc = G.esc, S = { bln: '' };
  // Pekerjaan rutin tidak mengubah kondisi unit AC. Selain itu, unitnya Rusak sampai pekerjaannya selesai
  var RUTIN = /^(cuci|servis|service|buka|tutup|pasang|pemasangan|selang|bongkar|pindah|relokasi|cek|periksa|tes|tangga|ac (split|standing))|kulkas/i;
  // Untuk peminta yang belum tahu pekerjaan persisnya. Tidak ada di kontrak, jadi tanpa harga
  var UMUM = 'Umum, di luar daftar kontrak', KELUHAN = {
    listrik: ['Listrik padam', 'Lampu mati', 'Stop kontak rusak', 'Saklar rusak', 'MCB sering turun', 'Kabel atau instalasi rusak', 'Pasang panel box', 'Tambah daya'],
    ac: ['AC tidak dingin', 'AC mati', 'AC menetes', 'AC berisik', 'Cuci AC', 'Pindah AC']
  };
  // Dari tombol Tambah AC di Daftar RDP, unit baru ditaruh paling atas
  function daftar(jns) {
    var l = (DB.peek('listrik-daftar') || []).filter(function (x) { return x.jns === jns && x.aktif !== false; });
    if ((R.form() || {}).baruDulu) l = l.filter(function (x) { return x.sf === 'Penambahan'; }).concat(l.filter(function (x) { return x.sf !== 'Penambahan'; }));
    return l.concat(KELUHAN[jns].map(function (n) { return { id: 'u-' + n, jns: jns, g: UMUM, n: n, s: jns === 'ac' ? 'Unit' : 'Titik' }; }));
  }
  // Unit untuk pekerjaan yang baru dicentang: sama dengan baris sebelumnya, atau satu-satunya AC di lokasi itu
  function unitAwal(f, x) {
    var l = f.lok ? rdp().acDi(f.lok) : [], t = f.b.map(function (z) { return z.i; }).filter(rdp().unitAc).pop() || f.iAwal || (l.length === 1 ? l[0].id : '');
    if (x.sf === 'Penambahan') return x.pk ? 'baru:' + x.pk : '';
    return /kulkas/i.test(x.n) || !l.some(function (u) { return u.id === t; }) ? '' : t;
  }

  function rdp() { return G.mod.rdp; }
  function tempat() { return G.uniq(rdp().rumah().map(function (h) { return h.alamat; }).concat(rdp().acAktif().filter(function (a) { return !a.rdp; }).map(function (a) { return a.lokasi; }))); }
  function unit(x) { return x.i ? rdp().unitAc(x.i) : null; }
  function pkBaru(x) { return /^baru:/.test(x.i || '') ? x.i.slice(5) : x.i ? '' : x.pk || ''; }
  function ukuran(x) { var p = pkBaru(x); return unit(x) ? '(' + unitTxt(x) + ')' : p && !/\bPK\b/.test(x.n) ? '(' + p + ' PK)' : ''; }
  function unitTxt(x) { var a = unit(x); return a ? rdp().acNama(a) : ''; }
  // Pilihan unit AC di lokasi yang sedang diisi, lalu ukuran untuk AC baru
  function pilihUnit(v) {
    var f = R.form() || {}, l = rdp().acDi(f.lok || ''), a = v && rdp().unitAc(v); if (a && !l.some(function (u) { return u.id === v; })) l = l.concat([a]);
    return [['', l.length ? 'Unit AC…' : 'Unit belum tercatat']].concat(l.map(function (u) { return [u.id, rdp().acNama(u) + ' · ' + u.kondisi]; })).concat([{ g: 'AC baru', o: G.uniq(['0.5', '1', '1.5', '2', '2.5', '3', '5'].concat(/^baru:/.test(v || '') ? v.slice(5) : [])).map(function (p) { return ['baru:' + p, 'AC baru ' + p + ' PK']; }) }]);
  }
  function atur(bln, jns) { bln = bln || S.bln || G.today().slice(0, 7); return { k: jns ? G.rsv.kontrak(jns === 'ac' ? /\bAC\b/i : /listrik/i, bln) : '', ttd: G.atur('layanan', bln).ttd }; }
  function berubah(r) {
    return r.jns !== 'ac' ? [] : G.uniq((r.b || []).filter(function (x) { return x.i && !RUTIN.test(x.n) && (r.status === 'Terjadwal' || (r.status === 'Selesai' && x.r > 0)); }).map(function (x) { return x.i; })).map(function (id) { return [id, r.status === 'Selesai' ? 'Baik' : 'Rusak']; }).filter(function (z) { var a = rdp().unitAc(z[0]); return a && (z[1] === 'Baik' ? a.kondisi !== 'Baik' : a.kondisi === 'Baik'); });
  }
  // Unit baru, satu per jumlah yang terpasang
  function unitBaru(r) {
    var o = []; if (r.jns !== 'ac') return o;
    (r.b || []).forEach(function (x, i) { var n = r.status === 'Selesai' ? x.r != null ? x.r : x.q : r.status === 'Terjadwal' ? x.q : 0; var p = pkBaru(x); if (p) for (var a = 0; a < Math.floor(+n || 0); a++) o.push({ id: 'A' + r.id + '-' + i + '-' + a, pk: String(p).replace(/\s*pk$/i, '') }); });
    return o;
  }
  // Data AC mengikuti hasil reservasinya. Bila hasilnya berkurang atau dijadwalkan lagi, unitnya dinonaktifkan
  function catatBaru(r) {
    var u = r.status === 'Selesai' ? unitBaru(r) : [], h = rdp().rumah().filter(function (z) { return z.alamat === r.lok; })[0], d = rdp().acDi(r.lok)[0];
    if (r.jns !== 'ac' || (!u.length && !(r.id && rdp().acAktif().some(function (a) { return a.rsv === r.id; })))) return null;
    return function (l) {
      var ada = {}, no = l.reduce(function (a, c) { return Math.max(a, c.no || 0); }, 0);
      l = l.map(function (a) { if (a.rsv !== r.id) return a; var x = u.filter(function (z) { return z.id === a.id; })[0]; ada[a.id] = 1; return x ? G.cap(Object.assign({}, a, { pk: x.pk, lokasi: r.lok, rdp: h ? h.id : '', aktif: true })) : a.aktif === false ? a : G.cap(Object.assign({}, a, { aktif: false })); });
      return l.concat(u.filter(function (x) { return !ada[x.id]; }).map(function (x) { return G.cap({ id: x.id, rsv: r.id, no: ++no, lokasi: r.lok, rdp: h ? h.id : '', area: d ? d.area : h ? 'PERUMAHAN / GS' : '', pk: x.pk, kondisi: 'Baik', log: [], aktif: true }); }));
    };
  }
  // Reservasi yang dibuat selagi masih ada pilihan Perbaikan atau Penambahan tetap memakai judulnya
  function judul(apa) { return function (r) { return (r.sft || 'Pekerjaan') + ' ' + apa; }; }
  function jenis(o, unitK) {
    return Object.assign({ tambah: '+ Tulis sendiri', barisT: 'Pekerjaan yang diminta', katalogT: 'Pilih pekerjaan', katalogKosong: 'Belum ada pekerjaan dipilih.', katalog: function () { return daftar(o.k); }, harga: true, lokDulu: true, lok: 'Lokasi', lokPh: 'Ketik alamat rumah dinas atau nama kantor', lokWajib: true, saranLok: tempat, jam: true, prio: true, pic: 'Pelaksana', mohon: true, pdf: function (r, d) { return R.mohon(r, d); },
      kolom: [{ k: 'n', t: 'Pekerjaan', w: 6, hp: 5, wajib: true, saran: function () { return daftar(o.k).map(function (x) { return x.n; }); } }].concat(unitK || [], [{ k: 'lk', t: o.k === 'ac' ? 'Ruangan, mis. kamar depan' : 'Bagian atau ruangan, mis. kamar depan', w: unitK ? 3 : 6, hp: 6 }, { k: 'q', t: 'Jumlah', w: 2, num: true }, { k: 's', t: 'Satuan', w: 2, saran: ['Unit', 'Titik', 'm', 'set', 'Pcs'] }, { k: 'h', t: 'Harga satuan', w: 2, num: true }]) }, o);
  }
  var R = G.rsv.daftar({
    id: 'listrik', nama: 'Listrik dan AC', ket: 'Permohonan perbaikan dan pemasangan listrik serta AC', data: ['rdp', 'ac', 'listrik-daftar'], perlu: ['rdp', 'ac'], area: [], atur: atur, tanpaSpk: true,
    jenis: [
      jenis({ k: 'listrik', t: 'Listrik', kepala: judul('listrik'), cariPh: 'Cari, mis. lampu, saklar, kabel, MCB…', baru: { q: 1 } }),
      jenis({ k: 'ac', t: 'AC', kepala: judul('AC'), cariPh: 'Cari, mis. gas, compressor, remote…', baru: { q: 1 }, isiBaru: function (f, x) { return { i: unitAwal(f, x) }; }, siapkan: function (x) { if (x.pk && !x.i) x.i = 'baru:' + String(x.pk).replace(/\s*pk$/i, ''); delete x.pk; }, ukuran: ukuran, txt: function (x, q) { return (x.n + ' ' + ukuran(x)).trim() + ', ' + G.nf(q) + ' ' + (x.s || '') + (x.lk ? ', ' + x.lk : ''); },
        // Unit dari lokasi sebelumnya dilepas saat lokasinya diganti
        lokUbah: function (f) { var l = rdp().acDi(f.lok); f.b.forEach(function (x) { if (unit(x) && !l.some(function (u) { return u.id === x.i; })) x.i = ''; }); } },
        [{ k: 'i', t: 'Unit AC', w: 3, hp: 6, o: pilihUnit }])
    ],
    lokasi: function () { return []; },
    info: function (f) {
      var h = rdp().rumah().filter(function (z) { return z.alamat === f.lok; })[0], l = f.lok ? rdp().acDi(f.lok) : [], a = [], buka = f.lok ? R.semua().filter(function (r) { return r.lok === f.lok && r.jns === f.jns && r.id !== f.id && r.status === 'Terjadwal'; }) : [], n = berubah(Object.assign({ status: 'Terjadwal' }, f)).length;
      if (h) a.push(h.nama ? 'Penghuni ' + h.nama + (h.status ? ', ' + h.status : '') : 'Rumah ini tercatat kosong');
      if (f.jns === 'ac' && f.lok) a.push(l.length ? l.length + ' AC tercatat di lokasi ini' : 'Belum ada AC tercatat di lokasi ini');
      var bu = unitBaru(Object.assign({ status: 'Terjadwal' }, f)).length; if (bu) a.push(bu + ' AC baru masuk ke Data AC di lokasi ini sesudah pekerjaannya selesai');
      if (n) a.push(n + ' unit ditandai Rusak sampai pekerjaannya selesai');
      if (buka.length) a.push('Masih ada ' + buka.length + ' permohonan ' + (f.jns === 'ac' ? 'AC' : 'listrik') + ' yang belum selesai di lokasi ini (No. ' + buka.map(function (r) { return r.no; }).join(', ') + ')');
      return a.length ? '<div class="note">' + a.map(function (s) { return esc(s) + '.'; }).join(' ') + '</div>' : '';
    },
    // Satu permohonan bisa berisi perbaikan unit lama sekaligus AC baru
    ikut: function (r) { var u = berubah(r), t = catatBaru(r); return t || u.length ? { ac: function (l) { l = u.reduce(function (a, z) { return rdp().ubahKondisiAc(z[0], z[1])(a); }, l); return t ? t(l) : l; } } : {}; },
    riwayat: async function () {
      await rdp().muatKerja(); var j = R.saringan().jns, l = lama().filter(function (k) { return !j || (j === 'ac' ? 'AC' : 'Listrik') === k.jenis; }), t = R.bulan(S.bln).filter(function (r) { return !j || r.jns === j; }).reduce(function (a, r) { return a + R.nilai(r); }, 0);
      return { ket: t ? 'Perkiraan biaya ' + G.rp(t) : '', tab: '<span class="spacer"></span>' + R.tombol(S.bln), isi: R.riwayat(S.bln) + rdp().tabelLama(l, S.bln) };
    }
  });
  G.rsv.bulan(S, 'listrik');
  function lama() { return rdp().kerja().filter(function (k) { return k.jenis === 'AC' || k.jenis === 'Listrik'; }); }

  G.mod.listrik = {
    bln: function (el) { S.bln = el.getAttribute('data-v'); G.render(); },
    muat: function () { return R.muat(); }, lama: lama,
    // Reservasi dalam bentuk request perbaikan, untuk Daftar RDP
    kerja: function () { return rdp().dariRsv(R, 'listrik', function (r) { return { jenis: r.jns === 'ac' ? 'AC' : 'Listrik', acs: r.b.map(function (x) { return x.i; }).filter(rdp().unitAc) }; }); },
    // Dari Daftar RDP: lokasi, unit, dan penghuninya langsung terisi
    mulai: function (j, h, a, baru) {
      var o = { jns: j === 'AC' ? 'ac' : 'listrik', baruDulu: !!baru, lok: a ? a.lokasi : '' }; if (h) Object.assign(o, rdp().pemohon(h));
      if (a) o.iAwal = a.id;
      return R.mulai(o);
    }
  };
})(typeof self !== 'undefined' ? self : this);
