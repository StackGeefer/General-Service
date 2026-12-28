/* Data Pekerja per fungsi, dan TKO & Referensi (dokumen PDF terenkripsi). */
(function (root) {
  'use strict';
  var G = root.GS, esc = G.esc, $ = G.$;
  var P = { f: '', q: '' };

  function semua() { return (DB.peek('master') || {}).pekerja || []; }
  function vPekerja(v) {
    var a = semua().filter(function (p) { return p.aktif !== false; }), non = semua().length - a.length, l = (P.f === '-' ? semua().filter(function (p) { return p.aktif === false; }) : a.filter(function (p) { return !P.f || p.fungsi === P.f; })).filter(function (p) { return !P.q || G.match(P.q, [p.nama, p.jabatan, p.fungsi]); });
    var fs = G.fungsiList().filter(function (f) { return a.some(function (p) { return p.fungsi === f; }); }), grup = P.f && P.f !== '-' ? [P.f] : G.fungsiList();
    var rows = []; grup.forEach(function (f) { l.filter(function (p) { return p.fungsi === f; }).sort(function (x, y) { return (x.posisi ? 0 : 1) - (y.posisi ? 0 : 1) || x.nama.localeCompare(y.nama); }).forEach(function (p) { rows.push({ act: G.canEdit() ? 'pekerja.edit' : '', id: p.id, cls: G.canEdit() ? 'clickable' : '', c: ['<b>' + esc(p.nama) + '</b>', G.badge(p.fungsi, 'ro'), esc(p.jabatan), esc(p.posisi || p.level) || G.nol, esc(p.prl) || G.nol, esc(p.sebut) || G.nol] }); }); });
    v.innerHTML = '<div class="toolbar filt">' + G.chips([['', 'Semua', a.length]].concat(fs.map(function (f) { return [f, f, a.filter(function (p) { return p.fungsi === f; }).length]; }), non ? [['-', 'Nonaktif', non]] : []), P.f, 'pekerja.f') + '</div><div class="toolbar filt"><input class="input grow" id="p_q" data-inp="pekerja.q" placeholder="Cari nama atau jabatan…" value="' + esc(P.q) + '">' + G.btn('Export Excel', 'pekerja.excel', { dis: !a.length }) + (G.canEdit() ? '<label class="btn" tabindex="0">Perbarui dari Excel<input type="file" data-chg="pekerja.impor" accept=".xlsx" hidden></label>' + G.btn('Tambah pekerja', 'pekerja.edit', { cls: 'primary' }) : '') + '</div>' +
      G.table(['Nama', 'Fungsi', 'Jabatan', 'Posisi', 'PRL', 'Sebutan di Copy KRP'], rows, 'Tidak ada pekerja yang cocok');
  }
  function drawer(id) {
    var p = semua().filter(function (x) { return x.id === id; })[0] || { nama: '', fungsi: P.f && P.f !== '-' ? P.f : '', jabatan: '', posisi: '', level: '', sebut: '', unit: '', aktif: true };
    G.drawer(p.nama || 'Tambah pekerja', 'Data pekerja', '<form data-sub="pekerja.simpan" data-id="' + esc(id || '') + '"><div class="fleet-form">' + G.fld('Nama', G.inp('p_nama', p.nama, { attr: 'required' }), 'wide') + G.fld('Fungsi', G.inp('p_fungsi', p.fungsi, { list: 'p_fl', attr: 'required' }) + '<datalist id="p_fl">' + G.fungsiList().map(function (f) { return '<option value="' + esc(f) + '">'; }).join('') + '</datalist>') + G.fld('Posisi', G.inp('p_posisi', p.posisi, { ph: 'Mis. Ast. Manager' })) + G.fld('Jabatan', G.inp('p_jabatan', p.jabatan), 'wide') + G.fld('PRL', G.inp('p_prl', p.prl, { mode: 'numeric' }), 'wide', 'Menentukan fasilitas wajib di Daftar RDP') +
      G.fld('Sebutan di Copy KRP', G.inp('p_sebut', p.sebut, { ph: 'Mis. Asst Man WS' }), '', 'Kosong = nama dan fungsi') + G.fld('Kendaraan tetap', G.sel('p_unit', [['', 'Tidak ada']].concat((DB.peek('unit') || []).filter(function (u) { return u.aktif !== false; }).map(function (u) { return [u.id, u.id + ' · ' + u.nopol]; })), p.unit)) +
      (p.ket ? '<p class="wide small muted" style="margin:0">' + esc(p.ket) + '</p>' : '') + '<div class="fleet-actions"><button class="btn primary" type="submit">Simpan</button>' + (id ? (p.aktif === false ? G.btn('Aktifkan lagi', 'pekerja.aktif', { id: id, v: '1' }) : G.btn('Nonaktifkan', 'pekerja.aktif', { id: id, v: '', cls: 'danger' })) : '') + '</div></div></form>');
  }
  async function tulis(fn, msg, label, extra) {
    G.loading('Menyimpan…');
    try { await DB.save(fn, label, extra); G.closeDrawer(); G.toast(msg); G.render(); } catch (e) { G.toast('Belum tersimpan. ' + e.message, true); } finally { G.loading(false); }
  }
  G.routes.pekerja = { t: 'Data Pekerja', s: 'Sumber pilihan Fungsi dan Nama di semua form', need: ['master', 'unit'], view: vPekerja };
  G.mod.pekerja = {
    f: function (el) { P.f = el.getAttribute('data-v'); G.render(); }, q: function (el) { P.q = el.value; G.renderKeep(el); }, edit: function (el) { drawer(el.getAttribute('data-id')); },
    simpan: function (el) {
      var id = el.getAttribute('data-id'), n = { nama: G.val('p_nama'), fungsi: G.val('p_fungsi'), posisi: G.val('p_posisi'), jabatan: G.val('p_jabatan'), prl: G.val('p_prl').replace(/\D/g, ''), sebut: G.val('p_sebut'), unit: G.val('p_unit') };
      var dulu = semua().filter(function (p) { return p.id === id; })[0]; // Yang namanya tidak diubah tetap bisa disimpan
      if ((!dulu || dulu.nama !== n.nama) && semua().some(function (p) { return p.id !== id && p.aktif !== false && p.nama.toLowerCase() === n.nama.toLowerCase(); })) return G.toast('Nama ' + n.nama + ' sudah ada di daftar', true);
      return tulis({ master: function (m) { if (id) m.pekerja = m.pekerja.map(function (p) { return p.id === id ? Object.assign(p, n) : p; }); else m.pekerja.push(Object.assign({ id: G.uid('P'), level: '', aktif: true }, n)); return m; } }, n.nama + ' tersimpan', 'data pekerja');
    },
    excel: function () {
      var a = semua().filter(function (p) { return p.aktif !== false; }), l = []; G.fungsiList().forEach(function (f) { l = l.concat(a.filter(function (p) { return p.fungsi === f; }).sort(function (x, y) { return (x.posisi ? 0 : 1) - (y.posisi ? 0 : 1) || x.nama.localeCompare(y.nama); })); });
      return G.excel('Data Pekerja Rantau ' + G.today(), [{ nama: 'Pekerja', judul: 'DATA PEKERJA - RANTAU FIELD', kolom: [['No', 6], ['Nama Pekerja', 32], ['Fungsi', 12], ['Jabatan', 40], ['Posisi', 16], ['Level', 11], ['PRL', 7], ['Sebutan di Copy KRP', 22], ['Kendaraan tetap', 16]], baris: l.map(function (p, i) { return [i + 1, p.nama, p.fungsi, p.jabatan, p.posisi, p.level, +p.prl || '', p.sebut, p.unit]; }) }]);
    },
    aktif: function (el) { var id = el.getAttribute('data-id'), on = !!el.getAttribute('data-v'); return tulis({ master: function (m) { m.pekerja.forEach(function (p) { if (p.id === id) p.aktif = on; }); return m; } }, on ? 'Pekerja aktif lagi' : 'Pekerja dinonaktifkan. Datanya tetap tersimpan.', 'data pekerja'); }
  };

  // ---------- TKO & Referensi ----------
  async function vTko(v) {
    var all = await DB.get('tko'), l = all.filter(function (d) { return !d.arsip; });
    v.innerHTML = (G.canEdit() ? '<div class="toolbar filt"><span class="spacer"></span>' + G.btn('Tambah dokumen', 'tko.tambah', { cls: 'primary' }) + '</div>' : '') + (l.length ? '<div class="doc-grid">' + l.map(function (d) {
      return '<div class="card doc-card"><div class="doc-ico">PDF</div><div style="flex:1;min-width:0"><span class="badge ro">' + esc(d.kat || 'Referensi') + '</span><div class="doc-title">' + esc(d.judul) + '</div><div class="small muted">' + esc([d.no, G.fmtDate(d.tgl), d.ukuran ? G.nf(d.ukuran / 1048576) + ' MB' : ''].filter(Boolean).join(' · ')) + '</div><div class="toolbar" style="margin-top:10px">' + G.btn('Buka', 'tko.buka', { cls: 'sm primary', id: d.id }) + G.btn('Unduh', 'tko.unduh', { cls: 'sm', id: d.id }) + (G.canManage() ? G.btn('Arsipkan', 'tko.arsip', { cls: 'sm danger', id: d.id }) : '') + '</div></div></div>';
    }).join('') + '</div>' : G.empty('Belum ada dokumen', 'Tambahkan TKO, SE, atau referensi lain dalam bentuk PDF.')) + (G.canManage() ? G.nonaktif('Dokumen yang diarsipkan', all.filter(function (d) { return d.arsip; }).map(function (d) { return { id: d.id, n: d.judul }; }), 'tko.tampil', 'Tampilkan lagi') : '');
  }
  function dok(id) { return (DB.peek('tko') || []).filter(function (d) { return d.id === id; })[0]; }
  async function buka(id) {
    G.loading('Membuka dokumen…');
    var w = $('#viewer');
    try {
      var u8 = await DB.doc(id); await G.script('vendor/pdf.min.js');
      root.pdfjsLib.GlobalWorkerOptions.workerSrc = root.GS_BUNDLE ? URL.createObjectURL(new Blob([root.GS_BUNDLE['vendor/pdf.worker.min.js']()], { type: 'text/javascript' })) : 'vendor/pdf.worker.min.js';
      w.innerHTML = '<div class="viewer-bar"><b style="flex:1;min-width:0">' + esc(dok(id).judul) + '</b>' + G.btn('Unduh', 'tko.unduh', { cls: 'sm', id: id }) + G.btn('Tutup', 'app.closeDrawer', { cls: 'sm' }) + '</div><div class="pdf-pages" id="pdfPages"></div>';
      w.classList.remove('hidden'); G.lapis();
      var box = $('#pdfPages'), pdf = await root.pdfjsLib.getDocument({ data: u8 }).promise, lebar = Math.min(900, box.clientWidth - 24);
      for (var i = 1; i <= pdf.numPages && !w.classList.contains('hidden'); i++) {
        var pg = await pdf.getPage(i), vp = pg.getViewport({ scale: 1 }), sc = lebar / vp.width, dpr = Math.min(2, root.devicePixelRatio || 1), c = document.createElement('canvas'); vp = pg.getViewport({ scale: sc * dpr });
        c.width = vp.width; c.height = vp.height; c.style.width = lebar + 'px'; box.appendChild(c); G.loading(false);
        await pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
      }
    } catch (e) { w.classList.add('hidden'); G.toast('Dokumen gagal dibuka. ' + e.message, true); } finally { G.loading(false); }
  }
  G.routes.tko = { t: 'TKO & Referensi', s: 'Dokumen acuan General Service', need: ['tko'], view: vTko };
  G.mod.tko = {
    buka: function (el) { return buka(el.getAttribute('data-id')); }, tutup: function () { $('#viewer').classList.add('hidden'); $('#viewer').innerHTML = ''; },
    unduh: async function (el) { var id = el.getAttribute('data-id'); try { G.download(new Blob([await DB.doc(id)], { type: 'application/pdf' }), dok(id).judul.replace(/[\\/:*?"<>|]+/g, '-') + '.pdf', 'Dokumen diunduh'); } catch (e) { G.toast(e.message, true); } },
    arsip: async function (el) { var id = el.getAttribute('data-id'); if (await G.ask('Arsipkan dokumen ini?', 'Dokumen tidak tampil di daftar. Filenya tetap tersimpan dan bisa ditampilkan lagi.', 'Arsipkan', true)) return tulis({ tko: function (l) { return l.map(function (d) { return d.id === id ? G.cap(Object.assign({}, d, { arsip: true })) : d; }); } }, 'Dokumen diarsipkan', 'dokumen'); },
    tampil: function (el) { var id = el.getAttribute('data-id'); return tulis({ tko: function (l) { return l.map(function (d) { return d.id === id ? G.cap(Object.assign({}, d, { arsip: false })) : d; }); } }, 'Dokumen ditampilkan lagi', 'dokumen'); },
    tambah: function () { G.drawer('Tambah dokumen', 'TKO & Referensi', '<form data-sub="tko.simpan"><div class="fleet-form">' + G.fld('File PDF', '<input class="input" type="file" id="t_file" accept="application/pdf" required>', 'wide', 'Maksimal 15 MB') + G.fld('Judul', G.inp('t_judul', '', { attr: 'required' }), 'wide') + G.fld('Kategori', G.sel('t_kat', ['TKO', 'Surat Edaran', 'TKI', 'Referensi'], 'TKO')) + G.fld('Nomor dokumen', G.inp('t_no', '')) + G.fld('Tanggal dokumen', G.inp('t_tgl', '', { type: 'date' })) + '<div class="fleet-actions"><button class="btn primary" type="submit">Simpan</button></div></div></form>'); },
    simpan: async function () {
      var f = $('#t_file').files[0]; if (!f) return G.toast('Pilih file PDF', true); if (f.size > 15728640) return G.toast('File lebih dari 15 MB', true);
      var u8 = new Uint8Array(await f.arrayBuffer()); if (String.fromCharCode.apply(null, u8.subarray(0, 5)) !== '%PDF-') return G.toast('File ini bukan PDF', true);
      var id = G.uid('dok-'), d = G.cap({ id: id, judul: G.val('t_judul'), kat: G.val('t_kat'), no: G.val('t_no'), tgl: G.val('t_tgl'), ukuran: f.size });
      return tulis({ tko: function (l) { return l.concat([d]); } }, 'Dokumen tersimpan', 'dokumen', await DB.docFile(id, u8));
    }
  };
})(typeof self !== 'undefined' ? self : this);
