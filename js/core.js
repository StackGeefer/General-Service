/* Alat bantu bersama: format tanggal, elemen form, toast, konfirmasi, drawer, salin teks. */
(function (root) {
  'use strict';
  var G = root.GS = { mod: {}, routes: {}, S: { user: null, key: null, saveKey: null, users: [], token: '' } };
  var BULAN = 'Januari Februari Maret April Mei Juni Juli Agustus September Oktober November Desember'.split(' ');
  var HARI = 'Minggu Senin Selasa Rabu Kamis Jumat Sabtu'.split(' ');

  G.$ = function (s, el) { return (el || document).querySelector(s); };
  G.$$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  var esc = G.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  G.nf = function (n) { return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(n || 0); };
  G.uniq = function (a) { var o = {}; return a.filter(function (x) { if (x == null || x === '' || o['_' + x]) return false; o['_' + x] = 1; return true; }); };
  G.uid = function (p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); };
  G.norm = function (s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); };
  // Semua kata pencarian harus ada (urutan bebas)
  G.match = function (q, parts) { var t = G.norm(parts.join(' ')); return G.norm(q).split(' ').every(function (w) { return t.indexOf(w) >= 0; }); };

  // ---------- Tanggal (selalu waktu lokal, format simpan YYYY-MM-DD) ----------
  function p2(n) { return ('0' + n).slice(-2); }
  function iso(d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function dt(s) { var p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +(p[2] || 1)); }
  G.today = function () { return iso(new Date()); };
  G.addDays = function (s, n) { var d = dt(s); d.setDate(d.getDate() + n); return iso(d); };
  G.diffDays = function (a, b) { return Math.round((dt(b) - dt(a)) / 864e5); };
  G.fmtDate = function (s) { if (!s) return ''; var d = dt(s); return d.getDate() + ' ' + BULAN[d.getMonth()] + ' ' + d.getFullYear(); };
  G.fmtHari = function (s) { return s ? HARI[dt(s).getDay()] + ', ' + G.fmtDate(s) : ''; };
  G.fmtShort = function (s) { if (!s) return ''; var d = dt(s); return d.getDate() + ' ' + BULAN[d.getMonth()].slice(0, 3) + ' ' + d.getFullYear(); };
  G.dmy = function (s) { return s ? s.split('-').reverse().join('-') : ''; };
  G.monthName = function (m) { var p = m.split('-'); return BULAN[+p[1] - 1] + ' ' + p[0]; };
  G.stampTxt = function (t) { if (!t) return ''; var d = new Date(t); return G.fmtShort(iso(d)) + ' ' + p2(d.getHours()) + '.' + p2(d.getMinutes()); };
  G.hp = function (s) { var n = String(s || '').replace(/\D/g, '').replace(/^62/, '0'); return n ? n.replace(/^(\d{4})(\d{3,4})(\d*)$/, function (m, a, b, c) { return a + '-' + b + (c ? '-' + c : ''); }) : ''; };

  G.jmlOrang = function (n) { return n ? n + (/^\d+$/.test(n) ? ' orang' : '') : ''; };
  // Satu baris jadwal di samping form: Copy langsung di kiri, judulnya membuka rincian
  G.barisDekat = function (o) {
    return '<div class="fleet-day-row dkt">' + G.btn('Copy', o.copy, { cls: 'sm', id: o.id, title: 'Copy ' + o.judul }) +
      '<button type="button" class="rowbtn" data-act="' + o.act + '" data-id="' + G.esc(o.id) + '"' + (o.v ? ' data-v="' + o.v + '"' : '') + '><span><b>' + G.esc(o.judul) + '</b><br><span class="small muted">' + G.esc(o.ket) + '</span></span><span class="small nowrap">' + G.esc(o.tgl) + (o.tanda || '') + '</span></button></div>';
  };

  // ---------- Elemen form ----------
  G.fld = function (label, html, cls, hint) { return '<label class="fleet-fld ' + (cls || '') + '"><span>' + label + '</span>' + html + (hint ? '<small class="muted">' + hint + '</small>' : '') + '</label>'; };
  // Jam selalu 24 jam (00:00 sampai 23:59). Isian jam bawaan browser mengikuti bahasa komputer dan bisa menampilkan AM/PM, jadi tidak dipakai. Kotak pilihannya di js/jam.js.
  // "13:30", "13.30", "1330", "730", dan "7" terbaca. 24:00 = 00:00. Kosong = tidak terbaca
  G.jam24 = function (s) { var m = /^(\d{1,2})[:., ]?(\d{2})?$/.exec(String(s).trim()), j = m && +m[1], n = m && +(m[2] || 0); return !m || j > 24 || n > 59 || (j === 24 && n) ? '' : p2(j % 24) + ':' + p2(n); };
  G.inp = function (id, val, o) {
    o = o || {}; if (o.type === 'time') o = Object.assign({}, o, { type: 'text', mode: 'none', ph: 'Pilih jam', attr: (o.attr ? o.attr + ' ' : '') + 'data-jam maxlength="5"' });
    return '<input class="input" id="' + id + '" type="' + (o.type || 'text') + '" value="' + esc(val) + '"' + (o.ph ? ' placeholder="' + esc(o.ph) + '"' : '') + (o.chg ? ' data-chg="' + o.chg + '"' : '') +
      (o.list ? ' list="' + o.list + '"' : '') + (o.mode ? ' inputmode="' + o.mode + '"' : '') + (o.attr ? ' ' + o.attr : '') + ' autocomplete="off">';
  };
  // opts: ['A', ['nilai', 'label'], { g: 'Judul grup', o: [...] }]
  G.opts = function (opts, cur) {
    var found = false;
    function one(o) { var v = Array.isArray(o) ? o[0] : o, l = Array.isArray(o) ? o[1] : o, on = String(v) === String(cur == null ? '' : cur); if (on) found = true; return '<option value="' + esc(v) + '"' + (on ? ' selected' : '') + '>' + esc(l) + '</option>'; }
    var h = opts.map(function (o) { return o && o.g ? '<optgroup label="' + esc(o.g) + '">' + o.o.map(one).join('') + '</optgroup>' : one(o); }).join('');
    return (!found && cur ? '<option value="' + esc(cur) + '" selected>' + esc(cur) + '</option>' : '') + h;
  };
  G.sel = function (id, opts, cur, chg, cls, aria) { return '<select class="select ' + (cls || '') + '" id="' + id + '"' + (aria ? ' aria-label="' + esc(aria) + '"' : '') + (chg ? ' data-chg="' + chg + '"' : '') + '>' + G.opts(opts, cur) + '</select>'; };
  G.filt = function (id, all, opts, cur, chg) { return G.sel(id, [['', all]].concat(opts), cur, chg, cur ? 'on' : '', 'Saring ' + all.replace(/^Semua /, '')); };
  G.val = function (id) { var e = document.getElementById(id); return e ? (e.type === 'checkbox' ? e.checked : e.value.trim()) : ''; };
  G.btn = function (label, act, o) { o = o || {}; return '<button type="button" class="btn ' + (o.cls || '') + '" data-act="' + act + '"' + (o.id ? ' data-id="' + esc(o.id) + '"' : '') + (o.v != null ? ' data-v="' + esc(o.v) + '"' : '') + (o.title ? ' title="' + esc(o.title) + '"' : '') + (o.dis ? ' disabled' : '') + '>' + (o.ico || '') + label + '</button>'; };
  G.kpi = function (k, v, s, act, val, on) {
    return '<div class="kpi' + (act ? ' kpi-click' + (on ? ' on' : '') : '') + '"' + (act ? ' role="button" tabindex="0" data-act="' + act + '" data-v="' + esc(val) + '"' : '') + '><div class="k">' + esc(k) + '</div><div class="v' + (String(v).length > 8 ? ' pj' : '') + '">' + esc(v) + '</div><div class="s">' + esc(s || '') + '</div></div>';
  };
  G.chips = function (list, cur, act) {
    return '<div class="chips">' + list.map(function (t) { return '<button type="button" class="chip-toggle' + (t[0] === cur ? ' on' : '') + '" data-act="' + act + '" data-v="' + esc(t[0]) + '" aria-pressed="' + (t[0] === cur) + '">' + esc(t[1]) + (t[2] != null ? ' <span class="chip-n">' + t[2] + '</span>' : '') + '</button>'; }).join('') + '</div>';
  };
  G.nol = '<span class="nol">-</span>'; // sel tanpa isi, di HP barisnya tidak ditampilkan
  G.badge = function (t, c) { return '<span class="badge ' + (c || '') + '">' + esc(t) + '</span>'; };
  // Yang dinonaktifkan tidak dihapus. Daftar ini tempat memunculkannya lagi. l: [{ id, n }]
  G.nonaktif = function (judul, l, act, tombol) {
    return l.length ? '<details class="card set-sec"><summary><span class="set-t">' + judul + ' (' + l.length + ')</span><span class="set-chev" aria-hidden="true"></span></summary><div class="set-body"><ul class="lst">' + l.map(function (x) { return '<li><span>' + esc(x.n) + '</span>' + (G.canEdit() ? G.btn(tombol || 'Aktifkan lagi', act, { cls: 'sm', id: x.id }) : '') + '</li>'; }).join('') + '</ul></div></details>' : '';
  };
  G.empty = function (t, s) { return '<div class="empty"><h3>' + esc(t) + '</h3><p>' + esc(s || '') + '</p></div>'; };
  // rows: { c: [isi sel] } atau { grup: judul kelompok }. kaki: baris jumlah di bawah tabel, tiap baris = daftar isi sel
  G.table = function (heads, rows, kosong, kaki) {
    function sel(c, i) { return '<td' + (/^#/.test(heads[i]) ? ' class="num"' : '') + ' data-l="' + esc(heads[i].replace(/^#/, '')) + '">' + c + '</td>'; }
    return '<div class="table-wrap"><table class="grid fleet-table stack"><thead><tr>' + heads.map(function (h) { return '<th' + (/^#/.test(h) ? ' class="num"' : '') + '>' + (h ? esc(h.replace(/^#/, '')) : '<span class="sr">Tombol</span>') + '</th>'; }).join('') + '</tr></thead><tbody>' +
      (rows.length ? rows.map(function (r) {
        if (r.grup) return '<tr class="grup"><td colspan="' + heads.length + '"><div>' + r.grup + '</div></td></tr>';
        return '<tr' + (r.cls ? ' class="' + r.cls + '"' : '') + (r.act ? ' tabindex="0" data-act="' + r.act + '" data-id="' + esc(r.id) + '"' : '') + '>' + r.c.map(sel).join('') + '</tr>';
      }).join('') : '<tr><td colspan="' + heads.length + '" class="muted kosong">' + esc(kosong || 'Tidak ada data') + '</td></tr>') + '</tbody>' + (kaki ? '<tfoot>' + kaki.map(function (c) { return '<tr>' + c.map(sel).join('') + '</tr>'; }).join('') + '</tfoot>' : '') + '</table></div>';
  };

  // ---------- Isian form ----------
  /*
   * Tiap halaman berisi form mendaftar di sini: { ambil(), pasang(d), segar(), hari(lama, kini) }.
   *  - ambil : baca form yang sedang tampil, hasilnya null bila belum ada isinya. ubah = sudah berbeda dari isi awalnya,
   *            tanggal saja belum dihitung
   *  - pasang: kembalikan isian sesudah halaman dimuat ulang
   *  - segar : gambar ulang daftar di samping form dengan data terbaru, formnya tidak disentuh
   *  - hari  : tanggal berganti saat halaman masih terbuka
   */
  G.FM = {};
  G.formulir = function (id, o) { G.FM[id] = o; };
  G.bacaIsian = function (id) { return G.FM[id] ? G.FM[id].ambil() : null; };
  // Ditanyakan sebelum isi form diganti dengan data lain
  G.bolehTimpa = function (id) { var d = G.bacaIsian(id); return d && d.ubah ? G.ask('Ganti isian yang belum disimpan?', '<p>Form ini sedang terisi dan belum disimpan. Kalau dilanjutkan, isinya diganti.</p>', 'Ganti isian', true) : Promise.resolve(true); };
  // Dua isian dianggap sama bila hanya berbeda di kolom yang kosong, atau angka yang ditulis sebagai teks
  function inti(x) {
    if (Array.isArray(x)) { x = x.map(inti).filter(function (y) { return y !== undefined; }); return x.length ? x : undefined; }
    if (x && typeof x === 'object') { var o = {}, n = 0; Object.keys(x).sort().forEach(function (k) { var y = inti(x[k]); if (y !== undefined) { o[k] = y; n++; } }); return n ? o : undefined; }
    return x === '' || x == null || x === false ? undefined : String(x);
  }
  G.samaIsi = function (a, b) { return JSON.stringify(inti(a)) === JSON.stringify(inti(b)); };
  // Ganti satu bagian halaman. Kolom yang sedang dipakai di dalamnya tetap mendapat fokus
  G.tukar = function (el, html) {
    var a = document.activeElement, id = a && el.contains(a) && a.id, s = id && a.selectionStart; el.outerHTML = html;
    var b = id && document.getElementById(id); if (b) { b.focus({ preventScroll: true }); try { if (s != null) b.setSelectionRange(s, s); } catch (e) { /* bukan kolom teks */ } }
  };

  // ---------- Toast, loading, konfirmasi, drawer ----------
  // aksi: { l: tulisan tombol, fn } untuk satu tombol di dalam pemberitahuan
  G.toast = function (msg, bad, aksi) {
    var box = G.$('#toasts'), t = document.createElement('div');
    t.className = 'toast' + (bad ? ' bad' : ''); t.textContent = msg; t.setAttribute('role', bad ? 'alert' : 'status');
    while (box.children.length >= 2) box.firstChild.remove();
    if (aksi) { var b = document.createElement('button'); b.type = 'button'; b.textContent = aksi.l; b.onclick = function () { t.remove(); aksi.fn(); }; t.classList.add('aksi'); t.appendChild(b); }
    box.appendChild(t);
    setTimeout(function () { t.remove(); }, bad ? 7000 : aksi ? aksi.ms || 8000 : 3000);
  };
  G.loading = function (msg) {
    var el = G.$('#loading');
    if (msg === false) { el.classList.add('hidden'); return; }
    G.$('#loadingText').textContent = msg; el.classList.remove('hidden');
  };
  // Konfirmasi di dalam halaman. isi = HTML yang sudah di-escape
  G.ask = function (judul, isi, ya, bahaya, tidak) {
    return new Promise(function (resolve) {
      var m = G.$('#modal'), before = document.activeElement;
      m.innerHTML = '<div class="ask card" role="dialog" aria-modal="true" aria-label="' + esc(judul) + '"><h3>' + esc(judul) + '</h3><div class="ask-b">' + isi + '</div><div class="toolbar ask-f"><button type="button" class="btn" data-r="0">' + esc(tidak || 'Batal') + '</button><button type="button" class="btn ' + (bahaya ? 'danger' : 'primary') + '" data-r="1">' + esc(ya || 'Ya') + '</button></div></div>';
      m.classList.remove('hidden');
      G.$('[data-r="1"]', m).focus();
      function done(v) { m.classList.add('hidden'); m.innerHTML = ''; m.onclick = null; document.removeEventListener('keydown', key, true); if (before && before.focus) before.focus(); resolve(v); }
      function key(e) { if (e.key === 'Escape') { e.stopPropagation(); done(false); } }
      m.onclick = function (e) { var b = e.target.closest('[data-r]'); if (b) done(b.getAttribute('data-r') === '1'); else if (e.target === m) done(false); };
      document.addEventListener('keydown', key, true);
    });
  };
  /*
   * Drawer dan dokumen menutupi layar seperti halaman sendiri. Saat dibuka, satu langkah ditambahkan ke riwayat browser,
   * supaya tombol atau geser Kembali di HP menutupnya dulu dan tidak pindah halaman. Penutupnya ada di app.js.
   */
  var lepas = false, lagi = false, tempat = '', pemicu = null;
  function adaLapis() { return !!(history.state && history.state.lapis); }
  G.lapis = function () { tempat = location.hash; if (lepas) lagi = true; else if (!adaLapis()) try { history.pushState({ lapis: 1 }, ''); } catch (e) { /* tombol Kembali tetap pindah halaman */ } };
  G.lapisLepas = function () { if (adaLapis() && !lepas) { lepas = true; history.back(); } };
  // Benar bila Kembali ditekan selagi masih di halaman yang sama
  G.lapisMundur = function () { var l = lepas; lepas = false; if (l && lagi) { lagi = false; G.lapis(); } return !l && !adaLapis() && location.hash === tempat; };
  // Ada isian di drawer yang berbeda dari isi awalnya
  G.drawerDiisi = function () {
    return G.$$('#drawer.open form[data-sub] input, #drawer.open form[data-sub] textarea, #drawer.open form[data-sub] select').some(function (e) {
      if (e.tagName === 'SELECT') { var a = Array.prototype.slice.call(e.options), d = a.filter(function (o) { return o.defaultSelected; }).pop() || a[0]; return !!d && !d.selected; }
      return /^(checkbox|radio)$/.test(e.type) ? e.checked !== e.defaultChecked : e.value !== e.defaultValue;
    });
  };
  // Tombol Tab berputar di dalam konfirmasi atau drawer yang sedang terbuka
  G.kurungTab = function (e) {
    var w = G.$('#modal:not(.hidden)') || G.$('#drawer.open'); if (!w) return;
    var a = G.$$('button, a[href], input, select, textarea, summary, [tabindex="0"]', w).filter(function (x) { return !x.disabled && x.offsetParent; }), i = a.indexOf(document.activeElement);
    if (a.length && (e.shiftKey ? i <= 0 : i < 0 || i === a.length - 1)) { e.preventDefault(); a[e.shiftKey ? a.length - 1 : 0].focus(); }
  };
  G.drawer = function (judul, sub, body, wide) {
    var d = G.$('#drawer'); if (!d.classList.contains('open')) pemicu = document.activeElement;
    d.innerHTML = '<div class="drawer-head"><div style="flex:1;min-width:0"><div class="small muted">' + (sub || '') + '</div><h2>' + esc(judul) + '</h2></div><button type="button" class="icon-btn" data-act="app.closeDrawer" aria-label="Tutup"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div><div class="drawer-body">' + body + '</div>';
    d.classList.toggle('wide', !!wide); d.classList.add('open'); d.setAttribute('aria-hidden', 'false'); d.setAttribute('aria-label', judul); G.$('#scrim').classList.add('open');
    d.focus({ preventScroll: true }); G.lapis();
  };
  G.closeDrawer = function () {
    var d = G.$('#drawer'), b = pemicu; if (!d.classList.contains('open')) return;
    d.classList.remove('open'); d.setAttribute('aria-hidden', 'true'); G.$('#scrim').classList.remove('open'); pemicu = null;
    // Fokus kembali ke tombol yang membukanya. Kolom isian dilewati supaya papan ketik HP tidak muncul
    if (b && b.isConnected && !/^(INPUT|TEXTAREA|SELECT|BODY)$/.test(b.tagName)) b.focus({ preventScroll: true });
  };

  // Di HP, teks yang tersalin dan file yang baru dibuat bisa langsung dikirim lewat WhatsApp atau aplikasi lain
  function bagi(isi) {
    if (!navigator.share || !root.matchMedia('(pointer: coarse)').matches || (isi.files && !(navigator.canShare && navigator.canShare(isi)))) return null;
    return { l: 'Bagikan', ms: isi.files ? 20000 : 0, fn: function () { navigator.share(isi).catch(function () { /* dibatalkan */ }); } };
  }
  G.copy = async function (text, msg) {
    var ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {
      var ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select();
      try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
      ta.remove();
    }
    G.toast(ok ? (msg || 'Tersalin') : 'Browser menolak menyalin. Blok teksnya lalu salin manual.', !ok, bagi({ text: text }));
    return ok;
  };
  // pesan: pemberitahuan sesudah diunduh, di HP disertai tombol Bagikan
  G.download = function (blob, name, pesan) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 30000);
    if (pesan) G.toast(pesan, false, bagi({ files: [new File([blob], name, { type: blob.type })] }));
  };
  G.pdfjs = async function () {
    await G.script('vendor/pdf.min.js'); var o = root.pdfjsLib.GlobalWorkerOptions;
    if (!o.workerSrc) o.workerSrc = root.GS_BUNDLE ? URL.createObjectURL(new Blob([root.GS_BUNDLE['vendor/pdf.worker.min.js']()], { type: 'text/javascript' })) : 'vendor/pdf.worker.min.js';
    return root.pdfjsLib;
  };
  var skrip = {};
  G.script = function (src) {
    return skrip[src] || (skrip[src] = new Promise(function (resolve, reject) {
      var s = document.createElement('script'), isi = root.GS_BUNDLE && root.GS_BUNDLE[src];
      if (isi) { s.textContent = isi(); document.head.appendChild(s); return resolve(); } // versi satu file
      s.src = src;
      s.onload = resolve; s.onerror = function () { s.remove(); delete skrip[src]; reject(new Error('Gagal memuat ' + src + '. Cek koneksi internet.')); };
      document.head.appendChild(s);
    }));
  };

  // ---------- Angka, rupiah, dan bulan (YYYY-MM) ----------
  function fmt(n, d) { return new Intl.NumberFormat('id-ID', { maximumFractionDigits: d }).format(n); }
  G.rp = function (n) { n = Math.round(n || 0); return (n < 0 ? '-' : '') + 'Rp' + fmt(Math.abs(n), 0); };
  // Ringkas untuk kartu, grafik, dan matriks: 1,25 M, 345,2 jt, 12 rb
  G.jt = function (n) { var a = Math.abs(n || 0); return (n < 0 ? '-' : '') + (a >= 1e9 ? fmt(a / 1e9, 2) + ' M' : a >= 1e6 ? fmt(a / 1e6, 1) + ' jt' : a >= 1e3 ? fmt(a / 1e3, 0) + ' rb' : fmt(a, 0)); };
  G.pct = function (x, d) { return isFinite(x) ? fmt(x * 100, d == null ? 1 : d) + '%' : '-'; };
  // Angka ketikan orang: 250.000.000, 35,25, 12,5 jt, 1,25 M, 36rb. Kosong = 0, tidak terbaca = NaN
  G.angka = function (s) {
    s = String(s == null ? '' : s).toLowerCase().replace(/rp|\s/g, ''); if (!s) return 0;
    var m = s.match(/^(-?)([\d.,]+)(miliar|milyar|m|juta|jt|ribu|rb|k)?$/); if (!m) return NaN;
    var t = m[2].indexOf(',') >= 0 ? m[2].replace(/\./g, '').replace(',', '.') : /^\d{1,3}(\.\d{3})+$/.test(m[2]) ? m[2].replace(/\./g, '') : m[2];
    return (m[1] ? -1 : 1) * t * ({ m: 1e9, j: 1e6, r: 1e3, k: 1e3 }[(m[3] || ' ').charAt(0)] || 1);
  };
  G.blnTambah = function (m, n) { var p = m.split('-'), x = +p[0] * 12 + +p[1] - 1 + n; return Math.floor(x / 12) + '-' + p2(x % 12 + 1); };
  G.blnSelisih = function (a, b) { a = a.split('-'); b = b.split('-'); return (b[0] - a[0]) * 12 + (b[1] - a[1]); };
  G.blnDaftar = function (a, b) { var r = []; while (a <= b && r.length < 240) { r.push(a); a = G.blnTambah(a, 1); } return r; };
  G.blnS = function (m) { return BULAN[+m.slice(5, 7) - 1].slice(0, 3); };
  G.blnOpts = BULAN.map(function (b, i) { return [p2(i + 1), b]; });
  // ['2026-07','2026-08','2026-11'] -> "Juli sampai Agustus 2026, November 2026"
  G.blnRentang = function (l) {
    var a = []; l.forEach(function (m) { var z = a[a.length - 1]; if (z && G.blnTambah(z[1], 1) === m) z[1] = m; else a.push([m, m]); });
    return a.map(function (z) { var s = z[0].slice(0, 4) === z[1].slice(0, 4); return z[0] === z[1] ? G.monthName(z[0]) : (s ? BULAN[+z[0].slice(5) - 1] : G.monthName(z[0])) + ' sampai ' + G.monthName(z[1]); }).join(', ');
  };
  G.navBln = function (cur, act, ket) {
    function b(n, t, l) { return '<button type="button" class="icon-btn" data-act="' + act + '" data-v="' + G.blnTambah(cur, n) + '" aria-label="' + l + '">' + t + '</button>'; }
    return '<div class="harih">' + b(-1, '‹', 'Bulan sebelumnya') + '<div class="harit"><b>' + G.monthName(cur) + '</b><span class="muted small">' + esc(ket || '') + '</span></div>' + b(1, '›', 'Bulan berikutnya') + '</div>';
  };

  // ---------- Grafik kecil ----------
  G.meter = function (x, cls, lab) { return '<span class="meter ' + (cls || '') + '" role="img" aria-label="' + esc(lab || G.pct(x)) + '"><i style="width:' + Math.min(100, Math.max(0, (x || 0) * 100)).toFixed(1) + '%"></i></span>'; };
  function langkah(mx) { if (!(mx > 0)) return 1; var e = Math.pow(10, Math.floor(Math.log(mx / 3) / Math.LN10)), k = mx / 3 / e; return (k <= 1 ? 1 : k <= 2 ? 2 : k <= 2.5 ? 2.5 : k <= 5 ? 5 : 10) * e; }
  // Kolom satu seri. list: [{ l: label sumbu, th: tahun di bawah label, v: nilai, t: 'judul|baris' untuk tooltip, on: disorot }]
  G.kolom = function (list, judul, f) {
    f = f || G.jt; var mx = Math.max.apply(null, list.map(function (x) { return x.v; }).concat([0])), st = langkah(mx), top = Math.max(1, Math.ceil(mx / st - 1e-9)) * st, y = [];
    for (var i = 0; i <= Math.round(top / st); i++) y.push(i * st);
    function b(v) { return (v / top * 100).toFixed(2) + '%'; }
    return '<div class="chart' + (list.length > 14 ? ' padat' : '') + '" role="group" aria-label="' + esc(judul) + '"><div class="ch-y" aria-hidden="true">' + y.map(function (v) { return '<span style="bottom:' + b(v) + '">' + f(v) + '</span>'; }).join('') + '</div><div class="ch-p">' + y.map(function (v) { return '<i class="ch-g" style="bottom:' + b(v) + '"></i>'; }).join('') + '<div class="ch-k">' + list.map(function (x) {
      return '<div class="ch-c' + (x.on ? ' on' : '') + '" tabindex="0" data-tip="' + esc(x.t) + '" aria-label="' + esc(String(x.t).replace(/\|/g, ', ')) + '"><b data-tipdi style="height:' + b(Math.max(0, x.v)) + '"></b><span>' + esc(x.l) + (x.th ? '<small>' + x.th + '</small>' : '') + '</span></div>';
    }).join('') + '</div></div></div>';
  };
  // Tooltip untuk grafik dan matriks: data-tip="judul|baris|baris"
  function tip(e) {
    var el = e.target.closest && e.target.closest('[data-tip]'), b = G.$('#tip');
    if (!el) { if (b) b.classList.remove('on'); return; }
    if (!b) { b = document.createElement('div'); b.id = 'tip'; b.setAttribute('aria-hidden', 'true'); document.body.appendChild(b); }
    b.innerHTML = el.getAttribute('data-tip').split('|').filter(Boolean).map(function (s, i) { return i ? '<div>' + esc(s) + '</div>' : '<b>' + esc(s) + '</b>'; }).join(''); b.classList.add('on');
    var r = (G.$('[data-tipdi]', el) || el).getBoundingClientRect(), w = b.offsetWidth, h = b.offsetHeight, y = r.top - h - 8;
    b.style.left = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), root.innerWidth - w - 8) + 'px'; b.style.top = (y < 8 ? r.bottom + 8 : y) + 'px';
  }
  if (root.document) { document.addEventListener('pointerover', tip); document.addEventListener('focusin', tip); document.addEventListener('scroll', function () { var b = G.$('#tip'); if (b) b.classList.remove('on'); }, true); }

  // ---------- Isian langsung di tabel: ditampung dulu, lalu disimpan sekaligus lewat bar di bawah layar ----------
  var drafs = [];
  G.draf = function (mod) {
    var d = { o: {}, n: function () { return Object.keys(d.o).length; } };
    d.bar = function () { var b = G.$('#bar_' + mod); if (b) { b.classList.toggle('hidden', !d.n()); G.$('b', b).textContent = d.n(); } };
    d.isi = function (k, v) { d.o[k] = v; d.bar(); }; d.lepas = function (k) { delete d.o[k]; d.bar(); }; d.kosong = function () { d.o = {}; d.bar(); };
    // Benar bila masih ada isian yang belum disimpan, sekaligus mengingatkan
    d.tahan = function () { if (d.n()) G.toast('Simpan atau batalkan dulu ' + d.n() + ' perubahan yang belum disimpan', true); return !!d.n(); };
    d.html = function () { return '<div class="simpanbar' + (d.n() ? '' : ' hidden') + '" id="bar_' + mod + '"><span><b>' + d.n() + '</b> perubahan belum disimpan</span><span class="spacer"></span>' + G.btn('Batalkan', mod + '.batalDraf') + G.btn('Simpan', mod + '.simpanDraf', { cls: 'primary' }) + '</div>'; };
    drafs.push(d); return d;
  };
  G.adaDraf = function () { return drafs.some(function (d) { return d.n() > 0; }); };
  G.tahan = function () { return drafs.some(function (d) { return d.tahan(); }); };

  // ---------- Menu yang bisa disembunyikan ----------
  // Pilihannya disimpan di master.fitur dan berlaku untuk semua akun. Datanya tidak ikut disembunyikan dari modul lain
  G.fitur = function (k) { var f = (DB.peek('master') || {}).fitur || {}; return f[k] != null ? !!f[k] : k === 'beranda'; };

  // ---------- Pengaturan per masa berlaku ----------
  /*
   * Harga, volume, GL, WBS, kontrak, dan penanda tangan berganti bersama kontrak atau tahun anggaran.
   * master[x] = isian paling awal, master[x].ver = [{ mulai: 'YYYY-MM', ...isian sejak bulan itu }].
   * Rekap dan surat memakai isian yang berlaku di bulannya, jadi bulan lama tidak berubah saat isian baru dimasukkan.
   */
  function versi(o, bln) { return (o.ver || []).filter(function (v) { return v.mulai <= bln; }).sort(function (a, b) { return a.mulai < b.mulai ? 1 : -1; })[0]; }
  G.atur = function (x, bln) { var o = (DB.peek('master') || {})[x] || {}, v = versi(o, bln || G.today().slice(0, 7)); return v ? Object.assign({}, o, v) : o; };
  // Isian baru berlaku mulai bulan bln. lama = true: isian yang dipakai bulan sebelumnya ikut diperbaiki
  G.simpanAtur = function (x, bln, isi, lama) {
    function nol(z) { return JSON.parse(JSON.stringify(z, function (k, y) { return y === 0 ? '' : y; })); }
    return function (m) {
      var o = Object.assign({}, m[x]), v = versi(o, bln), p = versi(o, G.blnTambah(bln, -1)), z = {}, ks = Object.keys(isi);
      function ganti(y) { if (y) o.ver = o.ver.map(function (w) { return w === y ? Object.assign({}, w, isi) : w; }); else Object.assign(o, isi); }
      ks.forEach(function (k) { z[k] = v && v[k] != null ? v[k] : o[k]; });
      if (lama) { ganti(v); if (p !== v) ganti(p); }
      else if (G.samaIsi(nol(z), nol(isi))) return m;
      else if (v ? v.mulai === bln : !ks.some(function (k) { return o[k] != null; })) ganti(v);
      else o.ver = (o.ver || []).concat([Object.assign({ mulai: bln }, isi)]);
      m[x] = o; return m;
    };
  };
  // Penjelasan masa berlaku di atas tombol simpan form pengaturan
  G.masaAtur = function (x, bln) {
    var n = (((DB.peek('master') || {})[x] || {}).ver || []).map(function (v) { return v.mulai; }).filter(function (m) { return m > bln; }).sort()[0];
    return '<div class="note wide" style="margin:0">' + (n === G.blnTambah(bln, 1) ? 'Berlaku untuk <b>' + G.monthName(bln) + '</b> saja, karena bulan berikutnya sudah punya isian sendiri' : 'Berlaku mulai <b>' + G.monthName(bln) + '</b>' + (n ? ' sampai ' + G.monthName(G.blnTambah(n, -1)) : '')) + '. Bulan sebelumnya tetap memakai isian lama.<label class="cekbox"><input type="checkbox" id="a_lama"> <span>Isian lama memang salah, perbaiki juga bulan sebelumnya</span></label></div>';
  };
  // Angka dari kolom form. Kalau tulisannya tidak diubah, angka aslinya dipakai supaya desimalnya tidak ikut dibulatkan
  G.angkaDari = function (id, lama) { var s = G.val(id); return lama && s === G.nf(lama) ? lama : G.angka(s); };

  // ---------- Hak akses ----------
  G.canEdit = function () { return !!G.S.user && Vault.canSave(G.S.user.role); };
  G.canManage = function () { return !!G.S.user && Vault.canManage(G.S.user.role); };
  G.me = function () { return G.S.user ? G.S.user.name : ''; };
  G.cap = function (r) { return Object.assign(r, { at: new Date().toISOString(), by: G.me() }); };
  // Sejarah tiap request dan reservasi: cby, cat = akun dan waktu pembuatan, by, at = perubahan terakhir, sej = [{ at, by, a: apa yang berubah }].
  // Dipanggil DB.save untuk semua penyimpanan, jadi menu tidak perlu mencatat sendiri. Mengubah isi baru di tempat
  var ISI = { tgl: 'tanggal', sampai: 'tanggal sampai', tgl2: 'tanggal sampai', jam: 'jam', jam1: 'jam', jam2: 'jam', fungsi: 'fungsi', user: 'nama user', pemohon: 'nama pemohon', jab: 'jabatan', jabatan: 'jabatan', sebut: 'yang dilayani', keperluan: 'keperluan', pax: 'jumlah penumpang', peserta: 'jumlah peserta', asal: 'asal', tujuan: 'tujuan', balik: 'pulang pergi', unit: 'kendaraan', nopol: 'nomor polisi', driver: 'driver', hp: 'No. HP', catatan: 'catatan', ket: 'catatan', judul: 'judul', keg: 'kegiatan', lok: 'lokasi', pic: 'petugas', zona: 'zona', prio: 'prioritas', nomor: 'nomor surat', nomorKons: 'nomor surat', jns: 'jenis pekerjaan', l: 'daftar lokasi', b: 'rincian', riil: 'pesanan', blanko: 'Blanko', fee: 'fee', konv: 'konversi', ruang: 'ruang', layout: 'layout', infocus: 'fasilitas', vip: 'fasilitas', lain: 'fasilitas', cc: 'pembebanan', gl: 'pembebanan', wbs: 'pembebanan', minta: 'tanggal permintaan', tglMinta: 'tanggal permintaan', kepada: 'tujuan surat', perihal: 'perihal', setuju: 'tanda tangan', setujuj: 'tanda tangan', proses: 'tanda tangan', prosesj: 'tanda tangan' };
  var BUKAN = ['id', 'no', 'at', 'by', 'cby', 'cat', 'sej', 'dibuat', 'urut', 'spj', 'ctk', 'ketik', 'rute', 'sls', 'status', 'auto', 'sim', 'pot'];
  G.beda = function (o, r) {
    var a = [], f = G.uniq(Object.keys(o).concat(Object.keys(r)).filter(function (k) { return BUKAN.indexOf(k) < 0 && !G.samaIsi(o[k], r[k]); }).map(function (k) { return ISI[k] || 'isian lain'; }));
    if (o.status !== r.status) a.push('Status menjadi ' + r.status); else if (!G.samaIsi(o.sls, r.sls)) a.push('Hasil pekerjaan diubah');
    if (f.length) a.push('Diubah: ' + f.join(', '));
    if ((o.ctk || {}).at !== (r.ctk || {}).at) a.push(r.ctk && (!o.ctk || r.ctk.at > o.ctk.at) ? 'Surat jalan diprint' : 'Print surat jalan dibatalkan');
    return a.join('. ');
  };
  G.catat = function (nama, lama, baru) {
    var ada = {}, kini = new Date().toISOString(); nama = nama.map(function (n, i) { return /^(krp|rapat|reservasi)-/.test(n) ? i : -1; }).filter(function (i) { return i >= 0; });
    nama.forEach(function (i) { lama[i].forEach(function (r) { ada[r.id] = r; }); });
    nama.forEach(function (i) {
      baru[i].forEach(function (r) {
        var o = ada[r.id], t;
        // Baris baru yang sudah lama dicap berasal dari cadangan, jadi pembuatnya tidak diganti
        if (!o) { if (!r.cby && r.at && new Date(kini) - new Date(r.at) < 12e4) { r.cby = r.by; r.cat = r.at; } return; }
        ['cby', 'cat', 'sej'].forEach(function (k) { if (o[k] && !r[k]) r[k] = o[k]; });
        if ((t = G.beda(o, r))) r.sej = (r.sej || []).concat([{ at: kini, by: G.me(), a: t }]).slice(-40);
      });
    });
  };
  function diubah(r) { return !!r.at && r.at !== r.cat; }
  function olehTxt(n, t) { return esc(n || '-') + (t ? ' · <i>' + esc(G.stampTxt(t)) + '</i>' : ''); }
  // Dua baris di daftar. act = tombol yang membuka sejarahnya
  G.oleh = function (r, act) {
    var h = (r.cby ? '<span>Created by: ' + olehTxt(r.cby, r.cat) + '</span>' : '') + (diubah(r) ? '<span>Last edit: ' + olehTxt(r.by, r.at) + '</span>' : ''); if (!h) return '';
    return act ? '<button type="button" class="oleh" data-act="' + act + '" data-id="' + esc(r.id) + '" title="Lihat sejarah perubahan">' + h + '</button>' : '<div class="oleh">' + h + '</div>';
  };
  G.sejarah = function (r) {
    var s = r.sej || [], l = s.slice().reverse(); if (r.at && diubah(r) && !s.length) l.push({ at: r.at, by: r.by, a: 'Terakhir diubah' }); if (r.cby) l.push({ at: r.cat, by: r.cby, a: 'Dibuat' });
    return l.length ? '<div class="sejarah"><h4 class="section-title">Sejarah</h4><ul class="lst">' + l.map(function (x) { return '<li><span>' + esc(x.a) + '<small class="muted">' + olehTxt(x.by, x.at) + '</small></span></li>'; }).join('') + '</ul></div>' : '';
  };
  G.olehK = [['Created by', 22], ['Created at', 18], ['Last edit by', 22], ['Last edit at', 18]];
  G.olehX = function (r) { var u = diubah(r); return [r.cby || '', G.stampTxt(r.cat), u ? r.by : '', u ? G.stampTxt(r.at) : '']; };
  // Ubah banyak baris sekaligus. berkas(r) = file tempat baris itu tersimpan. Baris yang statusnya sudah diubah orang lain dilewati
  G.ubahBanyak = function (l, berkas, isi) {
    var st = {}, ch = {}; l.forEach(function (r) { st[r.id] = r.status; ch[berkas(r)] = function (a) { return a.map(function (x) { return st[x.id] && x.status === st[x.id] ? G.cap(Object.assign({}, x, isi)) : x; }); }; }); return ch;
  };

  // ---------- Pekerja per fungsi (dropdown bertingkat) ----------
  G.fungsiList = function (extra) {
    var m = DB.peek('master') || {}, urut = ['FM', 'HSSE', 'SCM', 'PE', 'PO', 'RAM', 'WOWS', 'Plan Eval', 'L&R', 'Finance', 'ICT', 'Bapor'];
    var a = G.uniq((m.pekerja || []).map(function (p) { return p.fungsi; }).concat(extra || [], m.fungsi || []));
    return a.sort(function (x, y) { var i = urut.indexOf(x), j = urut.indexOf(y); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j) || x.localeCompare(y); });
  };
  G.pekerja = function (fungsi) { return ((DB.peek('master') || {}).pekerja || []).filter(function (p) { return p.aktif !== false && (!fungsi || p.fungsi === fungsi); }); };
  // Dua orang bisa bernama sama. Yang masih aktif dan fungsinya cocok didahulukan
  G.orang = function (nama, fungsi) { var a = ((DB.peek('master') || {}).pekerja || []).filter(function (p) { return p.nama === nama; }), b = a.filter(function (p) { return p.aktif !== false; }); return b.filter(function (p) { return p.fungsi === fungsi; })[0] || b[0] || a[0]; };
  // Pilihan nama: atasan dulu, lalu urut abjad. Selalu ada opsi ketik manual.
  G.userOpts = function (fungsi) {
    var a = G.pekerja(fungsi).slice().sort(function (x, y) { return (x.posisi ? 0 : 1) - (y.posisi ? 0 : 1) || x.nama.localeCompare(y.nama); });
    return [['', fungsi ? 'Pilih nama…' : 'Pilih fungsi dulu…']].concat(a.map(function (p) { return [p.nama, [p.nama, p.jabatan].filter(Boolean).join(' · ')]; }), [['*', 'Nama lain (ketik)…']]);
  };
})(typeof self !== 'undefined' ? self : this);
