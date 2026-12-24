/* Kerangka aplikasi: login, pembuatan akun pertama, menu, pengaturan, dan pengiriman kejadian ke modul. */
(function (root) {
  'use strict';
  var G = root.GS, S = G.S, esc = G.esc, $ = G.$;
  var HERO = root.GS_HERO || ['assets/hero/pertamina-1-kilang.jpg', 'assets/hero/pertamina-2-gudang.jpg'], AWAL = 'krp', heroT, nrender = 0;
  var IC = {
    user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
    lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    out: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></svg>'
  };

  // ---------- Rute ----------
  // #/kontrak/K-123 -> rute "kontrak", G.param "K-123"
  G.route = function () { var p = location.hash.replace(/^#\/?/, '').split('/'), r = p[0]; G.param = G.routes[r] && p[1] ? decodeURIComponent(p[1]) : ''; return G.routes[r] ? r : AWAL; };
  G.render = async function () {
    if (!S.user) return;
    var n = ++nrender, id = G.route(), r = G.routes[id], v = $('#view');
    $('#pageTitle').textContent = r.t; $('#pageSub').textContent = r.s; document.title = r.t + ' - General Service';
    G.$$('.nav a[data-route]').forEach(function (a) { var on = a.getAttribute('data-route') === id; a.classList.toggle('active', on); if (on) { a.setAttribute('aria-current', 'page'); var nv = $('#nav'); if (nv.scrollWidth > nv.clientWidth) nv.scrollLeft = a.offsetLeft - nv.offsetLeft - 60; } else a.removeAttribute('aria-current'); });
    if (v.getAttribute('data-r') !== id) v.innerHTML = '<div class="card card-pad muted">Memuat data…</div>';
    try {
      for (var i = 0; i < (r.need || []).length; i++) await DB.get(r.need[i]);
      if (n !== nrender) return;
      var t = document.createElement('section'), j = await r.view(t);
      if (n !== nrender) return;
      if (j && j.t) { $('#pageTitle').textContent = j.t; $('#pageSub').textContent = j.s || ''; document.title = j.t + ' - General Service'; }
      v.replaceChildren.apply(v, Array.prototype.slice.call(t.childNodes)); v.setAttribute('data-r', id);
    } catch (e) { console.error(e); if (n === nrender) { v.innerHTML = '<div class="card card-pad"><h4 class="section-title">Data belum bisa dimuat</h4><p>' + esc(e.message) + '</p>' + G.btn('Coba lagi', 'app.ulang', { cls: 'primary' }) + '</div>'; v.removeAttribute('data-r'); } }
    side();
  };
  // Gambar ulang tanpa kehilangan fokus kolom pencarian dan posisi gulir
  var keepT;
  G.renderKeep = function (el) {
    clearTimeout(keepT);
    keepT = setTimeout(async function () {
      var id = el && el.id, y = root.scrollY, a = el && el.selectionStart; await G.render(); root.scrollTo(0, y);
      var e = id && document.getElementById(id); if (e) { e.focus(); try { e.setSelectionRange(a, a); } catch (x) { /* bukan kolom teks */ } }
    }, el ? 180 : 0);
  };
  function side() {
    var m = DB.mode();
    $('#sideData').innerHTML = '<div class="row"><span><i class="dot' + (m === 'browser' ? '' : ' on') + '"></i>' + ({ github: 'Tersambung ke GitHub', situs: 'Mode lihat', browser: 'Tersimpan di browser ini' })[m] + '</span></div>' +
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
  function sesi(simpan) {
    var o = JSON.stringify({ u: S.user, k: Vault.toB64(S.key), s: S.saveKey ? Vault.toB64(S.saveKey) : null, w: S.users.filter(function (x) { return x.id === S.user.id; })[0].salt });
    try { sessionStorage.setItem('gs:sesi', o); if (simpan) localStorage.setItem('gs:sesi', o); } catch (e) { /* tanpa penyimpanan: login ulang tiap buka */ }
  }
  function bacaSesi() {
    try {
      var o = JSON.parse(sessionStorage.getItem('gs:sesi') || localStorage.getItem('gs:sesi') || 'null'), u = o && S.users.filter(function (x) { return x.id === o.u.id; })[0];
      // Password atau peran yang diganti di perangkat lain membuat sesi lama tidak berlaku
      if (!u || u.salt !== o.w || u.role !== o.u.role) return null;
      return { user: o.u, key: Vault.fromB64(o.k), saveKey: o.s ? Vault.fromB64(o.s) : null };
    } catch (e) { return null; }
  }
  async function masukkan(r) { S.user = r.user; S.key = r.key; S.saveKey = r.saveKey; await DB.unlockToken(); clearInterval(heroT); $('#login').className = 'login hidden'; $('#login').innerHTML = ''; await G.render(); }
  function cekPw(a, b) { return a.length < Vault.PW_MIN ? 'Password minimal ' + Vault.PW_MIN + ' karakter' : a !== b ? 'Ulangi password belum sama' : ''; }
  async function bacaJson(f) { try { return DB.cekCadangan(JSON.parse(await f.text())); } catch (e) { throw new Error(e instanceof SyntaxError ? 'File ini bukan data General Service.' : e.message); } }

  // ---------- Pengaturan ----------
  function sec(key, judul, isi) { var o = Store.load('setOpen', {}) || {}; return '<details class="card set-sec" data-sec="' + key + '"' + (o[key] ? ' open' : '') + '><summary><span class="set-t">' + judul + '</span><span class="set-chev" aria-hidden="true"></span></summary><div class="set-body">' + isi + '</div></details>'; }
  async function vSet(v) {
    var m = DB.peek('master'), s = m.rapat || {}, mg = G.canManage(), ow = S.user.role === 'owner', md = DB.mode(), th = Store.load('theme', 'light');
    var us = mg ? await Promise.all(S.users.map(async function (u) { try { return Object.assign({ role: u.role, id: u.id }, await Vault.decrypt(S.key, u.nm)); } catch (e) { return { role: u.role, id: u.id, n: '?', u: '?' }; } })) : [];
    v.innerHTML = '<div class="card card-pad"><div class="kepala"><div><b>' + esc(S.user.name) + '</b><div class="small muted">' + esc(S.user.username + ' · ' + Vault.ROLES[S.user.role].nama) + '</div></div>' + G.btn('Keluar', 'app.keluar') + '</div></div>' +
      sec('tampil', 'Tampilan', G.chips([['light', 'Terang'], ['dark', 'Gelap'], ['auto', 'Ikuti perangkat']], th, 'app.tema')) +
      sec('pw', 'Ganti password', '<form data-sub="app.gantiPw"><div class="fleet-form">' + G.fld('Password sekarang', '<input class="input" type="password" id="g_lama" autocomplete="current-password" required>', 'wide') + G.fld('Password baru', '<input class="input" type="password" id="g_baru" autocomplete="new-password" required>') + G.fld('Ulangi password baru', '<input class="input" type="password" id="g_baru2" autocomplete="new-password" required>') + '<div class="fleet-actions"><button class="btn primary" type="submit"' + (G.canEdit() ? '' : ' disabled') + '>Ganti password</button>' + (G.canEdit() ? '' : '<span class="small muted">Akun Viewer: minta Owner membuatkan password baru.</span>') + '</div></div></form>') +
      (mg ? sec('user', 'Pengguna (' + us.length + ')', G.table(['Nama', 'Username', 'Peran', ''], us.map(function (u) { return { c: ['<b>' + esc(u.n) + '</b>', esc(u.u), G.badge(Vault.ROLES[u.role].nama, u.role === 'viewer' ? '' : 'ro'), u.id === S.user.id || u.role === 'owner' ? '' : '<div class="fleet-acts">' + G.btn('Password baru', 'app.uReset', { cls: 'sm', id: u.id, v: u.u + '|' + u.n + '|' + u.role }) + G.btn('Cabut akses', 'app.uCabut', { cls: 'sm danger', id: u.id, v: u.n }) + '</div>'] }; })) +
        '<form data-sub="app.uTambah" style="margin-top:16px"><h4 class="section-title">Tambah pengguna</h4><div class="fleet-form">' + G.fld('Nama', G.inp('n_nama', '', { attr: 'required' })) + G.fld('Username', G.inp('n_user', '', { attr: 'required autocapitalize="off"' })) + G.fld('Password awal', '<input class="input" type="password" id="n_pw" autocomplete="new-password" required>', '', 'Minimal ' + Vault.PW_MIN + ' karakter') + G.fld('Peran', G.sel('n_role', (ow ? ['coowner'] : []).concat(['admin', 'viewer']).map(function (r) { return [r, Vault.ROLES[r].nama + (r === 'viewer' ? ' (hanya lihat)' : r === 'admin' ? ' (input data)' : ' (input data dan pengguna)')]; }), 'admin')) + '<div class="fleet-actions"><button class="btn primary" type="submit">Tambah pengguna</button></div></div></form>') : '') +
      (G.canEdit() ? sec('konversi', 'Menu dan konversi Blanko', '<form data-sub="app.pagu"><h4 class="section-title">Harga maksimal per paket</h4><p class="muted small" style="margin-top:0">Mengikuti harga satuan kontrak. Pesanan yang lebih mahal otomatis dipecah menjadi beberapa paket.</p><div class="fleet-form">' + G.mod.rapat.KAT.map(function (k, i) { var h = (s.pagu || {})[k[0]]; return G.fld(k[0] + ' (Rp per ' + k[1] + ')', G.inp('p_' + i, h ? G.nf(h) : '', { attr: 'inputmode="numeric"' })); }).join('') + '<div class="fleet-actions"><button class="btn primary" type="submit">Simpan harga maksimal</button></div></div></form>' +
        '<form data-sub="app.menu" style="margin-top:18px"><h4 class="section-title">Menu dan paketnya</h4><p class="muted small" style="margin-top:0">Paket yang otomatis terpilih saat menu dipesan. Harga satuan diisi di form reservasi.</p><div class="menu-list">' + m.menu.filter(function (x) { return x.aktif !== false; }).map(menuRow).join('') + '</div><div class="toolbar formfoot"><button class="btn primary" type="submit">Simpan menu</button>' + G.btn('Tambah menu', 'app.menuTambah') + '</div></form>') +
        sec('rapat', 'Isian tetap form reservasi', '<form data-sub="app.setRapat"><div class="fleet-form">' + G.fld('Kepada', G.inp('s_kepada', s.kepada), 'wide') + G.fld('Perihal', G.inp('s_perihal', s.perihal), 'wide') + G.fld('Ruang rapat', G.inp('s_ruang', s.ruang)) + G.fld('Kode nomor form konsumsi', G.inp('s_kode', s.kode)) + G.fld('Cost Center', G.inp('s_cc', s.cc)) + G.fld('G/L Account', G.inp('s_gl', s.gl)) + G.fld('Diproses oleh', G.inp('s_p1', (s.proses || {}).nama)) + G.fld('Jabatan', G.inp('s_j1', (s.proses || {}).jab)) + G.fld('Pemroses pengganti', G.inp('s_p2', (s.proses2 || {}).nama), '', 'Dipakai bila pemroses utama adalah pemohon') + G.fld('Jabatan pengganti', G.inp('s_j2', (s.proses2 || {}).jab)) + '<div class="fleet-actions"><button class="btn primary" type="submit">Simpan</button></div></div></form>') : '') +
      (ow ? sec('gh', 'Koneksi GitHub', '<p style="margin-top:0">' + (md === 'github' ? G.badge('Tersambung', 'ok') + ' Setiap simpan langsung masuk ke repo <b>' + DB.REPO + '</b>.' : G.badge('Belum tersambung', 'warn') + ' Data masih tersimpan di browser ini saja. Pasang token agar pengguna lain melihat data yang sama.') + '</p><ol class="small steps"><li>Buka <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">pembuatan token GitHub</a>.</li><li>Repository access: <b>Only select repositories</b>, pilih <b>General-Service</b> saja.</li><li>Permissions: <b>Contents</b> = <b>Read and write</b>. Yang lain biarkan.</li><li>Tempel tokennya di bawah. Token disimpan terenkripsi dan hanya terbuka untuk akun yang boleh menyimpan data.</li></ol><form data-sub="app.token"><div class="combo"><input class="input masked" type="text" id="gh_tok" autocomplete="off" spellcheck="false" placeholder="github_pat_…" required><button class="btn primary" type="submit">' + (md === 'github' ? 'Ganti token' : 'Hubungkan') + '</button></div></form>') : '') +
      (mg ? sec('cadangan', 'Cadangan data', '<p class="muted small" style="margin-top:0">File cadangan berisi semua data tanpa enkripsi, termasuk nama dan nomor HP. Simpan di tempat yang aman.</p><div class="toolbar">' + G.btn('Unduh cadangan', 'app.cadangan', { cls: 'primary' }) + (ow ? '<label class="btn">Pulihkan dari file<input type="file" id="f_pulih" data-chg="app.pulih" accept=".json,application/json" hidden></label>' : '') + '</div>') : '');
    G.$$('details[data-sec]', v).forEach(function (d) { d.addEventListener('toggle', function () { var o = Store.load('setOpen', {}) || {}; o[d.getAttribute('data-sec')] = d.open; Store.save('setOpen', o); }); });
  }
  function menuRow(x) {
    return '<div class="item-row mn" data-mid="' + esc(x.id) + '"><input class="input sm" data-k="n" value="' + esc(x.n) + '" placeholder="Nama menu" aria-label="Nama menu"><select class="select sm" data-k="g" aria-label="Jenis">' + G.opts(['Makan', 'Minum', 'Perlengkapan'], x.g) + '</select><input class="input sm sat" data-k="s" value="' + esc(x.s) + '" placeholder="Satuan" aria-label="Satuan"><select class="select sm" data-k="ke" aria-label="Paket Blanko">' + G.opts([['', 'Tidak dikonversi']].concat(G.mod.rapat.KAT.map(function (k) { return k[0]; })), x.ke) + '</select></div>';
  }
  async function kerja(teks, fn, ok) { G.loading(teks); try { await fn(); if (ok) G.toast(ok); await G.render(); return true; } catch (e) { G.toast(e.message, true); return false; } finally { G.loading(false); } }

  G.routes.pengaturan = { t: 'Pengaturan', s: 'Akun, pengguna, dan isian tetap', need: ['master'], view: vSet };
  G.tema = function (t) { var d = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches); document.documentElement.setAttribute('data-theme', d ? 'dark' : 'light'); };
  G.mod.app = {
    closeDrawer: G.closeDrawer, ulang: function () { DB.reset(); return G.render(); },
    lihat: function (el) { var i = el.parentNode.querySelector('input'), on = i.type === 'password'; i.type = on ? 'text' : 'password'; el.classList.toggle('on', on); },
    keluar: function () { try { sessionStorage.removeItem('gs:sesi'); localStorage.removeItem('gs:sesi'); } catch (e) { /* abaikan */ } location.reload(); },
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
      return kerja('Mengganti password…', async function () { try { await Vault.login(S.users, S.user.username, a); } catch (e) { throw new Error('Password sekarang salah'); } var ent = await Vault.makeUser(S.user.username, b, S.user.role, S.user.name, S.key, S.saveKey); await DB.saveUsers(function (l) { return l.map(function (u) { return u.id === ent.id ? ent : u; }); }); sesi(!!localStorage.getItem('gs:sesi')); }, 'Password diganti');
    },
    uTambah: async function () {
      var n = G.val('n_nama'), u = G.val('n_user'), pw = $('#n_pw').value, r = G.val('n_role'), er = cekPw(pw, pw); if (er) return G.toast(er, true); if (/\s/.test(u)) return G.toast('Username tidak boleh memakai spasi', true);
      return kerja('Menambah pengguna…', async function () { var ent = await Vault.makeUser(u, pw, r, n, S.key, S.saveKey); await DB.saveUsers(function (l) { if (l.some(function (x) { return x.id === ent.id; })) throw new Error('Username ' + u + ' sudah dipakai'); return l.concat([ent]); }); }, n + ' ditambahkan');
    },
    uReset: function (el) { var p = el.getAttribute('data-v').split('|'); G.drawer('Password baru', esc(p[1]), '<form data-sub="app.uResetSimpan" data-v="' + esc(el.getAttribute('data-v')) + '"><div class="fleet-form">' + G.fld('Password baru', '<input class="input" type="password" id="x_pw" autocomplete="new-password" required>', 'wide', 'Minimal ' + Vault.PW_MIN + ' karakter') + '<div class="fleet-actions"><button class="btn primary" type="submit">Simpan</button></div></div></form>'); },
    uResetSimpan: async function (el) { var p = el.getAttribute('data-v').split('|'), pw = $('#x_pw').value, er = cekPw(pw, pw); if (er) return G.toast(er, true); if (await kerja('Menyimpan…', async function () { var ent = await Vault.makeUser(p[0], pw, p[2], p[1], S.key, S.saveKey); await DB.saveUsers(function (l) { return l.map(function (u) { return u.id === ent.id ? ent : u; }); }); }, 'Password ' + p[1] + ' diganti')) G.closeDrawer(); },
    uCabut: async function (el) { var id = el.getAttribute('data-id'), n = el.getAttribute('data-v'); if (await G.ask('Cabut akses ' + n + '?', 'Akun ini tidak bisa masuk lagi. Data yang pernah diinput tetap ada. Bila orangnya sudah pindah, ganti juga token di Koneksi GitHub.', 'Cabut akses', true)) return kerja('Menyimpan…', function () { return DB.saveUsers(function (l) { return l.filter(function (u) { return u.id !== id; }); }); }, 'Akses ' + n + ' dicabut'); },
    menuTambah: function () { $('.menu-list').insertAdjacentHTML('beforeend', menuRow({ id: G.uid('M'), n: '', g: 'Makan', s: '', ke: 'Snack Box' })); G.$$('.menu-list [data-k="n"]').pop().focus(); },
    menu: function () {
      var rows = G.$$('[data-mid]').map(function (d) { var o = { id: d.getAttribute('data-mid') }; G.$$('[data-k]', d).forEach(function (e) { o[e.getAttribute('data-k')] = e.value.trim(); }); return o; });
      // Menu yang namanya dikosongkan dinonaktifkan, tidak dihapus
      return kerja('Menyimpan…', function () { return DB.save({ master: function (m) { var by = {}; m.menu.forEach(function (x) { by[x.id] = x; }); rows.forEach(function (r) { if (r.n) { if (by[r.id]) Object.assign(by[r.id], r); else m.menu.push(r); } else if (by[r.id]) by[r.id].aktif = false; }); return m; } }, 'pengaturan'); }, 'Menu tersimpan');
    },
    pagu: function () {
      var o = {}, salah = ''; G.mod.rapat.KAT.forEach(function (k, i) { var v = G.val('p_' + i), h = G.mod.rapat.uang(v); if (v && !h) salah = k[0]; if (h) o[k[0]] = h; });
      if (salah) return G.toast('Harga ' + salah + ' tidak terbaca. Contoh: 20.000', true);
      return kerja('Menyimpan…', function () { return DB.save({ master: function (m) { m.rapat = Object.assign({}, m.rapat, { pagu: o }); return m; } }, 'pengaturan'); }, 'Harga maksimal tersimpan');
    },
    setRapat: function () { var o = { kepada: G.val('s_kepada'), perihal: G.val('s_perihal'), ruang: G.val('s_ruang'), kode: G.val('s_kode'), cc: G.val('s_cc'), gl: G.val('s_gl'), proses: { nama: G.val('s_p1'), jab: G.val('s_j1') }, proses2: { nama: G.val('s_p2'), jab: G.val('s_j2') } }; return kerja('Menyimpan…', function () { return DB.save({ master: function (m) { m.rapat = Object.assign({}, m.rapat, o); return m; } }, 'pengaturan'); }, 'Isian tetap tersimpan'); },
    token: async function () { var t = $('#gh_tok').value.trim(), baru; $('#gh_tok').value = ''; await kerja('Menghubungkan ke GitHub…', async function () { baru = await DB.setToken(t); }, 'Tersambung ke GitHub'); if (baru) G.toast('Semua data sudah terkirim ke GitHub'); },
    cadangan: async function () { if (!(await G.ask('Unduh cadangan?', 'File berisi semua data tanpa enkripsi. Simpan di tempat yang aman.', 'Unduh'))) return; return kerja('Menyiapkan cadangan…', async function () { G.download(new Blob([JSON.stringify(await DB.backup())], { type: 'application/json' }), 'Cadangan General Service ' + G.today() + '.json'); }, 'Cadangan diunduh'); },
    pulih: async function (el) {
      var f = el.files[0]; el.value = ''; if (!f) return; var o; try { o = await bacaJson(f); } catch (e) { return G.toast(e.message, true); }
      if (!(await G.ask('Ganti data dengan isi file ini?', '<p>Data yang ada sekarang akan diganti isi <b>' + esc(f.name) + '</b>: ' + esc(Object.keys(o.files).join(', ')) + '.</p><p class="muted small">Unduh cadangan dulu bila ragu.</p>', 'Ganti data', true))) return;
      return kerja('Memulihkan data…', function () { return DB.restore(o, 'pemulihan cadangan'); }, 'Data dipulihkan');
    }
  };

  // ---------- Kejadian: data-act (klik), data-chg (ubah), data-inp (ketik), data-sub (kirim form) ----------
  function kirim(name, el, ev) {
    var p = name.split('.'), f = G.mod[p[0]] && G.mod[p[0]][p[1]]; if (!f) return console.error('Aksi tidak dikenal: ' + name);
    try { var r = f(el, ev); if (r && r.catch) r.catch(function (e) { console.error(e); G.loading(false); G.toast(e.message, true); }); return r; } catch (e) { console.error(e); G.toast(e.message, true); }
  }
  document.addEventListener('click', function (e) { var a = e.target.closest('[data-act]'); if (a && a.getAttribute('data-act') && !a.disabled) kirim(a.getAttribute('data-act'), a, e); else if (e.target.id === 'scrim') G.closeDrawer(); });
  document.addEventListener('change', function (e) { var c = e.target.getAttribute && e.target.getAttribute('data-chg'); if (c) kirim(c, e.target, e); });
  document.addEventListener('input', function (e) { var c = e.target.getAttribute && e.target.getAttribute('data-inp'); if (c) kirim(c, e.target, e); });
  document.addEventListener('submit', function (e) {
    var s = e.target.getAttribute('data-sub'); if (!s) return; e.preventDefault();
    if (e.target._jalan) return; e.target._jalan = true; // cegah kirim ganda
    Promise.resolve(kirim(s, e.target, e)).finally(function () { e.target._jalan = false; });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { if (!$('#viewer').classList.contains('hidden')) G.mod.tko.tutup(); else G.closeDrawer(); }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.kpi-click')) { e.preventDefault(); e.target.click(); }
  });
  root.addEventListener('hashchange', function () { G.closeDrawer(); root.scrollTo(0, 0); G.render(); });
  root.addEventListener('beforeunload', function (e) { if (G.adaDraf()) e.preventDefault(); });
  // Data terbaru saat kembali ke tab ini. Form yang sedang diisi tidak ikut digambar ulang.
  var lastSync = Date.now();
  document.addEventListener('visibilitychange', function () {
    if (document.hidden || !S.user || DB.mode() !== 'github' || Date.now() - lastSync < 60000) return;
    lastSync = Date.now(); DB.sync().then(function () { if (!/^(krp|rapat|babat|cs|layanan|pengaturan)$/.test(G.route()) && !G.adaDraf() && !$('#drawer').classList.contains('open')) G.render(); }).catch(function (e) { console.warn(e); });
  });

  G.start = async function () {
    G.tema(Store.load('theme', 'light'));
    try {
      if (!(root.crypto && crypto.subtle) || !root.CompressionStream) throw new Error('Browser ini terlalu lama. Pakai Chrome, Edge, atau Safari versi terbaru.');
      await DB.boot(); var s = bacaSesi(); if (s) await masukkan(s); else showLogin();
    } catch (e) { console.error(e); showLogin(e.message); }
  };
})(typeof self !== 'undefined' ? self : this);
