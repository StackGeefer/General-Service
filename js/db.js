/*
 * Lapisan data. Tiap kumpulan data = satu file terenkripsi "data/<nama>.txt".
 *
 *  - Mode "github"  : akun memegang token. Baca & simpan langsung ke repo (branch main).
 *  - Mode "situs"   : akun tanpa token (Viewer). Baca file yang ikut tayang di website.
 *  - Mode "browser" : website belum terhubung ke GitHub. Data tersimpan di browser ini saja.
 *
 * Simpan selalu lewat DB.save({ nama: function (isiTerbaru) { return isiBaru; } }), supaya perubahan
 * orang lain yang masuk lebih dulu tidak tertimpa: fungsi dijalankan ulang di atas data terbaru.
 */
(function (root) {
  'use strict';
  var G = root.GS, S = G.S, BRANCH = 'main', REPO = 'StackGeefer/General-Service';
  var val = {}, ver = {}, tree = null, head = '', index = {}, busy = Promise.resolve();
  var EMPTY = { master: { pekerja: [], driver: [], menu: [], fungsi: [], rapat: {} } };

  function path(n) { return 'data/' + n + '.txt'; }
  function kosong(n) { return JSON.parse(JSON.stringify(EMPTY[n] || [])); }
  function mode() { return S.token && S.published !== false ? 'github' : S.fromSite ? 'situs' : 'browser'; }

  async function api(method, p, body, raw) {
    var r;
    try {
      r = await fetch('https://api.github.com/repos/' + REPO + p, { method: method, cache: 'no-store', headers: { Authorization: 'Bearer ' + S.token, Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, body: body ? JSON.stringify(body) : undefined });
    } catch (e) { var off = new Error('Tidak bisa menghubungi GitHub. Cek koneksi internet.'); off.code = 0; throw off; }
    if (r.ok) return raw ? r.text() : r.json();
    var d = await r.json().catch(function () { return {}; });
    var err = new Error(r.status === 401 ? 'Token GitHub sudah tidak berlaku. Owner perlu memasang token baru di Pengaturan.' : r.status === 403 || r.status === 404 ? 'Token GitHub tidak punya akses ke repo ' + REPO + ' (' + r.status + ').' : (d.message || 'HTTP ' + r.status));
    err.code = r.status; throw err;
  }
  // Isi repo terbaru: path -> sha. Hanya file yang sha-nya berubah yang diunduh ulang.
  async function sync() {
    if (mode() !== 'github') return;
    head = (await api('GET', '/git/ref/heads/' + BRANCH)).object.sha;
    var c = await api('GET', '/git/commits/' + head), t = await api('GET', '/git/trees/' + c.tree.sha + '?recursive=1');
    tree = { sha: c.tree.sha, p: {} };
    t.tree.forEach(function (e) { if (e.type === 'blob') tree.p[e.path] = e.sha; });
  }
  async function siteText(p) {
    var r = await fetch(p + '?v=' + Date.now(), { cache: 'no-store' });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error('Gagal memuat data (HTTP ' + r.status + ')');
    return r.text();
  }
  async function text(p) {
    if (mode() === 'github') {
      if (!tree) await sync();
      var sha = tree.p[p]; if (!sha) return null;
      var c = await Store.get('b:' + p);
      if (c && c.sha === sha) return c.t;
      var t = await api('GET', '/git/blobs/' + sha, null, true), o = {}; o['b:' + p] = { sha: sha, t: t };
      await Store.setAll(o).catch(function () {});
      return t;
    }
    if (mode() === 'situs') return siteText(p);
    return (await Store.get('f:' + p)) || null;
  }
  async function get(n, segar) {
    var v = mode() === 'github' && tree ? tree.p[path(n)] || '-' : null;
    if (val[n] !== undefined && !segar && (v === null || v === ver[n])) return val[n];
    var t = await text(path(n));
    ver[n] = mode() === 'github' ? tree.p[path(n)] || '-' : 1;
    return (val[n] = t ? await Vault.decrypt(S.key, t) : kosong(n));
  }
  // Daftar file yang ada, mis. krp-2026-12
  async function names(prefix) {
    var a;
    if (mode() === 'github') { if (!tree) await sync(); a = Object.keys(tree.p).filter(function (p) { return /^data\/[^/]+\.txt$/.test(p); }).map(function (p) { return p.slice(5, -4); }); }
    else if (mode() === 'situs') a = JSON.parse(await siteText('data/index.json') || '[]');
    else a = (await Store.keys()).filter(function (k) { return /^f:data\/[^/]+\.txt$/.test(k); }).map(function (k) { return k.slice(7, -4); });
    return a.filter(function (n) { return n.indexOf(prefix || '') === 0; }).sort();
  }

  // Satu commit atomik. files: path -> teks. Pesan commit hanya nama modul, tanpa nama orang.
  async function commit(files, label) {
    var ent = [];
    for (var p in files) ent.push({ path: p, mode: '100644', type: 'blob', sha: (await api('POST', '/git/blobs', { content: files[p], encoding: 'utf-8' })).sha });
    var all = {}; Object.keys(tree.p).concat(Object.keys(files)).forEach(function (p) { if (/^data\/[^/]+\.txt$/.test(p)) all[p.slice(5, -4)] = 1; });
    ent.push({ path: 'data/index.json', mode: '100644', type: 'blob', content: JSON.stringify(Object.keys(all).sort()) });
    var t = await api('POST', '/git/trees', { base_tree: tree.sha, tree: ent });
    var c = await api('POST', '/git/commits', { message: 'Update data: ' + label, tree: t.sha, parents: [head] });
    await api('PATCH', '/git/refs/heads/' + BRANCH, { sha: c.sha, force: false });
    var o = {};
    ent.forEach(function (e) { if (e.sha) { tree.p[e.path] = e.sha; o['b:' + e.path] = { sha: e.sha, t: files[e.path] }; } });
    head = c.sha; tree.sha = t.sha;
    await Store.setAll(o).catch(function () {});
  }
  async function saveNow(changes, label, extra) {
    if (!G.canEdit()) throw new Error('Akun ini hanya bisa melihat data.');
    if (mode() === 'situs') throw new Error('Belum bisa menyimpan: token GitHub belum dipasang Owner di Pengaturan.');
    for (var n = 0; ; n++) {
      if (mode() === 'github') await sync();
      var files = Object.assign({}, extra || {}), next = {};
      for (var k in changes) { next[k] = changes[k](JSON.parse(JSON.stringify(await get(k)))); files[path(k)] = await Vault.encrypt(S.key, next[k]); }
      try {
        if (mode() === 'github') await commit(files, label);
        else { var o = {}; for (var p in files) o['f:' + p] = files[p]; await Store.setAll(o); }
      } catch (e) {
        // orang lain menyimpan lebih dulu -> ulangi di atas data terbaru
        if ((e.code === 409 || e.code === 422) && n < 5) { await new Promise(function (r) { setTimeout(r, 250 + Math.random() * 900 * (n + 1)); }); continue; }
        throw e;
      }
      for (k in next) { val[k] = next[k]; ver[k] = mode() === 'github' ? tree.p[path(k)] : 1; }
      return next;
    }
  }
  function save(changes, label, extra) { var r = busy.then(function () { return saveNow(changes, label, extra); }); busy = r.catch(function () {}); return r; }

  // ---------- Dokumen (PDF) ----------
  function docPath(id) { return 'data/docs/' + id + '.txt'; }
  async function doc(id) { var t = await text(docPath(id)); if (!t) throw new Error('File dokumen tidak ditemukan'); return Vault.decryptBytes(S.key, t); }
  async function docFile(id, u8) { var o = {}; o[docPath(id)] = await Vault.encryptBytes(S.key, u8); return o; }

  // ---------- Pengguna & akses ----------
  // Website yang sudah tayang selalu diutamakan; kalau belum ada, pakai akun di browser ini.
  async function boot() {
    var users = null, ak = null;
    if (/^https?:$/.test(location.protocol)) {
      try { var t = await siteText('data/users.json'); if (t) { users = JSON.parse(t); ak = JSON.parse(await siteText('data/akses.json') || 'null'); } }
      catch (e) { if (e instanceof SyntaxError) users = null; else if (!(await Store.get('f:data/users.json'))) console.warn('Data pengguna di website tidak terbaca', e); }
    }
    S.fromSite = !!users;
    if (!users) { var l = await Store.get('f:data/users.json'); users = l ? JSON.parse(l) : []; ak = JSON.parse((await Store.get('f:data/akses.json')) || 'null'); }
    S.users = users; S.akses = ak; S.published = S.fromSite || !!(ak && ak.pub);
  }
  async function unlockToken() {
    S.token = '';
    if (S.saveKey && S.akses && S.akses.tok) { try { S.token = (await Vault.decrypt(S.saveKey, S.akses.tok)).t || ''; } catch (e) { console.warn('Token tidak bisa dibuka', e); } }
    reset();
  }
  function reset() { val = {}; ver = {}; tree = null; }
  // fn menerima daftar pengguna terbaru, supaya perubahan Owner/Co-Owner lain tidak tertimpa
  async function saveUsers(fn) {
    if (mode() === 'github') { await sync(); S.users = JSON.parse(await text('data/users.json') || '[]'); }
    var users = fn(S.users);
    await save({}, 'pengguna', { 'data/users.json': JSON.stringify(users, null, 1) }); S.users = users;
  }

  // Pasang token: cek akses, lalu simpan terenkripsi. Pertama kali = kirim semua data browser ini ke repo.
  async function setToken(tok) {
    var old = S.token, was = S.published, u = S.users;
    S.token = tok; S.published = true;
    try {
      var r = await api('GET', '');
      if (!r.permissions || !r.permissions.push) throw new Error('Token ini belum punya izin tulis (Contents: Read and write) ke ' + REPO + '.');
      await sync();
      var remote = !!tree.p['data/users.json'];
      if (remote && !was) throw new Error('Repo sudah berisi data website. Buka alamat website lalu masuk dengan akun yang ada, agar data itu tidak tertimpa.');
      var akses = { tok: await Vault.encrypt(S.saveKey, { t: tok }), pub: true, at: new Date().toISOString() }, files = { 'data/akses.json': JSON.stringify(akses) };
      if (!remote) {
        files['data/users.json'] = JSON.stringify(u, null, 1);
        var keys = (await Store.keys()).filter(function (k) { return /^f:data\/.+\.txt$/.test(k); });
        for (var i = 0; i < keys.length; i++) files[keys[i].slice(2)] = await Store.get(keys[i]);
      }
      for (var n = 0; ; n++) {
        try { await commit(files, remote ? 'akses' : 'data awal'); break; }
        catch (e) { if ((e.code === 409 || e.code === 422) && n < 4) { await sync(); continue; } throw e; }
      }
      S.akses = akses; reset();
      await Store.setAll({ 'f:data/akses.json': JSON.stringify(akses) }).catch(function () {});
      return !remote;
    } catch (e) { S.token = old; S.published = was; throw e; }
  }

  // ---------- Cadangan ----------
  async function backup() {
    var out = { app: 'general-service', v: 1, at: new Date().toISOString(), files: {}, docs: {} }, a = await names();
    for (var i = 0; i < a.length; i++) out.files[a[i]] = await get(a[i]);
    var d = out.files.tko || [];
    for (i = 0; i < d.length; i++) out.docs[d[i].id] = Vault.toB64(await doc(d[i].id));
    return out;
  }
  function cekCadangan(o) { if (!o || o.app !== 'general-service' || !o.files || !o.files.master) throw new Error('File ini bukan data General Service.'); return o; }
  async function restore(o, label) {
    cekCadangan(o);
    var ch = {}, ex = {};
    Object.keys(o.files).forEach(function (k) { if (!/^[a-z0-9-]+$/.test(k)) throw new Error('Nama data tidak dikenal: ' + k); ch[k] = function () { return o.files[k]; }; });
    for (var id in o.docs || {}) { if (!/^[a-z0-9-]+$/.test(id)) throw new Error('Nama dokumen tidak dikenal: ' + id); Object.assign(ex, await docFile(id, Vault.fromB64(o.docs[id]))); }
    await save(ch, label || 'data awal', ex);
  }

  root.DB = {
    REPO: REPO, mode: mode, boot: boot, sync: sync, get: get, peek: function (n) { return val[n]; }, names: names, save: save, doc: doc, docFile: docFile,
    unlockToken: unlockToken, reset: reset, saveUsers: saveUsers, setToken: setToken, backup: backup, restore: restore, cekCadangan: cekCadangan
  };
})(typeof self !== 'undefined' ? self : this);
