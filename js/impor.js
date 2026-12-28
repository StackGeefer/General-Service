/*
 * Perbarui dari Excel: Data Pekerja, Data Kendaraan, dan driver.
 * Isi file dibandingkan dengan data sekarang, lalu ditinjau dulu. Yang disimpan hanya yang dicentang, dan tidak ada yang dihapus.
 */
(function (root) {
  'use strict';
  var G = root.GS, esc = G.esc, AZ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''), HURUF = AZ.concat(AZ.map(function (a) { return 'A' + a; })), SEMUA = 'Centang semua', KOSONG = 'Kosongkan', pilih = null, sumber = null;

  function beda(a, b) { return G.norm(a) !== G.norm(b); }
  function jadi(k, a, b) { return k + ' ' + (a ? a + ' menjadi ' : '') + (b || 'dikosongkan'); }
  function gab(a) { return esc(a.filter(Boolean).join(' · ')); }
  function aktif(l) { return l.filter(function (x) { return x.aktif !== false; }); }
  // SELURUHNYA KAPITAL atau seluruhnya kecil menjadi Awal Kata
  function kapital(s) { return s === s.toUpperCase() || s === s.toLowerCase() ? s.toLowerCase().replace(/(^|[^a-z])[a-z]/g, function (c) { return c.toUpperCase(); }) : s; }

  // ---------- Membaca file ----------
  // Kolom dikenali dari judulnya, jadi urutannya boleh berbeda. Kolom yang tidak ada di file tidak ikut di hasilnya
  function tabel(o, kol, wajib) {
    var h = null, l = [], K = Object.keys(kol);
    G.xlsx.baris(o, function (r, x) {
      if (h) { var p = {}; Object.keys(h).forEach(function (k) { p[k] = x(h[k]); }); l.push(p); return; }
      var c = {}; HURUF.forEach(function (a) { var v = String(x(a)); K.forEach(function (k) { if (!c[k] && kol[k].test(v)) c[k] = a; }); });
      if (wajib.every(function (k) { return c[k]; })) h = c;
    });
    return l;
  }
  // Sheet pertama yang kolomnya lengkap dan ada isinya
  async function cariTabel(bk, kol, wajib, rapi) {
    for (var i = 0; i < bk.length; i++) { var l = rapi(tabel(await bk[i].sel(), kol, wajib)); if (l.length) return { l: l, sheet: bk[i].nama }; }
    return null;
  }
  async function bukaFile(el, baca) {
    var f = el.files[0]; el.value = ''; if (!f) return null; G.loading('Membaca ' + f.name + '…');
    try { return Object.assign(await baca((await G.xlsx(f)).filter(function (s) { return !s.sembunyi; })), { file: f.name }); } catch (e) { G.toast(e.message, true); return null; } finally { G.loading(false); }
  }

  // ---------- Meninjau dan menyimpan ----------
  // kel: [{ k, judul, l, on: bawaannya dicentang, ket, isi: x -> [nama, keterangan] }]. Hasil: fungsi yang membaca pilihan yang dicentang
  function tinjau(judul, sub, act, kel) {
    G.drawer(judul, esc(sub), '<form class="impor" data-sub="' + act + '">' + kel.filter(function (g) { return g.l.length; }).map(function (g) {
      return '<div><div class="kepala"><h4 class="section-title">' + g.judul + ' (' + g.l.length + ')</h4>' + (g.l.length > 3 ? G.btn(g.on ? KOSONG : SEMUA, 'impor.semua', { cls: 'sm', v: g.k }) : '') + '</div>' + (g.ket ? '<p class="small muted" style="margin:0 0 8px">' + g.ket + '</p>' : '') + '<div class="plist">' + g.l.map(function (x, i) {
        var z = g.isi(x); return '<label class="pl"><input type="checkbox" data-imp="' + g.k + '" value="' + i + '"' + (g.on ? ' checked' : '') + '><span>' + esc(z[0]) + '<small class="muted">' + z[1] + '</small></span></label>';
      }).join('') + '</div></div>';
    }).join('') + '<div class="toolbar formfoot"><button class="btn primary" type="submit">Terapkan yang dicentang</button></div></form>');
    pilih = function () { var c = {}; kel.forEach(function (g) { c[g.k] = []; }); G.$$('#drawer [data-imp]').forEach(function (e) { var k = e.getAttribute('data-imp'); if (e.checked) c[k].push(kel.filter(function (g) { return g.k === k; })[0].l[+e.value]); }); return c; };
  }
  G.mod.impor = { semua: function (el) { var l = G.$$('#drawer [data-imp="' + el.getAttribute('data-v') + '"]'), on = l.some(function (e) { return !e.checked; }); l.forEach(function (e) { e.checked = on; }); el.textContent = on ? KOSONG : SEMUA; } };
  // [[daftar, kata]] menjadi "2 ditambahkan, 1 diperbarui"
  function hitung(a) { return a.filter(function (x) { return x[0].length; }).map(function (x) { return x[0].length + ' ' + x[1]; }).join(', '); }
  async function tulis(ch, label, msg) {
    G.loading('Menyimpan…');
    try { await DB.save(ch, label); G.closeDrawer(); G.toast(msg); G.render(); return true; } catch (e) { G.toast('Belum tersimpan. ' + e.message, true); return false; } finally { G.loading(false); }
  }
  function perId(l) { var o = {}; l.forEach(function (x) { o[x.id] = x; }); return o; }
  // Pasangkan isi file dengan data sekarang. Aturan yang paling ketat dipakai lebih dulu, yang masih aktif didahulukan
  function pasangkan(l, data, aturan) {
    var sisa = data.slice().sort(function (p, q) { return (p.aktif === false) - (q.aktif === false); }), pas = [];
    aturan.forEach(function (cocok) { l.forEach(function (x, i) { if (pas[i]) return; var j = sisa.findIndex(function (p) { return cocok(x, p); }); if (j >= 0) pas[i] = sisa.splice(j, 1)[0]; }); });
    return { pas: pas, sisa: aktif(sisa) };
  }

  // ---------- Data Pekerja ----------
  var KP = { nama: /^nama( pekerja| karyawan| lengkap)?$/i, fungsi: /^fungsi$/i, jabatan: /^jabatan$/i, posisi: /^posisi$/i, level: /^level/i, prl: /^prl/i }, NMK = { fungsi: 'Fungsi', jabatan: 'Jabatan', posisi: 'Posisi', level: 'Level', prl: 'PRL' };
  function sama(p, q) { return !beda(p.nama, q.nama) && p.fungsi === q.fungsi && (p.jabatan || '') === (q.jabatan || ''); }
  function rapiPekerja(a) {
    return a.reduce(function (l, p) {
      Object.keys(p).forEach(function (k) { p[k] = String(p[k]).trim(); });
      if (G.norm(p.nama) && p.fungsi && !l.some(function (q) { return sama(p.jabatan ? p : Object.assign({}, p, { jabatan: q.jabatan }), q); })) l.push(p); return l;
    }, []);
  }
  // Jabatan yang kosong di file berarti tidak diketahui, bukan dihapus. Dua orang bisa bernama sama, jadi fungsi dan jabatannya ikut dicocokkan
  function bandingPekerja(l, kini) {
    var o = { baru: [], ubah: [], tidak: [] }, z = pasangkan(l, kini, [sama, function (x, p) { return !beda(x.nama, p.nama) && x.fungsi === p.fungsi; }, function (x, p) { return !beda(x.nama, p.nama); }]);
    l.forEach(function (x, i) {
      var p = z.pas[i], b = {}, t = []; if (!p) return o.baru.push(x);
      ['fungsi', 'jabatan', 'level', 'prl', 'posisi'].forEach(function (k) { var v = x[k]; if (v === undefined || v === (p[k] || '') || (!v && !(k === 'posisi' && t.length))) return; b[k] = v; t.push(jadi(NMK[k], p[k], v)); });
      if (p.aktif === false) t.push('Aktif lagi'); if (t.length) o.ubah.push({ id: p.id, nama: p.nama, b: b, t: t, s: p.sebut });
    });
    o.tidak = z.sisa; return o;
  }
  Object.assign(G.mod.pekerja, {
    impor: async function (el) {
      var d = await bukaFile(el, async function (bk) { var t = await cariTabel(bk, KP, ['nama', 'fungsi'], rapiPekerja); if (!t) throw new Error('Kolom Nama dan Fungsi tidak ditemukan di file ini.'); return t; }), o; if (!d) return;
      o = bandingPekerja(d.l, (DB.peek('master') || {}).pekerja || []); if (!o.baru.length && !o.ubah.length && !o.tidak.length) return G.toast('Tidak ada perubahan. ' + d.l.length + ' nama di file ini sudah sama.');
      tinjau('Perbarui Data Pekerja', d.file + ', ' + d.l.length + ' nama', 'pekerja.terapkan', [
        { k: 'baru', judul: 'Pekerja baru', l: o.baru, on: true, isi: function (x) { return [x.nama, gab([x.fungsi, x.jabatan, x.posisi])]; } },
        { k: 'ubah', judul: 'Berubah', l: o.ubah, on: true, isi: function (x) { return [x.nama, gab(x.t) + (x.s && x.b.fungsi ? '<br>Sebutan di Copy KRP masih ' + esc(x.s) + '. Periksa setelah disimpan.' : '')]; } },
        { k: 'tidak', judul: 'Tidak ada di Excel', l: o.tidak, ket: 'Centang yang sudah pindah. Namanya tidak muncul lagi di pilihan, tetapi datanya tetap tersimpan.', isi: function (p) { return [p.nama, gab([p.fungsi, p.jabatan])]; } }]);
    },
    terapkan: function () {
      var c = pilih(), t = hitung([[c.baru, 'ditambahkan'], [c.ubah, 'diperbarui'], [c.tidak, 'dinonaktifkan']]); if (!t) return G.toast('Belum ada nama yang dicentang', true);
      return tulis({ master: function (m) {
        var id = perId(m.pekerja);
        c.baru.forEach(function (x) { if (!m.pekerja.some(function (p) { return sama(x, p); })) m.pekerja.push(Object.assign({ id: G.uid('P'), jabatan: '', posisi: '', level: '', sebut: '', unit: '', aktif: true }, x)); });
        c.ubah.forEach(function (x) { if (id[x.id]) Object.assign(id[x.id], x.b, { aktif: true }); }); c.tidak.forEach(function (x) { if (id[x.id]) id[x.id].aktif = false; });
        return m;
      } }, 'data pekerja', 'Data Pekerja: ' + t);
    }
  });

  // ---------- Data Kendaraan dan driver ----------
  // Tiga file yang dikenali: daftar operasi kendaraan dari vendor, data My Trucking, dan hasil Export Excel dari halaman ini
  var KU = { id: /^(no\.? ?lambung|unit)$/i, nopol: /^no\.? ?polisi$/i, jenis: /^jenis( kendaraan)?$/i, driver: /^driver$/i, alokasi: /^alokasi$/i, kondisi: /^kondisi( mobil)?$/i, rusak: /^kerusakan$/i, ganti: /^mobil pengganti$/i, ket: /^keterangan( mobil)?$/i };
  var KD = { nama: /^(name|nama)$/i, hp: /^(phonenum|no\.? ?hp)$/i, sim: /^(simexpirydate|sim berlaku sampai)$/i, posisi: /^position$/i, field: /^field$/i };
  function plat(s) { var m = String(s).toUpperCase().match(/\b([A-Z]{1,2}) ?(\d{1,4}) ?([A-Z]{1,3})\b/); return m ? m.slice(1).join(' ') : ''; }
  function rapiUnit(a) {
    return a.reduce(function (l, p) {
      Object.keys(KU).forEach(function (k) { p[k] = String(p[k] == null ? '' : p[k]).trim(); });
      var id = p.id.toUpperCase().replace(/\s+/g, ''), ok = /^(operasi|siap|ready|standby|baik)/i.test(p.kondisi), rs = p.kondisi && !ok; if (!/^[A-Z]+-?\d+$/.test(id) || l.some(function (x) { return x.id === id; })) return l;
      l.push({ id: id, nopol: plat(p.nopol) || p.nopol.toUpperCase(), jenis: kapital(p.jenis), driver: p.driver.split(/\s+-\s+|\s*[,;/]\s*/).filter(Boolean), alokasi: p.alokasi.replace(/^Asst\. /i, 'Asst '), kondisi: ok ? 'Operasi' : rs ? 'Rusak' : '',
        rusak: rs ? p.rusak || p.kondisi : '', ganti: rs && !/pengganti rusak/i.test(p.ket) ? plat(p.ganti) : '', ket: p.ket }); return l;
    }, []);
  }
  function tglSel(v) { return typeof v === 'number' ? G.xlsx.tgl(v) : /^\d{4}-\d\d-\d\d/.test(v) ? v.slice(0, 10) : ''; }
  function rapiDriver(a) {
    return a.filter(function (p) { return G.norm(p.nama) && (!p.posisi || /^driver$/i.test(p.posisi)) && (!p.field || /rantau/i.test(p.field)); }).map(function (p) { return { nama: kapital(String(p.nama)), hp: String(p.hp).replace(/\D/g, '').replace(/^(62|(?=8))/, '0'), sim: tglSel(p.sim) }; });
  }
  // File vendor menambah satu sheet tiap pembaruan, mis. "24 Desember 2026". Yang dipakai tanggal terbaru
  function tglSheet(s) {
    var m = s.toLowerCase().match(/(\d{1,2})\s*([a-z]+)\s*(\d{4})/), b = m && [[/^ja/, 1], [/^fe/, 2], [/^mar/, 3], [/^ap/, 4], [/^me|^may/, 5], [/^jun/, 6], [/^jul/, 7], [/^a[gu]/, 8], [/^se/, 9], [/^o/, 10], [/^no/, 11], [/^de/, 12]].filter(function (x) { return x[0].test(m[2]); })[0];
    return b ? m[3] + '-' + ('0' + b[1]).slice(-2) + '-' + ('0' + m[1]).slice(-2) : '';
  }

  // Nama driver di file vendor sering disingkat atau beda ejaan, mis. "Angga PS" atau "Saiful A". Nilai kemiripan 0 sampai 1
  function jarak(a, b) {
    var d = [], i, j; for (j = 0; j <= b.length; j++) d[j] = j;
    for (i = 1; i <= a.length; i++) { var s = d[0]; d[0] = i; for (j = 1; j <= b.length; j++) { var t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, s + (a[i - 1] === b[j - 1] ? 0 : 1)); s = t; } }
    return d[b.length];
  }
  function dekat(x, y) {
    var n = Math.min(x.length, y.length), j; if (x === y) return 1; if (n < 3) return x[0] === y[0] ? .7 : 0; if (n > 3 && (x.indexOf(y) === 0 || y.indexOf(x) === 0)) return .9;
    j = jarak(x, y); return j <= (n > 5 ? 2 : 1) ? 1 - j * .2 : 0;
  }
  function kata(s) { return G.norm(s).split(' ').filter(function (x) { return x && x !== 'm' && x !== 'al'; }); }
  function mirip(a, b) {
    var p = kata(a), q = kata(b), n = 0;
    p.forEach(function (x) { var m = 0, k = -1; q.forEach(function (y, i) { var v = dekat(x, y); if (v > m) { m = v; k = i; } }); n += m; if (k >= 0) q.splice(k, 1); });
    return p.length ? n / p.length - q.length * .01 : 0; // kata yang tersisa hanya menentukan bila nilainya seri
  }
  // Nama paling mirip. Kalau ada dua yang sama mirip, tidak ditebak
  function terdekat(n, l, batas) { var a = l.map(function (x) { return [mirip(n, x), x]; }).sort(function (p, q) { return q[0] - p[0]; }); return a.length && a[0][0] >= batas && (a.length < 2 || a[0][0] > a[1][0]) ? a[0][1] : ''; }
  // Driver tetap unit itu didahulukan, lalu semua driver. Yang tidak dikenal ditulis apa adanya
  function kenali(l, tetap, semua) {
    var sisa = tetap.slice();
    return l.map(function (n) {
      var c = semua.filter(function (x) { return !beda(x, n); })[0] || terdekat(n, sisa, .45) || terdekat(n, semua, .75) || kapital(n);
      sisa = sisa.filter(function (x) { return x !== c; }); return c;
    });
  }
  function bandingUnit(l, kini, drv) {
    var o = { ubaru: [], uubah: [], utidak: [] }, id = perId(kini);
    l.forEach(function (x) {
      var u = id[x.id], b = {}, t = [], d = G.uniq(kenali(x.driver, u ? u.driver : [], drv)), asing = d.filter(function (n) { return drv.indexOf(n) < 0 && !(u && u.driver.indexOf(n) >= 0); });
      if (!u) return o.ubaru.push({ id: x.id, isi: Object.assign({}, x, { driver: d, kondisi: x.kondisi || 'Operasi', aktif: true }), t: [x.nopol, x.jenis, x.alokasi, d.join(', '), x.rusak], asing: asing });
      function ubah(k, nm, v) { if (v && beda(v, u[k])) { b[k] = v; t.push(jadi(nm, u[k], v)); } }
      ubah('nopol', 'No. polisi', x.nopol); ubah('jenis', 'Jenis', x.jenis);
      if (x.kondisi && x.kondisi !== u.kondisi) { b.kondisi = x.kondisi; b.rusak = x.rusak; t.push(x.rusak ? 'Siap jalan menjadi ' + x.rusak : 'Siap jalan lagi'); if (!x.rusak) { b.ganti = ''; if (!x.ket) b.ket = ''; } } else if (G.norm(x.rusak) !== 'rusak') ubah('rusak', 'Kerusakan', x.rusak);
      if (x.rusak && beda(x.ganti, u.ganti)) { b.ganti = x.ganti; t.push(x.ganti ? jadi('Mobil pengganti', u.ganti, x.ganti) : 'Mobil pengganti ' + u.ganti + ' tidak ada lagi'); }
      ubah('alokasi', 'Alokasi', x.alokasi); ubah('ket', 'Keterangan', x.ket);
      if (d.length && d.slice().sort().join('|') !== u.driver.slice().sort().join('|')) { b.driver = d; t.push(jadi('Driver', u.driver.join(', '), d.join(', '))); }
      if (u.aktif === false) t.push('Aktif lagi'); if (t.length) o.uubah.push({ id: u.id, b: b, t: t, asing: asing });
    });
    o.utidak = l.length ? aktif(kini).filter(function (u) { return !l.some(function (x) { return x.id === u.id; }); }) : []; return o;
  }
  // Nama yang sudah ada di web dipertahankan. Yang diperbarui nomor HP dan masa berlaku SIM
  function bandingDriver(l, kini) {
    var o = { dbaru: [], dubah: [], dtidak: [] }, z = pasangkan(l, kini, [function (x, d) { return !beda(x.nama, d.nama); }, function (x, d) { return x.hp && x.hp === d.hp && mirip(x.nama, d.nama) >= .45; }, function (x, d) { return mirip(x.nama, d.nama) >= .85; }]);
    l.forEach(function (x, i) {
      var d = z.pas[i], b = {}, t = []; if (!d) return o.dbaru.push(x);
      if (x.hp && x.hp !== d.hp) { b.hp = x.hp; t.push(jadi('No. HP', G.hp(d.hp), G.hp(x.hp))); } if (x.sim && x.sim !== d.sim) { b.sim = x.sim; t.push(jadi('SIM sampai', G.fmtShort(d.sim), G.fmtShort(x.sim))); }
      if (d.aktif === false) t.push('Aktif lagi'); if (t.length) o.dubah.push({ id: d.id, nama: d.nama, b: b, t: t });
    });
    o.dtidak = l.length ? z.sisa : []; return o;
  }
  async function bacaArmada(bk) {
    var urut = bk.map(function (s, i) { return { s: s, t: tglSheet(s.nama), i: i }; }).sort(function (a, b) { return b.t.localeCompare(a.t) || b.i - a.i; }).map(function (x) { return x.s; });
    var u = await cariTabel(urut, KU, ['id', 'kondisi'], rapiUnit), d = await cariTabel(bk, KD, ['nama', 'hp', 'sim'], rapiDriver);
    if (!u && !d) throw new Error('File ini tidak berisi daftar kendaraan atau driver. Kolom yang dicari: No. Lambung dan Kondisi Mobil, atau Name, PhoneNum, dan SimExpiryDate.');
    return { u: u ? u.l : [], d: d ? d.l : [], sheet: u && bk.length > 1 && tglSheet(u.sheet) ? u.sheet : '' };
  }
  // Tanggal file vendor yang terakhir dimasukkan, supaya terlihat seberapa baru kondisi kendaraannya
  function catatSumber(m) { if (sumber) m.armada = G.cap({ tgl: sumber.tgl }); return m; }
  Object.assign(G.mod.krp, {
    uImpor: async function (el) {
      var x = await bukaFile(el, bacaArmada), m = DB.peek('master') || {}, isi = [], o, kel; if (!x) return;
      o = bandingDriver(x.d, m.driver || []); Object.assign(o, bandingUnit(x.u, DB.peek('unit') || [], aktif(m.driver || []).concat(o.dbaru).map(function (d) { return d.nama; })));
      if (x.u.length) isi.push(x.u.length + ' kendaraan'); if (x.d.length) isi.push(x.d.length + ' driver');
      function tu(z) { return [z.id, gab(z.t) + (z.asing.length ? '<br>Driver baru: ' + esc(z.asing.join(', ')) + '. Isi nomor HP-nya di tab Driver.' : '')]; }
      function td(z) { return [z.nama, gab(z.t || [G.hp(z.hp), z.sim ? 'SIM sampai ' + G.fmtShort(z.sim) : ''])]; }
      kel = [{ k: 'ubaru', judul: 'Kendaraan baru', l: o.ubaru, on: true, isi: tu }, { k: 'uubah', judul: 'Kendaraan yang berubah', l: o.uubah, on: true, isi: tu },
        { k: 'utidak', judul: 'Kendaraan yang tidak ada di Excel', l: o.utidak, ket: 'Centang yang sudah tidak dipakai. Unitnya tidak muncul lagi di pilihan, tetapi datanya tetap tersimpan.', isi: function (u) { return [u.id, gab([u.nopol, u.jenis, u.alokasi])]; } },
        { k: 'dbaru', judul: 'Driver baru', l: o.dbaru, on: true, isi: td }, { k: 'dubah', judul: 'Driver yang berubah', l: o.dubah, on: true, isi: td }, { k: 'dtidak', judul: 'Driver yang tidak ada di Excel', l: o.dtidak, ket: 'Centang yang sudah tidak bertugas. Datanya tetap tersimpan.', isi: td }];
      sumber = x.u.length && x.sheet ? { tgl: tglSheet(x.sheet) } : null;
      if (!kel.some(function (g) { return g.l.length; })) { isi = 'Tidak ada perubahan. ' + isi.join(' dan ') + ' di file ini sudah sama.'; return sumber && sumber.tgl > ((m.armada || {}).tgl || '') ? tulis({ master: catatSumber }, 'data kendaraan', isi) : G.toast(isi); }
      tinjau('Perbarui Data Kendaraan', x.file + (x.sheet ? ', sheet ' + x.sheet : '') + ', ' + isi.join(' dan '), 'krp.uTerapkan', kel);
    },
    uTerapkan: async function () {
      var c = pilih(), ch = {}, t = hitung([[c.ubaru.concat(c.dbaru), 'ditambahkan'], [c.uubah.concat(c.dubah), 'diperbarui'], [c.utidak.concat(c.dtidak), 'dinonaktifkan']]), nm = G.uniq(c.ubaru.reduce(function (a, x) { return a.concat(x.isi.driver); }, c.uubah.reduce(function (a, x) { return a.concat(x.b.driver || []); }, []))).filter(function (n) { return !((DB.peek('master') || {}).driver || []).some(function (d) { return !beda(d.nama, n); }); }); if (!t) return G.toast('Belum ada yang dicentang', true);
      if (c.ubaru.length || c.uubah.length || c.utidak.length) ch.unit = function (l) {
        var id = perId(l); c.uubah.forEach(function (x) { if (id[x.id]) G.cap(Object.assign(id[x.id], x.b, { aktif: true })); }); c.utidak.forEach(function (x) { if (id[x.id]) G.cap(id[x.id]).aktif = false; });
        return l.concat(c.ubaru.filter(function (x) { return !id[x.id]; }).map(function (x) { return G.cap(Object.assign({}, x.isi)); }));
      };
      // Driver baru yang hanya tertulis di daftar kendaraan ikut didaftarkan, supaya bisa dipilih untuk unit lain
      if (sumber || nm.length || c.dbaru.length || c.dubah.length || c.dtidak.length) ch.master = function (m) {
        var id = perId(m.driver); function ada(n) { return m.driver.some(function (d) { return !beda(d.nama, n); }); }
        c.dubah.forEach(function (x) { if (id[x.id]) G.cap(Object.assign(id[x.id], x.b, { aktif: true })); }); c.dtidak.forEach(function (x) { if (id[x.id]) G.cap(id[x.id]).aktif = false; });
        c.dbaru.concat(nm.map(function (n) { return { nama: n, hp: '', sim: '' }; })).forEach(function (x) { if (!ada(x.nama)) m.driver.push(G.cap({ id: G.uid('D'), nama: x.nama, hp: x.hp, sim: x.sim, aktif: true })); }); return catatSumber(m);
      };
      if (await tulis(ch, 'data kendaraan', 'Data Kendaraan: ' + t)) return G.mod.krp.cekRequest();
    }
  });
})(typeof self !== 'undefined' ? self : this);
