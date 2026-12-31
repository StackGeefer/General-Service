/* Kerangka aplikasi: login, pembuatan akun pertama, menu, pengaturan, penyegaran data, dan pengiriman kejadian ke modul. */
(function (root) {
  'use strict';
  var G = root.GS, S = G.S, esc = G.esc, $ = G.$;
  var HERO = root.GS_HERO || ['assets/hero/pertamina-1-kilang.jpg', 'assets/hero/pertamina-2-gudang.jpg'], heroT, nrender = 0;
  var IC = {
    user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
    lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    out: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></svg>'
  };

  // ---------- Rute ----------
  // #/kontrak/K-123 -> rute "kontrak", G.param "K-123"
  G.route = function () { var p = location.hash.replace(/^#\/?/, '').split('/'), r = p[0]; G.param = G.routes[r] && p[1] ? decodeURIComponent(p[1]) : ''; return G.routes[r] ? r : G.fitur('beranda') ? 'beranda' : 'krp'; };
  function bukaMenu(ya) { $('.sidebar').classList.toggle('buka', ya); $('#menuBtn').setAttribute('aria-expanded', ya); }
  G.render = async function () {
    if (!S.user) return;
    var n = ++nrender, id = G.route(), r = G.routes[id], v = $('#view'), dari = v.getAttribute('data-r');
    if (dari && dari !== id) G.bacaIsian(dari); // yang sudah diketik tetap ada saat kembali ke form itu
    $('#pageTitle').textContent = r.t; $('#pageSub').textContent = r.s; document.title = r.t + ' - General Service';
    G.$$('.nav a[data-route]').forEach(function (a) { var on = a.getAttribute('data-route') === id; a.classList.toggle('active', on); if (on) { a.setAttribute('aria-current', 'page'); var nv = $('#nav'); if (nv.scrollWidth > nv.clientWidth) nv.scrollLeft = a.offsetLeft - nv.offsetLeft - 60; } else a.removeAttribute('aria-current'); });
    if (dari !== id) { bukaMenu(false); v.innerHTML = '<div class="card card-pad muted">Memuat data…</div>'; v.removeAttribute('data-r'); }
    try {
      await Promise.all((r.need || []).map(function (k) { return DB.get(k); }));
      if (n !== nrender) return;
      menu(); var t = document.createElement('section'), j = await r.view(t);
      if (n !== nrender) return;
      if (j && j.t) { $('#pageTitle').textContent = j.t; $('#pageSub').textContent = j.s || ''; document.title = j.t + ' - General Service'; }
      var fk = dari === id && ingatFokus(v); v.replaceChildren.apply(v, Array.prototype.slice.call(t.childNodes)); v.setAttribute('data-r', id); if (fk) fk();
    } catch (e) { console.error(e); if (n === nrender) { v.innerHTML = '<div class="card card-pad"><h4 class="section-title">Data belum bisa dimuat</h4><p>' + esc(e.message) + '</p>' + G.btn('Coba lagi', 'app.ulang', { cls: 'primary' }) + '</div>'; v.removeAttribute('data-r'); } }
    side(); kabar();
    if (S.gulir && id === 'pengaturan' && $(S.gulir)) { $(S.gulir).scrollIntoView({ block: 'start' }); S.gulir = ''; }
  };
  // Menu yang disembunyikan di Pengaturan
  function menu() { if (DB.peek('master')) G.$$('#nav [data-fitur]').forEach(function (e) { e.hidden = !G.fitur(e.getAttribute('data-fitur')); }); }
  // Penanda satu kolom atau tombol, untuk mencarinya lagi sesudah halaman digambar ulang
  function kunciEl(b) { var w = b.closest('[data-ri],[data-bi]'); return [b.tagName, b.id, b.type, b.form && b.form.id, w && (w.getAttribute('data-ri') || 'b' + w.getAttribute('data-bi'))].concat(['data-act', 'data-id', 'data-v', 'data-k', 'data-m', 'data-chg'].map(function (a) { return b.getAttribute(a); })).join('|'); }
  /*
   * Halaman yang sama digambar ulang: kolom yang sedang dipakai mendapat fokusnya lagi. Kalau barisnya sudah tidak ada di
   * tabel, mis. harga yang baru diisi hilang dari saringan "Belum ada harga", fokusnya pindah ke kolom isian berikutnya.
   */
  function ingatFokus(v) {
    var a = document.activeElement, q = 'input, select, textarea, button, a[href], tr[tabindex]', s = null, l, k; if (!a || !v.contains(a)) return null;
    l = G.$$(q, v); k = [a].concat(a.closest('td') ? l.slice(l.indexOf(a) + 1).filter(function (x) { return x.matches('td input'); }).slice(0, 30) : []).map(kunciEl);
    try { if (a.selectionStart != null) s = [a.selectionStart, a.selectionEnd, a.value.length]; } catch (e) { /* bukan kolom teks */ }
    return function () {
      var ada = {}, n = 0, e; G.$$(q, v).forEach(function (x) { var y = kunciEl(x); if (!ada[y]) ada[y] = x; });
      while (n < k.length && !ada[k[n]]) n++; e = ada[k[n]]; if (!e) return;
      e.focus({ preventScroll: true }); if (!e.select) return;
      // Isi yang tadinya terblok tetap terblok, jadi angka baru menggantikan angka lama
      if (n || (s && s[2] && s[0] === 0 && s[1] === s[2])) e.select(); else if (s) try { e.setSelectionRange(s[0], s[1]); } catch (x) { /* bukan kolom teks */ }
    };
  }
  // Gambar ulang tanpa mengubah posisi gulir. el: kolom pencarian, ditunggu sampai selesai mengetik
  var keepT;
  G.renderKeep = function (el) { clearTimeout(keepT); keepT = setTimeout(async function () { var y = root.scrollY; await G.render(); root.scrollTo(0, y); }, el ? 180 : 0); };
  function side() {
    var m = DB.mode();
    $('#sideData').innerHTML = '<div class="row"><span><i class="dot' + (S.putus ? ' putus' : m === 'browser' ? '' : ' on') + '"></i>' + (S.putus ? 'Internet terputus' : { github: 'Tersambung ke GitHub', situs: 'Mode lihat', browser: 'Tersimpan di browser ini' }[m]) + '</span></div>' +
      '<div class="side-user"><div class="avatar">' + esc(S.user.name.charAt(0).toUpperCase()) + '</div><div style="min-width:0"><b>' + esc(S.user.name) + '</b><div class="small">' + esc(Vault.ROLES[S.user.role].nama) + '</div></div><button type="button" class="icon-btn" data-act="app.keluar" title="Keluar" aria-label="Keluar">' + IC.out + '</button></div>';
  }

  // ---------- Login & akun pertama ----------
  function fieldL(id, label, ic, type, ac, ph) { return '<label class="lbl" for="' + id + '">' + label + '</label><div class="field">' + ic + '<input class="input" id="' + id + '" type="' + type + '" autocomplete="' + ac + '" placeholder="' + (ph || '') + '" required>' + (type === 'password' ? '<button type="button" class="eye" data-act="app.lihat" title="Tampilkan password" aria-label="Tampilkan password">' + IC.eye + '</button>' : '') + '</div>'; }
  function showLogin(err) {
    var el = $('#login'), first = !S.users.length, seed = root.GS_SEED;
    el.className = 'login photo';
    el.innerHTML = '<div class="login-hero"><div class="lg-photos" aria-hidden="true">' + HERO.map(function (h, i) { return '<div class="lg-photo' + (i ? '' : ' on') + '" style="background-image:url(\'' + h + '\')"></div>'; }).join('') + '<div class="lg-shade"></div></div><div class="lg-hero-inner"><div class="lg-logo">' + Brand.full('anim', '#ffffff') + '</div><div class="lg-copy"><div class="lg-eyebrow">Supply Chain Management · Rantau Field</div><h1>General<br><span class="lg-grad">Service</span></h1></div><div class="lg-dots">' + HERO.map(function (h, i) { return '<i class="' + (i ? '' : 'on') + '"></i>'; }).join('') + '</div></div></div>' +
      '<div class="login-side"><form class="login-card" id="loginForm" data-sub="app.' + (first ? 'daftar' : 'masuk') + '"><div class="lc-logo">' + Brand.mark() + '</div>' +
      (first ? '<h2>Buat akun Owner</h2><p class="muted">Website ini belum punya akun. Akun pertama menjadi Owner Utama.</p>' + fieldL('lgNama', 'Nama', IC.user, 'text', 'name', 'Nama Anda') + fieldL('lgUser', 'Username', IC.user, 'text', 'username', 'nama.pengguna') + fieldL('lgPw', 'Password', IC.lock, 'password', 'new-password', 'Minimal ' + Vault.PW_MIN + ' karakter') + fieldL('lgPw2', 'Ulangi password', IC.lock, 'password', 'new-password', '') +
        (seed ? '' : '<label class="lbl" for="lgSeed">File data awal atau cadangan</label><input class="input" type="file" id="lgSeed" accept=".json,application/json" style="margin-bottom:6px"><p class="small muted" style="margin:0 0 14px">Boleh dilewati dan diisi nanti di Pengaturan.</p>') + '<p class="small muted" style="margin:0 0 6px">Simpan password baik-baik. Password yang lupa tidak bisa dipulihkan.</p>'
        : '<h2>Selamat datang</h2><p class="muted">Masuk dengan akun yang diberikan Owner.</p>' + fieldL('lgUser', 'Username', IC.user, 'text', 'username', 'nama.pengguna') + fieldL('lgPw', 'Password', IC.lock, 'password', 'current-password', '••••••••') + '<label class="small remember"><input type="checkbox" id="lgRemember" checked> Ingat saya di perangkat ini</label>') +
      '<div class="lock-err" id="lgErr" role="alert">' + esc(err || '') + '</div><button class="btn primary lg-btn" type="submit"><span>' + (first ? 'Buat akun dan masuk' : 'Masuk') + '</span></button><div class="lc-foot"><span class="dot3"><i></i><i></i><i></i></span> Internal use only · Data terenkripsi</div></form></div>';
    clearInterval(heroT); var k = 0;
    heroT = setInterval(function () { var p = G.$$('#login .lg-photo'), d = G.$$('#login .lg-dots i'); if (!p.length) return clearInterval(heroT); k = (k + 1) % p.length; p.forEach(function (x, i) { x.classList.toggle('on', i === k); }); d.forEach(function (x, i) { x.classList.toggle('on', i === k); }); }, 7000);
  }
  // Data akun tidak bisa dimuat. Form akun baru tidak boleh muncul di sini, karena akunnya sebenarnya sudah ada
  function showGagal(pesan) {
    var el = $('#login'); el.className = 'login gagal';
    el.innerHTML = '<div class="login-side"><div class="login-card"><div class="lc-logo">' + Brand.mark() + '</div><h2>Belum bisa dibuka</h2><p class="muted">' + esc(pesan) + '</p><button type="button" class="btn primary lg-btn" data-act="app.muatUlang"><span>Coba lagi</span></button></div></div>';
  }
  var SESI = 'gs:sesi', HARI30 = 30 * 864e5;
  function akun(l, id) { return l.filter(function (x) { return x.id === id; })[0]; }
  function tulisSesi(o, simpan) { var t = JSON.stringify(Object.assign(o, { t: Date.now() })); try { sessionStorage.setItem(SESI, t); if (simpan) localStorage.setItem(SESI, t); } catch (e) { /* tanpa penyimpanan: login ulang tiap buka */ } }
  function sesi(simpan) { tulisSesi({ u: S.user, k: Vault.toB64(S.key), s: S.saveKey ? Vault.toB64(S.saveKey) : null, w: akun(S.users, S.user.id).salt }, simpan); }
  function hapusSesi() { try { [sessionStorage, localStorage].forEach(function (x) { x.removeItem(SESI); }); } catch (e) { /* abaikan */ } }
  async function bacaSesi() {
    var o, awet; try { awet = localStorage.getItem(SESI); o = JSON.parse(sessionStorage.getItem(SESI) || awet || 'null'); } catch (e) { o = null; }
    if (!o || !o.u) return null;
    // Perangkat yang 30 hari tidak dipakai harus login lagi
    if (o.t && Date.now() - o.t > HARI30) { hapusSesi(); return null; }
    // Password atau peran yang diganti di perangkat lain membuat sesi lama tidak berlaku
    function cocok() { var u = akun(S.users, o.u.id); return u && u.salt === o.w && u.role === o.u.role; }
    S.key = Vault.fromB64(o.k); S.saveKey = o.s ? Vault.fromB64(o.s) : null; var sah = cocok(), ragu = false;
    // Website perlu 1-2 menit memuat perubahan akun. Sebelum sesi ini dianggap tidak berlaku, tanya GitHub dulu
    if (!sah && S.saveKey) { await DB.unlockToken(); try { if (DB.mode() === 'github') { S.users = JSON.parse(await DB.baca('data/users.json')); sah = cocok(); } } catch (e) { ragu = !e.code; } }
    if (!sah) { if (!ragu) hapusSesi(); S.key = S.saveKey = null; S.token = ''; DB.reset(); return null; }
    tulisSesi(o, !!awet); return { user: o.u, key: S.key, saveKey: S.saveKey };
  }
  async function masukkan(r) {
    S.user = r.user; S.key = r.key; S.saveKey = r.saveKey; await DB.unlockToken(); await DB.mulai(); clearInterval(heroT); $('#login').className = 'login hidden'; $('#login').innerHTML = '';
    var ada = pulihIsian(); await G.render(); if (ada) G.toast('Isian yang belum disimpan sudah dikembalikan');
    // Halaman bisa tampil dari simpanan browser, jadi periksa apakah ada yang lebih baru
    if (DB.mode() === 'github' && Date.now() - (S.segar || 0) > 1e4) segarkan(true); else cekT = Date.now();
  }
  async function unduhCadangan(ket) { G.download(new Blob([JSON.stringify(await DB.backup())], { type: 'application/json' }), 'Cadangan General Service ' + G.today() + ket + '.json'); }
  // Isi file cadangan dalam kata-kata, mis. "12 request KRP, 398 reservasi rapat, 603 rumah"
  function isiCadangan(o) {
    return [[/^krp-/, 'request KRP'], [/^rapat-/, 'reservasi rapat'], [/^reservasi-/, 'reservasi pekerjaan'], [/^kerja-/, 'perbaikan'], [/^rdp$/, 'rumah'], [/^ac$/, 'unit AC'], [/^unit$/, 'kendaraan']].map(function (x) {
      return [Object.keys(o.files).reduce(function (a, k) { return a + (x[0].test(k) ? o.files[k].length : 0); }, 0), x[1]];
    }).concat([[(o.files.master.pekerja || []).length, 'pekerja']]).filter(function (x) { return x[0]; }).map(function (x) { return G.nf(x[0]) + ' ' + x[1]; }).join(', ') || 'pengaturan saja';
  }
  function cekPw(a, b) { return a.length < Vault.PW_MIN ? 'Password minimal ' + Vault.PW_MIN + ' karakter' : a !== b ? 'Ulangi password belum sama' : ''; }
  // Password mudah ditebak tetap diterima (pilihan pemilik), hanya diberi catatan kecil di bawah kolomnya
  function catatPw(form) {
    var e = form && form.querySelector('input[autocomplete="new-password"]'); if (!e) return;
    var kata = [form.getAttribute('data-v') || '', S.user ? S.user.name + ' ' + S.user.username : ''].concat(['lgNama', 'lgUser', 'n_nama', 'n_user'].map(function (id) { var x = form.querySelector('#' + id); return x ? x.value : ''; }));
    var di = e.closest('.field, .combo') || e, c = form.querySelector('.pw-cat'), ada = e.value.length >= Vault.PW_MIN && Vault.lemah(e.value, kata);
    if (ada && !c) di.insertAdjacentHTML('afterend', '<small class="pw-cat" role="status">Mudah ditebak, tetapi tetap bisa dipakai.</small>'); else if (!ada && c) c.remove();
  }
  function pwBaru(id) { return '<span class="combo"><input class="input" type="password" id="' + id + '" autocomplete="new-password" required>' + G.btn('Buatkan', 'app.buatPw', { v: id, title: 'Buat password acak dan salin' }) + '</span>'; }
  async function bacaJson(f) { try { return DB.cekCadangan(JSON.parse(await f.text())); } catch (e) { throw new Error(e instanceof SyntaxError ? 'File ini bukan data General Service.' : e.message); } }

  // ---------- Pengaturan ----------
  function sec(key, judul, isi) { var o = Store.load('setOpen', {}) || {}; return '<details class="card set-sec" data-sec="' + key + '"' + (o[key] ? ' open' : '') + '><summary><span class="set-t">' + judul + '</span><span class="set-chev" aria-hidden="true"></span></summary><div class="set-body">' + isi + '</div></details>'; }
  async function vSet(v) {
    var m = DB.peek('master'), s = m.rapat || {}, mg = G.canManage(), ow = S.user.role === 'owner', md = DB.mode(), th = Store.load('theme', 'light');
    // Akun yang baru ditambahkan di perangkat lain ikut terlihat
    if (mg && md === 'github') try { S.users = JSON.parse(await DB.baca('data/users.json')) || S.users; } catch (e) { console.warn(e); }
    var us = mg ? await Promise.all(S.users.map(async function (u) { try { return Object.assign({ role: u.role, id: u.id }, await Vault.decrypt(S.key, u.nm)); } catch (e) { return { role: u.role, id: u.id, n: '?', u: '?' }; } })) : [];
    v.innerHTML = '<div class="card card-pad"><div class="kepala"><div><b>' + esc(S.user.name) + '</b><div class="small muted">' + esc(S.user.username + ' · ' + Vault.ROLES[S.user.role].nama) + '</div></div>' + G.btn('Keluar', 'app.keluar') + '</div></div>' +
      sec('tampil', 'Tampilan', G.chips([['light', 'Terang'], ['dark', 'Gelap'], ['auto', 'Ikuti perangkat']], th, 'app.tema')) +
      sec('pw', 'Ganti password', '<form data-sub="app.gantiPw"><div class="fleet-form">' + G.fld('Password sekarang', '<input class="input" type="password" id="g_lama" autocomplete="current-password" required>', 'wide') + G.fld('Password baru', '<input class="input" type="password" id="g_baru" autocomplete="new-password" required>') + G.fld('Ulangi password baru', '<input class="input" type="password" id="g_baru2" autocomplete="new-password" required>') + '<div class="fleet-actions"><button class="btn primary" type="submit"' + (G.canEdit() ? '' : ' disabled') + '>Ganti password</button>' + (G.canEdit() ? '' : '<span class="small muted">Akun Viewer: minta Owner membuatkan password baru.</span>') + '</div></div></form>') +
      (mg ? sec('user', 'Pengguna (' + us.length + ')', G.table(['Nama', 'Username', 'Peran', ''], us.map(function (u) { return { c: ['<b>' + esc(u.n) + '</b>', esc(u.u), G.badge(Vault.ROLES[u.role].nama, u.role === 'viewer' ? '' : 'ro'), u.id === S.user.id || u.role === 'owner' ? '' : '<div class="fleet-acts">' + G.btn('Password baru', 'app.uReset', { cls: 'sm', id: u.id, v: u.u + '|' + u.n + '|' + u.role }) + G.btn('Cabut akses', 'app.uCabut', { cls: 'sm danger', id: u.id, v: u.n }) + '</div>'] }; })) +
        '<form data-sub="app.uTambah" style="margin-top:16px"><h4 class="section-title">Tambah pengguna</h4><div class="fleet-form">' + G.fld('Nama', G.inp('n_nama', '', { attr: 'required' })) + G.fld('Username', G.inp('n_user', '', { attr: 'required autocapitalize="off"' })) + G.fld('Password awal', pwBaru('n_pw'), '', 'Minimal ' + Vault.PW_MIN + ' karakter') + G.fld('Peran', G.sel('n_role', (ow ? ['coowner'] : []).concat(['admin', 'viewer']).map(function (r) { return [r, Vault.ROLES[r].nama + (r === 'viewer' ? ' (hanya lihat)' : r === 'admin' ? ' (input data)' : ' (input data dan pengguna)')]; }), 'admin')) + '<div class="fleet-actions"><button class="btn primary" type="submit">Tambah pengguna</button></div></div></form>') : '') +
      (G.canEdit() ? sec('konversi', 'Menu dan konversi Blanko', '<form data-sub="app.pagu"><h4 class="section-title">Harga tetap per paket dan fee</h4><p class="muted small" style="margin-top:0">Mengikuti harga satuan kontrak. Nilai pesanan ditambah fee, lalu dibagi harga ini untuk mendapat jumlah paketnya.</p><div class="fleet-form">' + G.fld('Berlaku mulai', G.sel('p_bln', G.blnDaftar(G.today().slice(0, 7), G.blnTambah(G.today().slice(0, 7), 12)).map(function (b) { return [b, G.monthName(b)]; }), G.today().slice(0, 7), 'app.paguBln'), 'wide') + '</div><div class="fleet-form" id="p_isi">' + isiPagu(G.today().slice(0, 7)) + '</div><div class="fleet-form"><div class="fleet-actions"><button class="btn primary" type="submit">Simpan harga paket dan fee</button></div></div></form>' +
        '<form data-sub="app.menu" style="margin-top:18px"><h4 class="section-title">Menu dan paketnya</h4><p class="muted small" style="margin-top:0">Paket yang otomatis terpilih saat menu dipesan. Harga satuan diisi di form reservasi. Satuan boleh lebih dari satu, dipisah garis miring, misalnya Wajan/Cup.</p><div class="menu-list">' + m.menu.filter(function (x) { return x.aktif !== false; }).map(menuRow).join('') + '</div><div class="toolbar formfoot"><button class="btn primary" type="submit">Simpan menu</button>' + G.btn('Tambah menu', 'app.menuTambah') + '</div></form>') +
        sec('rapat', 'Isian tetap form reservasi', '<form data-sub="app.setRapat"><div class="fleet-form">' + G.fld('Kepada', G.inp('s_kepada', s.kepada), 'wide') + G.fld('Perihal', G.inp('s_perihal', s.perihal), 'wide') + G.fld('Ruang rapat', G.inp('s_ruang', s.ruang)) + G.fld('Kode nomor form konsumsi', G.inp('s_kode', s.kode)) + G.fld('Cost Center', G.inp('s_cc', s.cc)) + G.fld('G/L Account', G.inp('s_gl', s.gl)) + G.fld('Diproses oleh', G.inp('s_p1', (s.proses || {}).nama)) + G.fld('Jabatan', G.inp('s_j1', (s.proses || {}).jab)) + G.fld('Pemroses pengganti', G.inp('s_p2', (s.proses2 || {}).nama), '', 'Dipakai bila pemroses utama adalah pemohon') + G.fld('Jabatan pengganti', G.inp('s_j2', (s.proses2 || {}).jab)) + '<div class="fleet-actions"><button class="btn primary" type="submit">Simpan</button></div></div></form>') : '') +
      (mg ? sec('fitur', 'Menu yang ditampilkan', '<label class="cekbox"><input type="checkbox" data-chg="app.fitur" data-v="beranda"' + (G.fitur('beranda') ? ' checked' : '') + '> <span>Beranda</span></label><p class="muted small ket2" style="margin:2px 0 12px">Halaman pertama sesudah masuk. Kalau dimatikan, yang pertama terbuka adalah Kendaraan KRP.</p><label class="cekbox"><input type="checkbox" data-chg="app.fitur" data-v="kontrak"' + (G.fitur('kontrak') ? ' checked' : '') + '> <span>Monitoring Kontrak dan Realisasi RK</span></label><p class="muted small ket2">Matikan selama data SAP belum siap. Datanya tetap tersimpan, dan nomor kontrak serta vendornya tetap dipakai di PDF.</p><label class="cekbox" style="margin-top:12px"><input type="checkbox" data-chg="app.fitur" data-v="bersih"' + (G.fitur('bersih') ? ' checked' : '') + '> <span>Cleaning Service dan Babat</span></label><p class="muted small ket2">Reservasi, rekap, dan daftar lokasinya tetap tersimpan selama dimatikan.</p><p class="muted small ket2">Pilihan ini berlaku untuk semua akun.</p>') : '') +
      (ow ? sec('gh', 'Koneksi GitHub', '<p style="margin-top:0">' + (md === 'github' ? G.badge('Tersambung', 'ok') + ' Setiap simpan langsung masuk ke repo <b>' + DB.REPO + '</b>.' : G.badge('Belum tersambung', 'warn') + ' Data masih tersimpan di browser ini saja. Pasang token agar pengguna lain melihat data yang sama.') + '</p><ol class="small steps"><li>Buka <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">pembuatan token GitHub</a>.</li><li>Repository access: <b>Only select repositories</b>, pilih <b>General-Service</b> saja.</li><li>Permissions: <b>Contents</b> = <b>Read and write</b>. Yang lain biarkan.</li><li>Tempel tokennya di bawah, lalu isi tanggal berakhirnya. Token disimpan terenkripsi dan hanya terbuka untuk akun yang boleh menyimpan data.</li></ol><form data-sub="app.token"><div class="fleet-form">' + G.fld(md === 'github' ? 'Token baru' : 'Token', '<input class="input masked" type="text" id="gh_tok" autocomplete="off" spellcheck="false" placeholder="github_pat_…" required>') + G.fld('Berlaku sampai', G.inp('gh_tgl', '', { type: 'date' })) + '<div class="fleet-actions"><button class="btn primary" type="submit">' + (md === 'github' ? 'Ganti token' : 'Hubungkan') + '</button></div></div></form>' +
        (md === 'github' ? '<form data-sub="app.tokenTgl" style="margin-top:18px"><h4 class="section-title">Masa berlaku token yang terpasang</h4><p class="muted small" style="margin-top:0">Tanggalnya ada di <a href="https://github.com/settings/personal-access-tokens" target="_blank" rel="noopener">daftar token GitHub</a>. Beranda mengingatkan 14 hari sebelumnya.</p><div class="combo"><input class="input" type="date" id="gh_exp" value="' + esc(m.tokenExp || '') + '" aria-label="Token berlaku sampai"><button class="btn" type="submit">Simpan tanggal</button></div></form>' : '')) : '') +
      (mg ? sec('cadangan', 'Cadangan data', '<p class="muted small" style="margin-top:0">File cadangan berisi semua data tanpa enkripsi, termasuk nama dan nomor HP. Simpan di tempat yang aman.' + ((m.cadangan || {}).tgl ? ' Terakhir diunduh ' + esc(G.fmtDate(m.cadangan.tgl) + ' oleh ' + m.cadangan.by) + '.' : '') + '</p><div class="toolbar">' + G.btn('Unduh cadangan', 'app.cadangan', { cls: 'primary' }) + (ow ? '<label class="btn">Pulihkan dari file<input type="file" id="f_pulih" data-chg="app.pulih" accept=".json,application/json" hidden></label>' : '') + '</div>') : '');
    G.$$('details[data-sec]', v).forEach(function (d) { d.addEventListener('toggle', function () { var o = Store.load('setOpen', {}) || {}; o[d.getAttribute('data-sec')] = d.open; Store.save('setOpen', o); }); });
  }
  function isiPagu(b) { return G.mod.rapat.KAT.map(function (k, i) { var h = G.mod.rapat.pagu(k[0], b); return G.fld(k[0] + ' (Rp per ' + k[1] + ')', G.inp('p_' + i, h ? G.nf(h) : '', { attr: 'inputmode="numeric"' })); }).join('') + G.fld('Fee (%)', G.inp('p_fee', G.atur('rapat', b).fee == null ? '' : G.nf(G.atur('rapat', b).fee), { mode: 'decimal' }), '', 'Ditambahkan ke harga riil sebelum dikonversi') + G.masaAtur('rapat', b); }
  function menuRow(x) {
    return '<div class="item-row mn" data-mid="' + esc(x.id) + '"><input class="input sm" data-k="n" value="' + esc(x.n) + '" placeholder="Nama menu" aria-label="Nama menu"><select class="select sm" data-k="g" aria-label="Jenis">' + G.opts(['Makan', 'Minum', 'Perlengkapan'], x.g) + '</select><input class="input sm sat" data-k="s" value="' + esc(x.s) + '" placeholder="Satuan" aria-label="Satuan"><select class="select sm" data-k="ke" aria-label="Paket Blanko">' + G.opts([['', 'Tidak dikonversi']].concat(G.mod.rapat.KAT.map(function (k) { return k[0]; })), x.ke) + '</select></div>';
  }
  // Halaman login membaca daftar akun dari website yang tayang, jadi akun baru perlu waktu
  function NANTI() { return DB.mode() === 'github' ? '. Bisa dipakai masuk sekitar 2 menit lagi.' : ''; }
  async function kerja(teks, fn, ok) { G.loading(teks); try { await fn(); if (ok) G.toast(ok); await G.render(); return true; } catch (e) { G.toast(e.message, true); return false; } finally { G.loading(false); } }

  G.routes.pengaturan = { t: 'Pengaturan', s: 'Akun, pengguna, dan isian tetap', need: ['master'], view: vSet };
  G.tema = function (t) { var d = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches); document.documentElement.setAttribute('data-theme', d ? 'dark' : 'light'); };
  G.mod.app = {
    closeDrawer: function () { return tutupLapis(); }, ulang: function () { DB.reset(); return G.render(); }, muatUlang: function () { location.reload(); },
    lihat: function (el) { var i = el.parentNode.querySelector('input'), on = i.type === 'password'; i.type = on ? 'text' : 'password'; el.classList.toggle('on', on); },
    navigasi: function () { bukaMenu(!$('.sidebar').classList.contains('buka')); },
    buatPw: function (el) { var e = document.getElementById(el.getAttribute('data-v')); e.type = 'text'; e.value = Vault.acakPw(); catatPw(e.form); return G.copy(e.value, 'Password dibuat dan tersalin. Kirim langsung ke orangnya.'); },
    keluar: function () { S.user = null; hapusSesi(); try { sessionStorage.removeItem(ISIAN); } catch (e) { /* abaikan */ } location.reload(); },
    masuk: async function () {
      $('#lgErr').textContent = ''; G.loading('Memeriksa akun…');
      try { var ing = $('#lgRemember').checked, r = await Vault.login(S.users, $('#lgUser').value, $('#lgPw').value); S.user = r.user; S.key = r.key; S.saveKey = r.saveKey; sesi(ing); await masukkan(r); } catch (e) { S.user = null; if ($('#lgErr')) $('#lgErr').textContent = e.message; else G.toast(e.message, true); } finally { G.loading(false); }
    },
    daftar: async function () {
      var nama = G.val('lgNama'), u = G.val('lgUser'), pw = $('#lgPw').value, er = cekPw(pw, $('#lgPw2').value), f = $('#lgSeed') && $('#lgSeed').files[0]; $('#lgErr').textContent = er; if (er) return;
      G.loading('Menyiapkan website…');
      try {
        var seed = root.GS_SEED || (f ? await bacaJson(f) : null); S.key = Vault.newKey(); S.saveKey = Vault.newKey();
        var ent = await Vault.makeUser(u, pw, 'owner', nama, S.key, S.saveKey); S.user = { id: ent.id, name: nama, username: u.toLowerCase(), role: 'owner' }; S.published = false;
        // Data dulu, akun belakangan: kalau data gagal disimpan, halaman ini muncul lagi dan bisa diulang
        if (seed) await DB.restore(seed); await DB.saveUsers(function () { return [ent]; }); sesi(true); await masukkan({ user: S.user, key: S.key, saveKey: S.saveKey });
      } catch (e) { S.user = null; S.users = []; if ($('#lgErr')) $('#lgErr').textContent = e.message; } finally { G.loading(false); }
    },
    tema: function (el) { var t = el.getAttribute('data-v'); Store.save('theme', t); G.tema(t); G.render(); },
    gantiPw: async function () {
      var a = $('#g_lama').value, b = $('#g_baru').value, er = cekPw(b, $('#g_baru2').value); if (er) return G.toast(er, true);
      return kerja('Mengganti password…', async function () { try { await Vault.login(S.users, S.user.username, a); } catch (e) { throw new Error('Password sekarang salah'); } var ent = await Vault.makeUser(S.user.username, b, S.user.role, S.user.name, S.key, S.saveKey); await DB.saveUsers(function (l) { return l.map(function (u) { return u.id === ent.id ? ent : u; }); }); sesi(!!localStorage.getItem(SESI)); }, 'Password diganti');
    },
    uTambah: async function () {
      var n = G.val('n_nama'), u = G.val('n_user'), pw = $('#n_pw').value, r = G.val('n_role'), er = cekPw(pw, pw); if (er) return G.toast(er, true); if (/\s/.test(u)) return G.toast('Username tidak boleh memakai spasi', true);
      return kerja('Menambah pengguna…', async function () { var ent = await Vault.makeUser(u, pw, r, n, S.key, S.saveKey); await DB.saveUsers(function (l) { if (l.some(function (x) { return x.id === ent.id; })) throw new Error('Username ' + u + ' sudah dipakai'); return l.concat([ent]); }); }, n + ' ditambahkan' + NANTI());
    },
    uReset: function (el) { var p = el.getAttribute('data-v').split('|'); G.drawer('Password baru', esc(p[1]), '<form data-sub="app.uResetSimpan" data-v="' + esc(el.getAttribute('data-v')) + '"><div class="fleet-form">' + G.fld('Password baru', pwBaru('x_pw'), 'wide', 'Minimal ' + Vault.PW_MIN + ' karakter') + '<div class="fleet-actions"><button class="btn primary" type="submit">Simpan</button></div></div></form>'); },
    uResetSimpan: async function (el) { var p = el.getAttribute('data-v').split('|'), pw = $('#x_pw').value, er = cekPw(pw, pw); if (er) return G.toast(er, true); if (await kerja('Menyimpan…', async function () { var ent = await Vault.makeUser(p[0], pw, p[2], p[1], S.key, S.saveKey); await DB.saveUsers(function (l) { return l.map(function (u) { return u.id === ent.id ? ent : u; }); }); }, 'Password ' + p[1] + ' diganti' + NANTI())) G.closeDrawer(); },
    uCabut: async function (el) { var id = el.getAttribute('data-id'), n = el.getAttribute('data-v'); if (await G.ask('Cabut akses ' + n + '?', 'Akun ini tidak bisa masuk lagi. Data yang pernah diinput tetap ada. Bila orangnya sudah pindah, ganti juga token di Koneksi GitHub.', 'Cabut akses', true)) return kerja('Menyimpan…', function () { return DB.saveUsers(function (l) { return l.filter(function (u) { return u.id !== id; }); }); }, 'Akses ' + n + ' dicabut'); },
    menuTambah: function () { $('.menu-list').insertAdjacentHTML('beforeend', menuRow({ id: G.uid('M'), n: '', g: 'Makan', s: '', ke: 'Snack Box' })); G.$$('.menu-list [data-k="n"]').pop().focus(); },
    menu: function () {
      var rows = G.$$('[data-mid]').map(function (d) { var o = { id: d.getAttribute('data-mid') }; G.$$('[data-k]', d).forEach(function (e) { o[e.getAttribute('data-k')] = e.value.trim(); }); return o; });
      // Menu yang namanya dikosongkan dinonaktifkan, tidak dihapus
      return kerja('Menyimpan…', function () { return DB.save({ master: function (m) { var by = {}; m.menu.forEach(function (x) { by[x.id] = x; }); rows.forEach(function (r) { if (r.n) { if (by[r.id]) Object.assign(by[r.id], r); else m.menu.push(r); } else if (by[r.id]) by[r.id].aktif = false; }); return m; } }, 'pengaturan'); }, 'Menu tersimpan');
    },
    pagu: function () {
      var o = {}, salah = ''; G.mod.rapat.KAT.forEach(function (k, i) { var v = G.val('p_' + i), h = G.mod.rapat.uang(v); if (v && !h) salah = k[0]; if (h) o[k[0]] = h; }); var fs = G.val('p_fee'), fee = fs ? G.angka(fs) : '';
      if (salah) return G.toast('Harga ' + salah + ' tidak terbaca. Contoh: 20.000', true);
      if (fs && !(fee >= 0 && fee <= 100)) return G.toast('Fee diisi 0 sampai 100', true);
      return kerja('Menyimpan…', function () { return DB.save({ master: G.simpanAtur('rapat', G.val('p_bln'), Object.assign({ pagu: o }, fs || G.atur('rapat', G.val('p_bln')).fee != null ? { fee: fee } : {}), G.val('a_lama')) }, 'pengaturan'); }, 'Harga paket dan fee tersimpan');
    },
    paguBln: function (el) { $('#p_isi').innerHTML = isiPagu(el.value); },
    setRapat: function () { var o = { kepada: G.val('s_kepada'), perihal: G.val('s_perihal'), ruang: G.val('s_ruang'), kode: G.val('s_kode'), cc: G.val('s_cc'), gl: G.val('s_gl'), proses: { nama: G.val('s_p1'), jab: G.val('s_j1') }, proses2: { nama: G.val('s_p2'), jab: G.val('s_j2') } }; return kerja('Menyimpan…', function () { return DB.save({ master: function (m) { m.rapat = Object.assign({}, m.rapat, o); return m; } }, 'pengaturan'); }, 'Isian tetap tersimpan'); },
    fitur: function (el) {
      var k = el.getAttribute('data-v'), on = el.type === 'checkbox' ? el.checked : true;
      return kerja('Menyimpan…', function () { return DB.save({ master: function (m) { m.fitur = Object.assign({}, m.fitur); m.fitur[k] = on; return m; } }, 'pengaturan'); }, on ? 'Menu ditampilkan lagi' : 'Menu disembunyikan. Datanya tetap tersimpan.');
    },
    // Buka Pengaturan langsung di bagian tertentu
    keSet: function (el) { var k = el.getAttribute('data-v'), o = Store.load('setOpen', {}) || {}; o[k] = true; Store.save('setOpen', o); S.gulir = '[data-sec="' + k + '"]'; if (G.route() === 'pengaturan') return G.render(); location.hash = '#/pengaturan'; },
    token: async function () {
      var t = $('#gh_tok').value.trim(), tgl = G.val('gh_tgl'), ada = (DB.peek('master') || {}).tokenExp, baru; $('#gh_tok').value = '';
      // Token baru punya masa berlaku sendiri, jadi tanggal token lama tidak dipakai lagi
      if (await kerja('Menghubungkan ke GitHub…', async function () { baru = await DB.setToken(t); if (tgl || ada) await DB.save({ master: function (m) { m.tokenExp = tgl; return m; } }, 'pengaturan'); }, 'Tersambung ke GitHub') && baru) G.toast('Semua data sudah terkirim ke GitHub');
    },
    tokenTgl: function () { var tgl = G.val('gh_exp'); return kerja('Menyimpan…', function () { return DB.save({ master: function (m) { m.tokenExp = tgl; return m; } }, 'pengaturan'); }, 'Tanggal tersimpan'); },
    cadangan: async function () { if (!(await G.ask('Unduh cadangan?', 'File berisi semua data tanpa enkripsi. Simpan di tempat yang aman.', 'Unduh'))) return; return kerja('Menyiapkan cadangan…', async function () { await unduhCadangan(''); await DB.save({ master: function (m) { m.cadangan = { tgl: G.today(), by: G.me() }; return m; } }, 'pengaturan'); }, 'Cadangan diunduh'); },
    pulih: async function (el) {
      var f = el.files[0]; el.value = ''; if (!f) return; var o; try { o = await bacaJson(f); } catch (e) { return G.toast(e.message, true); }
      if (!(await G.ask('Ganti data dengan cadangan ini?', '<p><b>' + esc(f.name) + '</b>' + (o.at ? ', dibuat ' + esc(G.stampTxt(o.at)) : '') + '. Isinya ' + isiCadangan(o) + '.</p><p>Catatan yang dibuat sesudah cadangan ini bisa hilang. Data yang sekarang diunduh dulu ke perangkat ini sebagai pengaman.</p>', 'Ganti data', true))) return;
      return kerja('Memulihkan data…', async function () { await unduhCadangan(' sebelum dipulihkan'); return DB.restore(o, 'pemulihan cadangan'); }, 'Data dipulihkan');
    }
  };

  // ---------- Isian form yang belum disimpan ----------
  var FM = G.FM, ISIAN = 'gs:isian';
  function simpanIsian() {
    if (!S.user) return; var o = {}; Object.keys(FM).forEach(function (k) { var d = FM[k].ambil(); if (d) o[k] = d; });
    try { if (Object.keys(o).length) sessionStorage.setItem(ISIAN, JSON.stringify({ u: S.user.id, o: o })); else sessionStorage.removeItem(ISIAN); } catch (e) { /* penyimpanan penuh atau diblokir */ }
  }
  function pulihIsian() {
    try {
      var d = JSON.parse(sessionStorage.getItem(ISIAN) || 'null'); sessionStorage.removeItem(ISIAN); if (!d || d.u !== S.user.id || !G.canEdit()) return false;
      return Object.keys(d.o).filter(function (k) { if (FM[k]) FM[k].pasang(d.o[k]); return FM[k]; }).length > 0;
    } catch (e) { console.warn(e); return false; }
  }

  // ---------- Data, hari, dan versi terbaru tanpa memuat ulang halaman ----------
  var cekT = 0, sedang = false, verT = Date.now(), tglKini = G.today(), VER = root.document && document.currentScript && (document.currentScript.src.match(/\?v=(\w+)/) || [])[1], baruV = '', muatT = 0, sentuh = 0;
  function kabar() {
    var a = [], ow = S.user && S.user.role === 'owner';
    if (baruV && S.user) a.push('<div class="note ok kepala"><span>Versi baru website sudah siap dan dimuat sendiri begitu Anda selesai mengisi.</span>' + G.btn('Muat ulang', 'app.muatUlang', { cls: 'sm primary' }) + '</div>');
    if (S.mati) a.push('<div class="note warn kepala"><span>Token GitHub tidak berlaku lagi. Data masih bisa dilihat, tetapi belum bisa disimpan' + (ow ? '.' : ' sampai Owner memasang token baru.') + '</span>' + (ow ? '<a class="btn sm" href="#/pengaturan">Pasang token baru</a>' : '') + '</div>');
    $('#kabar').innerHTML = a.join('');
  }
  // Ambil simpanan orang lain. Form dan tabel yang sedang diisi tidak ikut digambar ulang
  async function segarkan(paksa) {
    var jeda = DB.mode() === 'situs' ? 3e5 : 5e4; if (!S.user || DB.mode() === 'browser' || sedang || (!paksa && Date.now() - cekT < jeda)) return;
    sedang = true; cekT = Date.now();
    try { var ada = await DB.cek(); S.putus = false; if (ada) await gambarBaru(); } catch (e) { S.putus = !e.code; if (e.mati) await gambarBaru(); console.warn(e.message); } finally { sedang = false; if (S.user) { side(); kabar(); } }
  }
  function terbuka() { return ['#drawer.open', '#modal:not(.hidden)', '#viewer:not(.hidden)', '#loading:not(.hidden)'].some(function (q) { return $(q); }); }
  async function gambarBaru() {
    var id = G.route(), v = $('#view'), a = document.activeElement; if (terbuka() || G.adaDraf() || v.getAttribute('data-r') !== id) return;
    if (FM[id] && (FM[id].ambil() || v.contains(a))) return FM[id].segar();
    if (id !== 'pengaturan') G.renderKeep(a && v.contains(a) && a.id ? a : null);
  }
  function hariBaru() {
    var k = G.today(), l = tglKini; if (k === l) return; tglKini = k; Object.keys(FM).forEach(function (f) { FM[f].hari(l, k); });
    if (!terbuka() && !G.adaDraf() && G.route() !== 'pengaturan') G.renderKeep(document.activeElement);
  }
  /*
   * Tab yang dibiarkan terbuka tetap memakai kode lama. Bandingkan dengan yang sedang tayang, lalu muat ulang sendiri
   * seperti web Warehouse. Ditunda selama ada yang diketik, tabel yang belum disimpan, atau jendela yang terbuka.
   * Isian form tersimpan dan dikembalikan sesudahnya. Tiap versi hanya dimuat ulang sekali, sesudah itu lewat tombol.
   */
  async function cekVersi(jeda) {
    if (!VER || Date.now() - verT < (jeda || 55e3)) return; verT = Date.now();
    try { var r = await fetch(location.pathname + '?v=' + Date.now(), { cache: 'no-store' }), m = r.ok && (await r.text()).match(/js\/app\.js\?v=(\w+)/); if (m && m[1] > VER) { baruV = m[1]; pakaiBaru(); } } catch (e) { /* dicoba lagi nanti */ }
  }
  function sibuk() {
    return Date.now() - sentuh < 1e4 || terbuka() || G.adaDraf() || (!(S.user && FM[G.route()]) && G.$$('#view input, #view textarea, #login input').some(function (x) { return !/^(checkbox|radio|file)$/.test(x.type) && x.value !== x.defaultValue; }));
  }
  function pakaiBaru() {
    clearTimeout(muatT); var k = 'gs:muat-' + baruV;
    try { if (sessionStorage.getItem(k)) return kabar(); if (sibuk()) { kabar(); muatT = setTimeout(pakaiBaru, 5000); return; } sessionStorage.setItem(k, '1'); } catch (e) { return kabar(); }
    G.toast('Versi baru website tersedia, memuat ulang…'); setTimeout(function () { location.reload(); }, 900);
  }
  function detak() { cekVersi(); if (!S.user) return; hariBaru(); segarkan(); }
  ['pointerdown', 'keydown', 'input'].forEach(function (n) { document.addEventListener(n, function () { sentuh = Date.now(); }, true); });

  // ---------- Kejadian: data-act (klik), data-chg (ubah), data-inp (ketik), data-sub (kirim form) ----------
  function kirim(name, el, ev) {
    var p = name.split('.'), f = G.mod[p[0]] && G.mod[p[0]][p[1]]; if (!f) return console.error('Aksi tidak dikenal: ' + name);
    try { var r = f(el, ev); if (r && r.catch) r.catch(function (e) { console.error(e); G.loading(false); G.toast(e.message, true); }); return r; } catch (e) { console.error(e); G.toast(e.message, true); }
  }
  /*
   * Klik pertama sesudah mengetik. Begitu tombol ditekan, kolom yang baru diisi dihitung dulu dan halamannya bisa
   * bergeser atau digambar ulang, lalu browser menganggap tombolnya batal diklik. Klik itu diteruskan ke tombol yang
   * ditekan tadi. Kolom yang ikut digambar ulang mendapat fokusnya lagi.
   */
  var tekan = null;
  function posisi(b) { var r = b.getBoundingClientRect(); return Math.round(r.left) + ',' + Math.round(r.top); }
  function teruskan(t) {
    tekan = null; var b = t.b, ganti = !b.isConnected; if (ganti) b = G.$$(b.tagName).filter(function (x) { return kunciEl(x) === t.k; })[0];
    if (!b || b.disabled || (!ganti && posisi(b) === t.p)) return false;
    if (/^(BUTTON|A)$/.test(b.tagName)) b.click(); else b.focus(); return true;
  }
  document.addEventListener('pointerdown', function (e) {
    var b = e.target.closest('button, a[href], input, select, textarea'), a = document.activeElement;
    tekan = b && b !== a && e.isPrimary && e.button === 0 && a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) ? { b: b, k: kunciEl(b), p: posisi(b), x: e.clientX, y: e.clientY } : null;
  }, true);
  ['pointercancel', 'contextmenu'].forEach(function (n) { document.addEventListener(n, function () { tekan = null; }, true); });
  function dekat(e, t) { return Math.abs(e.clientX - t.x) < 12 && Math.abs(e.clientY - t.y) < 12; }
  // Tombol yang digambar ulang tidak menerima kejadian klik sama sekali, jadi diperiksa saat jari atau tetikus diangkat
  document.addEventListener('pointerup', function (e) { var t = tekan; if (!t) return; if (dekat(e, t)) setTimeout(function () { if (tekan === t) teruskan(t); }, e.pointerType === 'mouse' ? 0 : 400); else tekan = null; }, true);
  document.addEventListener('click', function (e) {
    var t = tekan; if (!t || !e.isTrusted) return;
    if (t.b.contains(e.target) || !dekat(e, t)) { tekan = null; return; }
    if (teruskan(t)) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  document.addEventListener('click', function (e) { var a = e.target.closest('[data-act]'); if (a && a.getAttribute('data-act') && !a.disabled) { if ($('#loading').classList.contains('hidden')) kirim(a.getAttribute('data-act'), a, e); } else if (e.target.id === 'scrim') tutupLapis(); }); // selama masih menyimpan, tombol tidak menerima Enter
  // Isian jam: titik dua muncul sendiri setelah empat angka, dan dirapikan sebelum isian lain membacanya
  document.addEventListener('input', function (e) { var t = e.target; if (t.matches && t.matches('[data-jam]') && /^\d{4}$/.test(t.value) && !/^delete/.test(e.inputType || '')) t.value = t.value.slice(0, 2) + ':' + t.value.slice(2); }, true);
  document.addEventListener('change', function (e) { var t = e.target; if (!t.matches || !t.matches('[data-jam]') || !t.value.trim()) return; var j = G.jam24(t.value); if (!j) G.toast('Jam tidak terbaca. Isi 00:00 sampai 23:59, contoh 13:30', true); t.value = j; }, true);
  document.addEventListener('change', function (e) { var c = e.target.getAttribute && e.target.getAttribute('data-chg'); if (c) kirim(c, e.target, e); });
  document.addEventListener('input', function (e) { var c = e.target.getAttribute && e.target.getAttribute('data-inp'); if (c) kirim(c, e.target, e); if (e.target.form) catatPw(e.target.form); });
  document.addEventListener('submit', function (e) {
    var s = e.target.getAttribute('data-sub'); if (!s) return; e.preventDefault();
    if (e.target._jalan) return; e.target._jalan = true; // cegah kirim ganda
    Promise.resolve(kirim(s, e.target, e)).finally(function () { e.target._jalan = false; });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') tutupLapis();
    if (e.key === 'Tab') G.kurungTab(e);
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.kpi-click, tr[data-act]')) { e.preventDefault(); e.target.click(); }
    // Di tabel isian, Enter turun ke baris berikutnya di kolom yang sama, seperti di Excel
    else if (e.key === 'Enter' && e.target.matches && e.target.matches('td input[data-chg]')) {
      var a = e.target, l = G.$$('td input[data-chg]', $('#view')).filter(function (x) { return ['data-chg', 'data-k', 'data-m'].every(function (k) { return x.getAttribute(k) === a.getAttribute(k); }); }), n = l[l.indexOf(a) + (e.shiftKey ? -1 : 1)];
      e.preventDefault(); if (n) { n.focus(); n.select(); } else a.blur();
    }
  });
  // Pertanyaan yang masih terbuka dianggap dijawab Batal
  function batalTanya() { var b = $('#modal:not(.hidden) [data-r="0"]'); if (b) b.click(); return !!b; }
  // Menutup dokumen atau drawer yang sedang terbuka. kembali: lewat tombol Kembali, langkah riwayatnya sudah terpakai
  async function tutupLapis(kembali) {
    var t = kembali && batalTanya(), v = !$('#viewer').classList.contains('hidden'), diam = t || !$('#loading').classList.contains('hidden');
    if (!v && !$('#drawer').classList.contains('open')) return;
    if (diam || (!v && G.drawerDiisi())) {
      if (kembali) { G.lapis(); kembali = false; } // belum ditutup, langkahnya dipasang lagi
      if (diam || !(await G.ask('Tutup tanpa menyimpan?', 'Isian di sini belum disimpan dan akan hilang.', 'Tutup', true))) return;
    }
    if (v) G.mod.tko.tutup(); else G.closeDrawer(); if (!kembali) G.lapisLepas();
  }
  root.addEventListener('popstate', function () { if (G.lapisMundur()) tutupLapis(true); });
  root.addEventListener('hashchange', function () { batalTanya(); if ($('#viewer').innerHTML) G.mod.tko.tutup(); G.closeDrawer(); root.scrollTo(0, 0); G.render(); });
  root.addEventListener('beforeunload', function (e) { if (G.adaDraf()) e.preventDefault(); });
  root.addEventListener('pagehide', simpanIsian);
  document.addEventListener('visibilitychange', function () { if (document.hidden) simpanIsian(); else { cekVersi(5000); detak(); } });
  setInterval(function () { if (!document.hidden) detak(); }, 60000);

  G.start = async function () {
    G.tema(Store.load('theme', 'light')); cekVersi(-1);
    try {
      if (!(root.crypto && crypto.subtle) || !root.CompressionStream) throw new Error('Browser ini terlalu lama. Pakai Chrome, Edge, atau Safari versi terbaru.');
      await DB.boot(); var s = await bacaSesi(); if (s) await masukkan(s); else showLogin();
    } catch (e) { console.error(e); showGagal(e.message); }
  };
  G.start();
})(typeof self !== 'undefined' ? self : this);
