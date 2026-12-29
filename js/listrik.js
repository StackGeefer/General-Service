/*
 * Listrik dan AC: reservasi perbaikan dan pemasangan listrik serta AC, memakai mesin js/reservasi.js.
 *  - reservasi-listrik-YYYY : lok = alamat rumah dinas atau nama kantor, b[].i = unit AC (data ac)
 *  - Penambahan AC yang selesai masuk ke data ac: b[].pk = ukurannya, unitnya ditandai rsv = id reservasi
 * Reservasinya ikut tampil di Daftar RDP lewat G.mod.listrik.kerja(). Request lama sebelum menu ini ada di kerja-YYYY (js/rdp.js).
 */
(function (root) {
  'use strict';
  var G = root.GS, esc = G.esc, S = { bln: '' };
  // Pekerjaan rutin tidak mengubah kondisi unit AC. Selain itu, unitnya Rusak sampai pekerjaannya selesai
  var RUTIN = /^(cuci|servis|service|pasang|bongkar|pindah|relokasi|cek|periksa|tes)/i;

  function rdp() { return G.mod.rdp; }
  function tempat() { return G.uniq(rdp().rumah().map(function (h) { return h.alamat; }).concat(rdp().acAktif().filter(function (a) { return !a.rdp; }).map(function (a) { return a.lokasi; }))); }
  function unit(x) { return x.i ? rdp().unitAc(x.i) : null; }
  function ukuran(x) { return unit(x) ? '(' + unitTxt(x) + ')' : x.pk ? '(' + x.pk + ' PK)' : ''; }
  function unitTxt(x) { var a = unit(x); return a ? rdp().acNama(a) : ''; }
  // Pilihan unit AC di lokasi yang sedang diisi
  function pilihUnit(v) {
    var f = R.form() || {}, l = rdp().acDi(f.lok || ''), a = v && rdp().unitAc(v); if (a && !l.some(function (u) { return u.id === v; })) l = l.concat([a]);
    return [['', l.length ? 'Unit AC…' : 'Unit belum tercatat']].concat(l.map(function (u) { return [u.id, rdp().acNama(u) + ' · ' + u.kondisi]; }));
  }
  function pilihPk(v) { return G.uniq(['0.5', '1', '1.5', '2', '2.5', '3', '5'].concat(v || [])).map(function (p) { return [p, p + ' PK']; }).concat([['', 'Bukan unit AC']]); }
  // Kontrak yang berlaku di bulan itu menurut jenis pekerjaannya, untuk nama perusahaan di laporan bulanan
  function kontrak(jns, bln) {
    var l = (DB.peek('kontrak') || []).filter(function (k) { return (jns === 'ac' ? /\bAC\b/i : /listrik/i).test(k.nama); });
    return (l.filter(function (k) { return (k.mulai || '').slice(0, 7) <= bln && (k.akhir || '9999').slice(0, 7) >= bln; })[0] || l[0] || {}).id || '';
  }
  function atur(bln, jns) { bln = bln || S.bln || G.today().slice(0, 7); return { k: jns ? kontrak(jns, bln) : '', ttd: G.atur('layanan', bln).ttd }; }
  function berubah(r) {
    return r.jns !== 'ac' || r.sft === 'Penambahan' ? [] : G.uniq((r.b || []).filter(function (x) { return x.i && !RUTIN.test(x.n) && (r.status === 'Terjadwal' || (r.status === 'Selesai' && x.r > 0)); }).map(function (x) { return x.i; })).map(function (id) { return [id, r.status === 'Selesai' ? 'Baik' : 'Rusak']; }).filter(function (z) { var a = rdp().unitAc(z[0]); return a && (z[1] === 'Baik' ? a.kondisi !== 'Baik' : a.kondisi === 'Baik'); });
  }
  // Unit baru dari reservasi penambahan, satu per jumlah yang terpasang. Baris tanpa PK bukan unit AC
  function unitBaru(r) {
    var o = []; if (r.jns !== 'ac' || r.sft !== 'Penambahan') return o;
    (r.b || []).forEach(function (x, i) { var n = r.status === 'Selesai' ? x.r != null ? x.r : x.q : r.status === 'Terjadwal' ? x.q : 0; if (x.pk) for (var a = 0; a < Math.floor(+n || 0); a++) o.push({ id: 'A' + r.id + '-' + i + '-' + a, pk: String(x.pk).replace(/\s*pk$/i, '') }); });
    return o;
  }
  // Data AC mengikuti hasil reservasinya. Bila hasilnya berkurang atau dijadwalkan lagi, unitnya dinonaktifkan
  function catatBaru(r) {
    var u = r.status === 'Selesai' ? unitBaru(r) : [], h = rdp().rumah().filter(function (z) { return z.alamat === r.lok; })[0], d = rdp().acDi(r.lok)[0];
    if (r.jns !== 'ac' || r.sft !== 'Penambahan' || (!u.length && !rdp().acAktif().some(function (a) { return a.rsv === r.id; }))) return null;
    return function (l) {
      var ada = {}, no = l.reduce(function (a, c) { return Math.max(a, c.no || 0); }, 0);
      l = l.map(function (a) { if (a.rsv !== r.id) return a; var x = u.filter(function (z) { return z.id === a.id; })[0]; ada[a.id] = 1; return x ? G.cap(Object.assign({}, a, { pk: x.pk, lokasi: r.lok, rdp: h ? h.id : '', aktif: true })) : a.aktif === false ? a : G.cap(Object.assign({}, a, { aktif: false })); });
      return l.concat(u.filter(function (x) { return !ada[x.id]; }).map(function (x) { return G.cap({ id: x.id, rsv: r.id, no: ++no, lokasi: r.lok, rdp: h ? h.id : '', area: d ? d.area : h ? 'PERUMAHAN / GS' : '', pk: x.pk, kondisi: 'Baik', log: [], aktif: true }); }));
    };
  }
  function judul(apa) { return function (r) { return (r.sft || 'Pekerjaan') + ' ' + apa; }; }
  // saran: { Perbaikan: [...], Penambahan: [...] }
  function jenis(o, saran, unitK) {
    return Object.assign({ tambah: 'Tambah pekerjaan', barisT: 'Pekerjaan dan material', lok: 'Lokasi', lokPh: 'Ketik alamat rumah dinas atau nama kantor', lokWajib: true, saranLok: tempat, jam: true, prio: true, pic: 'Pelaksana', mohon: true, sft: ['Perbaikan', 'Penambahan'], pdf: function (r, d) { return R.mohon(r, d); },
      kolom: [{ k: 'n', t: 'Pekerjaan', w: unitK ? 6 : 3, hp: 6, wajib: true, saran: function () { return saran[(R.form() || {}).sft] || []; } }].concat(unitK || [], [{ k: 'q', t: 'Jumlah', w: 1, hp: 2, num: true }, { k: 's', t: 'Satuan', w: 2, hp: 3, saran: ['Unit', 'Titik', 'Meter', 'Set', 'Buah'] }]) }, o);
  }
  var R = G.rsv.daftar({
    id: 'listrik', nama: 'Listrik dan AC', ket: 'Permohonan perbaikan dan pemasangan listrik serta AC', data: ['rdp', 'ac'], perlu: ['rdp', 'ac'], area: [], atur: atur, tanpaSpk: true,
    jenis: [
      jenis({ k: 'listrik', t: 'Listrik', kepala: judul('listrik'), baru: { q: 1, s: 'Titik' } }, { Perbaikan: ['Perbaikan lampu', 'Ganti lampu', 'Perbaikan stop kontak', 'Perbaikan saklar', 'Perbaikan MCB', 'Perbaikan instalasi', 'Listrik padam'], Penambahan: ['Pasang panel box', 'Pasang stop kontak', 'Pasang lampu', 'Pasang saklar', 'Pasang instalasi baru', 'Tambah daya'] }),
      jenis({ k: 'ac', t: 'AC', kepala: judul('AC'), baru: { q: 1, s: 'Unit', pk: '1' }, ukuran: ukuran, txt: function (x, q) { return (x.n + ' ' + ukuran(x)).trim() + ', ' + G.nf(q) + ' ' + (x.s || ''); },
        // Unit dari lokasi sebelumnya dilepas saat lokasinya diganti
        lokUbah: function (f) { var l = rdp().acDi(f.lok); f.b.forEach(function (x) { if (x.i && !l.some(function (u) { return u.id === x.i; })) x.i = ''; }); } },
        { Perbaikan: ['Cuci AC', 'AC tidak dingin', 'AC mati', 'AC menetes', 'Isi freon', 'Perbaikan AC', 'Bongkar AC', 'Pindah AC'], Penambahan: ['Pasang AC baru', 'Tambah unit AC'] }, [{ k: 'i', t: 'Unit AC', w: 3, hp: 6, o: pilihUnit, bila: 'Perbaikan' }, { k: 'pk', t: 'PK', w: 2, hp: 6, o: pilihPk, bila: 'Penambahan' }])
    ],
    lokasi: function () { return []; },
    info: function (f) {
      var h = rdp().rumah().filter(function (z) { return z.alamat === f.lok; })[0], l = f.lok ? rdp().acDi(f.lok) : [], a = [], n = berubah(Object.assign({ status: 'Terjadwal' }, f)).length;
      if (h) a.push(h.nama ? 'Penghuni ' + h.nama + (h.status ? ', ' + h.status : '') : 'Rumah ini tercatat kosong');
      if (f.jns === 'ac' && f.lok) a.push(l.length ? l.length + ' AC tercatat di lokasi ini' : 'Belum ada AC tercatat di lokasi ini');
      var bu = unitBaru(Object.assign({ status: 'Terjadwal' }, f)).length; if (bu) a.push(bu + ' AC baru masuk ke Data AC di lokasi ini sesudah pekerjaannya selesai');
      if (n) a.push(n + ' unit ditandai Rusak sampai pekerjaannya selesai');
      return a.length ? '<div class="note">' + a.map(function (s) { return esc(s) + '.'; }).join(' ') + '</div>' : '';
    },
    ikut: function (r) { var u = berubah(r), t = catatBaru(r); return t ? { ac: t } : u.length ? { ac: function (l) { return u.reduce(function (a, z) { return rdp().ubahKondisiAc(z[0], z[1])(a); }, l); } } : {}; },
    riwayat: async function () {
      await rdp().muatKerja(); var j = R.saringan().jns, l = lama().filter(function (k) { return k.tgl.slice(0, 7) === S.bln && (!j || (j === 'ac' ? 'AC' : 'Listrik') === k.jenis); }).sort(function (a, b) { return b.tgl.localeCompare(a.tgl); });
      return { ket: '', tab: '<span class="spacer"></span>' + R.tombol(S.bln), isi: R.riwayat(S.bln) + (l.length ? '<h4 class="section-title" style="margin:18px 0 10px">Catatan lama ' + G.monthName(S.bln) + ' (' + l.length + ')</h4>' + G.table(['Tanggal', 'Jenis', 'Lokasi', 'Pekerjaan', 'Pelaksana', 'Status'], l.map(function (k) {
        return { act: G.canEdit() ? 'rdp.kEdit' : '', id: k.id, cls: G.canEdit() ? 'clickable' : '', c: ['<b class="nowrap">' + esc(G.fmtShort(k.tgl)) + '</b>', esc(k.jenis), '<b>' + esc(k.lokasi) + '</b>', esc(k.keluhan), esc(k.pelaksana) || G.nol, G.badge(k.status, { Selesai: 'ok', Batal: 'bad' }[k.status] || 'warn')] };
      })) : '') };
    }
  });
  G.rsv.bulan(S, 'listrik');
  function lama() { return rdp().kerja().filter(function (k) { return k.jenis === 'AC' || k.jenis === 'Listrik'; }); }

  G.mod.listrik = {
    bln: function (el) { S.bln = el.getAttribute('data-v'); G.render(); },
    muat: function () { return R.muat(); }, lama: lama,
    // Reservasi dalam bentuk request perbaikan, untuk Daftar RDP
    kerja: function () {
      var by = {}, l = R.semua(); if (l.length) rdp().rumah().forEach(function (h) { by[h.alamat] = h.id; });
      return l.map(function (r) { var s = r.sls || {}; return { id: r.id, rsv: true, jenis: r.jns === 'ac' ? 'AC' : 'Listrik', tgl: r.tgl, prio: r.prio ? 'Mendesak' : 'Biasa', lokasi: r.lok, rdp: by[r.lok] || '', ac: '', acs: r.b.map(function (x) { return x.i; }).filter(Boolean), keluhan: R.rinci(r).join('; '), pelapor: r.user, hp: r.hp, pelaksana: r.pic || '', status: r.status === 'Terjadwal' ? 'Baru' : r.status, tindakan: s.ket || '', selesai: r.status === 'Selesai' ? s.tgl : '' }; });
    },
    // Dari Daftar RDP: lokasi, unit, dan penghuninya langsung terisi
    mulai: function (j, h, a, sft) {
      var o = { jns: j === 'AC' ? 'ac' : 'listrik', sft: sft || (a ? 'Perbaikan' : ''), lok: h ? h.alamat : a ? a.lokasi : '' }, p = h && h.nama ? rdp().penghuni(h) : null;
      if (p && p.pasti) { o.fungsi = p.p.fungsi; o.user = p.p.nama; } else if (h && h.nama) { o.user = h.nama; o.manual = true; if (G.fungsiList([]).indexOf(h.fungsi) >= 0) o.fungsi = h.fungsi; }
      if (j === 'AC') o.b = [{ i: a ? a.id : '', n: sft === 'Penambahan' ? 'Pasang AC baru' : '', lk: '', uk: '', q: 1, s: 'Unit', h: '', pk: '1' }];
      return R.mulai(o);
    }
  };
})(typeof self !== 'undefined' ? self : this);
