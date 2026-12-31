/*
 * Lapisan data. Tiap kumpulan data = satu file terenkripsi "data/<nama>.txt".
 *
 *  - Mode "github"  : akun memegang token. Baca & simpan langsung ke repo (branch main).
 *  - Mode "situs"   : akun tanpa token (Viewer). Baca file yang ikut tayang di website.
 *  - Mode "browser" : website belum terhubung ke GitHub. Data tersimpan di browser ini saja.
 *
 * Simpan selalu lewat DB.save({ nama: function (isiTerbaru) { return isiBaru; } }), supaya perubahan
 * orang lain yang masuk lebih dulu tidak tertimpa: fungsi dijalankan ulang di atas data terbaru.
 *
 * Daftar file dan isinya yang pernah dibuka disimpan di browser (tetap terenkripsi). Halaman tampil dari situ dulu,
 * lalu DB.cek() memeriksa apakah ada simpanan baru.
 */
(function (root) {
  'use strict';
  var G = root.GS, S = G.S, BRANCH = 'main', REPO = 'StackGeefer/General-Service';
  // tree = { head: commit terbaru, sha: tree-nya, p: { path: sha } }. Satu objek per pembacaan dan tidak pernah diubah isinya
  var val = {}, ver = {}, tree = null, daftar = null, busy = Promise.resolve(), giliran = 0, dipakai = 0, tunggu = null, minta = {};
  var EMPTY = { master: { pekerja: [], driver: [], menu: [], fungsi: [], rapat: {} } };

  function path(n) { return 'data/' + n + '.txt'; }
  function kosong(n) { return JSON.parse(JSON.stringify(EMPTY[n] || [])); }
  // S.mati: token ditolak GitHub, mis. masa berlakunya habis. Data tetap bisa dilihat dari salinan yang tayang
  function mode() { return S.token && !S.mati && S.published !== false ? 'github' : S.fromSite ? 'situs' : 'browser'; }

  async function api(method, p, body, raw) {
    var r;
    try {
      r = await fetch('https://api.github.com/repos/' + REPO + p, { method: method, cache: 'no-store', headers: { Authorization: 'Bearer ' + S.token, Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, body: body ? JSON.stringify(body) : undefined });
    } catch (e) { var off = new Error('Tidak bisa menghubungi GitHub. Cek koneksi internet.'); off.code = 0; throw off; }
    if (r.ok) return raw ? r.text() : r.json();
    var d = await r.json().catch(function () { return {}; }), penuh = r.status === 429 || r.headers.get('x-ratelimit-remaining') === '0' || /rate limit/i.test(d.message || ''), tolak = r.status === 403 || r.status === 404;
    var err = new Error(penuh ? 'GitHub sedang membatasi permintaan. Coba lagi beberapa menit lagi.' : r.status === 401 ? 'Token GitHub sudah tidak berlaku. Owner perlu memasang token baru di Pengaturan.' : tolak ? 'Token GitHub tidak punya akses ke repo ' + REPO + ' (' + r.status + ').' : (d.message || 'HTTP ' + r.status));
    err.code = r.status; if (S.fromSite && !penuh && (r.status === 401 || (tolak && method === 'GET' && p.indexOf('/git/blobs/') < 0))) { err.mati = S.mati = true; reset(); }
    throw err;
  }
  // Pembacaan yang gagal karena token ditolak diulang dari salinan yang tayang
  function ulang(fn) { return async function (a) { try { return await fn(a); } catch (e) { if (!e.mati) throw e; return fn(a); } }; }
  // Isi repo terbaru. Dua panggilan berjalan bersamaan; bila ada yang menyimpan tepat di antaranya, daftar filenya diambil ulang.
  async function sync() {
    if (mode() !== 'github') { if (mode() === 'situs') reset(); return null; }
    var n = ++giliran, r = await Promise.all([api('GET', '/branches/' + BRANCH), api('GET', '/git/trees/' + BRANCH + '?recursive=1')]), c = r[0].commit, t = r[1], T = { head: c.sha, sha: c.commit.tree.sha, p: {} };
    if (t.sha !== T.head && t.sha !== T.sha) t = await api('GET', '/git/trees/' + T.sha + '?recursive=1');
    t.tree.forEach(function (e) { if (e.type === 'blob') T.p[e.path] = e.sha; });
    // Jawaban yang datang terlambat tidak menggantikan yang lebih baru
    if (n > dipakai) { dipakai = n; pasang(T); }
    return T;
  }
  function pasang(T) { tree = T; S.segar = Date.now(); Store.setAll({ 't:daftar': T }).catch(function () {}); }
  function siap() { return tree ? Promise.resolve() : tunggu || (tunggu = sync().finally(function () { tunggu = null; })); }
  function dataSaja(T) { return JSON.stringify(Object.keys(T.p).filter(function (p) { return /^data\/[^/]+\.txt$/.test(p); }).sort().map(function (p) { return p + T.p[p]; })); }
  // Mulai dari daftar file terakhir yang tersimpan di browser ini
  async function mulai() { if (mode() !== 'github' || tree) return; var c = await Store.get('t:daftar'); if (c && c.p && c.p['data/master.txt'] && !tree) tree = c; }
  // Benar bila ada simpanan baru. Biasanya cukup satu panggilan kecil
  async function cek() {
    if (mode() !== 'github') { await sync(); return mode() === 'situs'; }
    var lama = tree; if (lama && (await api('GET', '/git/ref/heads/' + BRANCH)).object.sha === lama.head) { S.segar = Date.now(); return false; }
    await sync(); return !lama || dataSaja(lama) !== dataSaja(tree);
  }

  async function siteText(p) {
    var r;
    try { r = await fetch(p + '?v=' + Date.now(), { cache: 'no-store' }); } catch (e) { throw new Error('Tidak bisa memuat data. Cek koneksi internet.'); }
    if (r.status === 404) return null;
    if (!r.ok) throw new Error('Gagal memuat data (HTTP ' + r.status + ')');
    return r.text();
  }
  // Isi file menurut sha-nya. Yang pernah dibuka diambil dari browser ini
  async function blob(p, sha) {
    var c = await Store.get('b:' + p); if (c && c.sha === sha) return c.t;
    var t = await api('GET', '/git/blobs/' + sha, null, true), o = {}; o['b:' + p] = { sha: sha, t: t };
    await Store.setAll(o).catch(function () {});
    return t;
  }
  async function text(p, T) {
    if (mode() === 'github') { if (!T) { await siap(); T = tree; } return T.p[p] ? blob(p, T.p[p]) : null; }
    if (mode() === 'situs') return /^data\/[^/]+\.txt$/.test(p) && (await namaSitus()).indexOf(p.slice(5, -4)) < 0 ? null : siteText(p);
    return (await Store.get('f:' + p)) || null;
  }
  function namaSitus() { return daftar || (daftar = siteText('data/index.json').then(function (t) { return JSON.parse(t || '[]'); }).catch(function (e) { daftar = null; throw e; })); }
  // Isi satu kumpulan data pada satu keadaan repo. Permintaan yang sama tidak diunduh dua kali
  function buka(n, T) {
    var v = T ? T.p[path(n)] || '-' : '1', k = n + '@' + v; if (T && val[n] !== undefined && ver[n] === v) return Promise.resolve(val[n]);
    return minta[k] || (minta[k] = text(path(n), T).then(function (t) { return t ? Vault.decrypt(S.key, t) : kosong(n); }).then(function (x) {
      if (T === tree || !T || (tree && (tree.p[path(n)] || '-') === v)) { val[n] = x; ver[n] = v; } return x;
    }).finally(function () { delete minta[k]; }));
  }
  var get = ulang(async function (n) { if (mode() === 'github') { await siap(); return buka(n, tree); } return val[n] !== undefined ? val[n] : buka(n, null); });
  // Daftar file yang ada, mis. krp-2026-12
  var names = ulang(async function (prefix) {
    var a;
    if (mode() === 'github') { await siap(); a = Object.keys(tree.p).filter(function (p) { return /^data\/[^/]+\.txt$/.test(p); }).map(function (p) { return p.slice(5, -4); }); }
    else if (mode() === 'situs') a = await namaSitus();
    else a = (await Store.keys()).filter(function (k) { return /^f:data\/[^/]+\.txt$/.test(k); }).map(function (k) { return k.slice(7, -4); });
    return a.filter(function (n) { return n.indexOf(prefix || '') === 0; }).sort();
  });
  // Semua file yang namanya berawalan sama dimuat bersamaan. ekor = jumlah file terbaru saja
  async function getSemua(prefix, ekor) { var a = await names(prefix); if (ekor) a = a.slice(-ekor); await Promise.all(a.map(function (n) { return get(n); })); return a; }

  // sha git dihitung di sini, jadi isi file cukup dikirim sekali bersama daftarnya
  async function shaGit(t) {
    var e = new TextEncoder(), b = e.encode(t), h = e.encode('blob ' + b.length + '\0'), u = new Uint8Array(h.length + b.length); u.set(h); u.set(b, h.length);
    return Array.prototype.map.call(new Uint8Array(await crypto.subtle.digest('SHA-1', u)), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
  }
  // Satu commit atomik di atas keadaan repo T. files: path -> teks. Pesan commit hanya nama modul, tanpa nama orang.
  async function commit(T, files, label) {
    var all = {}, o = {}, P = Object.assign({}, T.p), ent = await Promise.all(Object.keys(files).map(async function (p) {
      var e = { path: p, mode: '100644', type: 'blob' };
      if (files[p].length > 5e5) e.sha = (await api('POST', '/git/blobs', { content: files[p], encoding: 'utf-8' })).sha; else e.content = files[p]; // dokumen PDF dikirim sendiri
      P[p] = e.sha || await shaGit(files[p]); o['b:' + p] = { sha: P[p], t: files[p] }; return e;
    }));
    Object.keys(P).forEach(function (p) { if (/^data\/[^/]+\.txt$/.test(p)) all[p.slice(5, -4)] = 1; });
    ent.push({ path: 'data/index.json', mode: '100644', type: 'blob', content: JSON.stringify(Object.keys(all).sort()) });
    var t = await api('POST', '/git/trees', { base_tree: T.sha, tree: ent });
    var c = await api('POST', '/git/commits', { message: 'Update data: ' + label, tree: t.sha, parents: [T.head] });
    await api('PATCH', '/git/refs/heads/' + BRANCH, { sha: c.sha, force: false });
    dipakai = ++giliran; pasang({ head: c.sha, sha: t.sha, p: P });
    await Store.setAll(o).catch(function () {});
  }
  // extra: file lain yang ikut disimpan, atau fungsi yang menyusunnya dari keadaan repo terbaru
  async function saveNow(changes, label, extra) {
    if (!G.canEdit()) throw new Error('Akun ini hanya bisa melihat data.');
    if (mode() === 'situs') throw new Error('Belum bisa menyimpan: token GitHub ' + (S.mati ? 'tidak berlaku lagi. Owner perlu memasang token baru di Pengaturan.' : 'belum dipasang Owner di Pengaturan.'));
    for (var n = 0; ; n++) {
      var gh = mode() === 'github', T = gh ? await sync() : null, files = Object.assign({}, typeof extra === 'function' ? await extra(T) : extra), next = {}, ks = Object.keys(changes);
      var lama = await Promise.all(ks.map(function (k) { return gh ? buka(k, T) : get(k); }));
      for (var i = 0; i < ks.length; i++) next[ks[i]] = changes[ks[i]](JSON.parse(JSON.stringify(lama[i])));
      G.catat(ks, lama, ks.map(function (k) { return next[k]; }));
      for (i = 0; i < ks.length; i++) files[path(ks[i])] = await Vault.encrypt(S.key, next[ks[i]]);
      try {
        if (gh) await commit(T, files, label);
        else { var o = {}; for (var p in files) o['f:' + p] = files[p]; await Store.setAll(o); }
      } catch (e) {
        // orang lain menyimpan lebih dulu -> ulangi di atas data terbaru
        if ((e.code === 409 || e.code === 422) && n < 5) { await new Promise(function (r) { setTimeout(r, 250 + Math.random() * 900 * (n + 1)); }); continue; }
        throw e;
      }
      ks.forEach(function (k) { val[k] = next[k]; ver[k] = gh ? tree.p[path(k)] : '1'; });
      return next;
    }
  }
  function save(changes, label, extra) { var r = busy.then(function () { return saveNow(changes, label, extra); }); busy = r.catch(function () {}); return r; }

  // ---------- Dokumen (PDF) ----------
  function docPath(id) { return 'data/docs/' + id + '.txt'; }
  var doc = ulang(async function (id) { var t = await text(docPath(id)); if (!t) throw new Error('File dokumen tidak ditemukan'); return Vault.decryptBytes(S.key, t); });
  async function docFile(id, u8) { var o = {}; o[docPath(id)] = await Vault.encryptBytes(S.key, u8); return o; }

  // ---------- Pengguna & akses ----------
  // Website yang sudah tayang selalu diutamakan; kalau belum ada, pakai akun di browser ini.
  async function boot() {
    var users = null, ak = null, gagal = null;
    if (/^https?:$/.test(location.protocol)) {
      try {
        var t = await Promise.all([siteText('data/users.json'), siteText('data/akses.json')]);
        if (t[0] && t[0].trim() === '[]') return mulaiUlang((JSON.parse(t[1] || 'null') || {}).ulang || '1');
        if (t[0]) { users = JSON.parse(t[0]); ak = JSON.parse(t[1] || 'null'); Store.setAll({ 's:users': t[0], 's:akses': t[1] || 'null' }).catch(function () {}); }
      } catch (e) { gagal = e; }
      // Koneksi putus: pakai salinan terakhir. Jangan sampai dikira website ini belum punya akun
      if (!users) { var u = await Store.get('s:users'); if (u) { users = JSON.parse(u); ak = JSON.parse((await Store.get('s:akses')) || 'null'); } }
    }
    S.fromSite = !!users;
    if (!users) return bootLokal(gagal);
    S.users = users; S.akses = ak; S.published = true;
  }
  // Akun yang dibuat di browser ini dan belum dihubungkan ke GitHub, atau belum ada akun sama sekali
  async function bootLokal(gagal) {
    var l = await Store.get('f:data/users.json'), ak; if (!l && gagal) { gagal.muat = true; throw gagal; }
    ak = JSON.parse((await Store.get('f:data/akses.json')) || 'null');
    S.users = l ? JSON.parse(l) : []; S.akses = ak; S.published = !!(ak && ak.pub);
  }
  // users.json berisi [] berarti akun Owner dibuat ulang, mis. karena password-nya lupa. Salinan akun dan data lama di browser
  // ini terkunci dengan password lama, jadi dibersihkan satu kali. tanda = waktu pengulangannya, dari akses.json
  async function mulaiUlang(tanda) {
    S.fromSite = false;
    if ((await Store.get('s:ulang')) !== tanda) { await Store.buang((await Store.keys()).filter(function (k) { return /^(f|b|s|t):/.test(k); })); await Store.setAll({ 's:ulang': tanda }).catch(function () {}); }
    return bootLokal(null);
  }
  async function unlockToken() {
    S.token = ''; S.mati = false;
    if (S.saveKey && S.akses && S.akses.tok) { try { S.token = (await Vault.decrypt(S.saveKey, S.akses.tok)).t || ''; } catch (e) { console.warn('Token tidak bisa dibuka', e); } }
    reset();
  }
  function reset() { val = {}; ver = {}; tree = null; daftar = null; }
  // fn menerima daftar pengguna terbaru, supaya perubahan Owner/Co-Owner lain tidak tertimpa
  async function saveUsers(fn) {
    var users; await save({}, 'pengguna', async function (T) { users = fn(T ? JSON.parse(await text('data/users.json', T) || '[]') : S.users); return { 'data/users.json': JSON.stringify(users, null, 1) }; }); S.users = users;
  }

  // Pasang token: cek akses, lalu simpan terenkripsi. Pertama kali = kirim semua data browser ini ke repo.
  async function setToken(tok) {
    var old = S.token, was = S.published, mati = S.mati, u = S.users;
    S.token = tok; S.published = true; S.mati = false;
    try {
      var r = await api('GET', '');
      if (!r.permissions || !r.permissions.push) throw new Error('Token ini belum punya izin tulis (Contents: Read and write) ke ' + REPO + '.');
      var T = await sync(), remote = !!T.p['data/users.json'] && JSON.parse(await text('data/users.json', T)).length > 0;
      if (remote && !was) throw new Error('Repo sudah berisi data website. Buka alamat website lalu masuk dengan akun yang ada, agar data itu tidak tertimpa.');
      var akses = { tok: await Vault.encrypt(S.saveKey, { t: tok }), pub: true, at: new Date().toISOString() }, files = { 'data/akses.json': JSON.stringify(akses) };
      if (!remote) {
        files['data/users.json'] = JSON.stringify(u, null, 1);
        var keys = (await Store.keys()).filter(function (k) { return /^f:data\/.+\.txt$/.test(k); });
        for (var i = 0; i < keys.length; i++) files[keys[i].slice(2)] = await Store.get(keys[i]);
      }
      for (var n = 0; ; n++) {
        try { await commit(T, files, remote ? 'akses' : 'data awal'); break; }
        catch (e) { if ((e.code === 409 || e.code === 422) && n < 4) { T = await sync(); continue; } throw e; }
      }
      S.akses = akses; reset();
      await Store.setAll({ 'f:data/akses.json': JSON.stringify(akses) }).catch(function () {});
      return !remote;
    } catch (e) { S.token = old; S.published = was; S.mati = mati; throw e; }
  }

  // ---------- Cadangan ----------
  async function backup() {
    var out = { app: 'general-service', v: 1, at: new Date().toISOString(), files: {}, docs: {} }, a = await getSemua('');
    a.forEach(function (n) { out.files[n] = val[n]; });
    var d = out.files.tko || [];
    for (var i = 0; i < d.length; i++) out.docs[d[i].id] = Vault.toB64(await doc(d[i].id));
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
    REPO: REPO, mode: mode, boot: boot, mulai: mulai, cek: cek, get: get, getSemua: getSemua, peek: function (n) { return val[n]; }, names: names, baca: text, save: save, doc: doc, docFile: docFile,
    unlockToken: unlockToken, reset: reset, saveUsers: saveUsers, setToken: setToken, backup: backup, restore: restore, cekCadangan: cekCadangan
  };
})(typeof self !== 'undefined' ? self : this);
