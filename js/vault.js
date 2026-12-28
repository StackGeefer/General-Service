/*
 * Vault: login & enkripsi data.
 *
 * - Semua data (kendaraan, reservasi, RDP, pekerja) dienkripsi AES-256-GCM dengan satu "kunci data" acak.
 * - Kunci data dibungkus untuk tiap pengguna memakai password-nya (PBKDF2-SHA256).
 *   Tanpa login yang benar, isi file di repo tidak bisa dibaca.
 * - File akun bisa diunduh siapa saja, jadi password bisa dicoba tanpa batas di luar website. Karena itu
 *   hitungannya dibuat berat (u.it = jumlah putaran, akun lama tanpa u.it memakai LAMA) dan password lemah diberi catatan.
 * - Token GitHub dienkripsi dengan "kunci simpan" yang terpisah. Kunci ini hanya dibungkus untuk
 *   peran yang boleh menyimpan data. Viewer tidak memegangnya.
 */
(function (root) {
  'use strict';
  var ITER = 600000, LAMA = 250000, PW_MIN = 6;
  var UMUM = ['password', 'pertamina', 'generalservice', 'general', 'service', 'rantau', 'field', 'admin', 'owner', 'rahasia', 'sandi', 'bismillah', 'indonesia', 'medan', 'qwerty', 'abcd', '1234567890', '123456', '12345', '1234', '123'];
  var C = root.crypto || globalThis.crypto;
  var ROLES = {
    owner: { nama: 'Owner Utama', simpan: true, atur: true },
    coowner: { nama: 'Co-Owner', simpan: true, atur: true },
    admin: { nama: 'Admin GS', simpan: true, atur: false },
    viewer: { nama: 'Viewer', simpan: false, atur: false }
  };

  function toB64(u8) {
    var s = '', CH = 0x8000;
    for (var i = 0; i < u8.length; i += CH) s += String.fromCharCode.apply(null, u8.subarray(i, i + CH));
    return btoa(s);
  }
  function fromB64(b64) {
    var s = atob(b64), u8 = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
    return u8;
  }
  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  function rnd(n) { return C.getRandomValues(new Uint8Array(n)); }
  async function stream(u8, st) { return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(st)).arrayBuffer()); }

  function canSave(role) { return !!(ROLES[role] && ROLES[role].simpan); }
  function canManage(role) { return !!(ROLES[role] && ROLES[role].atur); }
  async function hashUser(u) { return hex(await C.subtle.digest('SHA-256', new TextEncoder().encode('gs:' + String(u || '').trim().toLowerCase()))); }
  async function kek(password, salt, iter) {
    var base = await C.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
    return C.subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  function aes(raw) { return C.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']); }
  async function seal(key, u8) {
    var iv = rnd(12), ct = new Uint8Array(await C.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, u8)), out = new Uint8Array(12 + ct.length);
    out.set(iv, 0); out.set(ct, 12);
    return toB64(out);
  }
  async function open(key, b64) {
    var u8 = fromB64(b64);
    return new Uint8Array(await C.subtle.decrypt({ name: 'AES-GCM', iv: u8.subarray(0, 12) }, key, u8.subarray(12)));
  }

  // ---------- Data ----------
  async function encrypt(raw, obj) { return 'GSK1.' + await seal(await aes(raw), await stream(new TextEncoder().encode(JSON.stringify(obj)), new CompressionStream('gzip'))); }
  async function decrypt(raw, str) {
    if (String(str).slice(0, 5) !== 'GSK1.') throw new Error('Format data tidak dikenal');
    return JSON.parse(new TextDecoder().decode(await stream(await open(await aes(raw), str.trim().slice(5)), new DecompressionStream('gzip'))));
  }
  async function encryptBytes(raw, u8) { return 'GSB1.' + await seal(await aes(raw), u8); }
  async function decryptBytes(raw, str) {
    if (String(str).slice(0, 5) !== 'GSB1.') throw new Error('Format file tidak dikenal');
    return open(await aes(raw), str.trim().slice(5));
  }

  // ---------- Pengguna ----------
  // Nama tampilan ikut dienkripsi, jadi file pengguna tidak memuat nama siapa pun.
  async function makeUser(username, password, role, name, dataKey, saveKey) {
    var salt = rnd(16), k = await kek(password, salt, ITER);
    var u = { id: await hashUser(username), role: role, salt: toB64(salt), it: ITER, dk: await seal(k, dataKey), nm: await encrypt(dataKey, { n: name || username, u: String(username).trim().toLowerCase() }) };
    if (canSave(role) && saveKey) u.sk = await seal(k, saveKey);
    return u;
  }
  async function login(users, username, password) {
    var h = await hashUser(username), u = (users || []).filter(function (x) { return x.id === h; })[0], bad = new Error('Username atau password salah');
    if (!u) { await kek(password, rnd(16), ITER); throw bad; }
    try {
      var k = await kek(password, fromB64(u.salt), u.it || LAMA), dk = await open(k, u.dk), sk = u.sk ? await open(k, u.sk) : null, nm = await decrypt(dk, u.nm);
      return { user: { id: u.id, name: nm.n, username: nm.u, role: u.role }, key: dk, saveKey: sk };
    } catch (e) { throw bad; }
  }

  // Kata umum, nama orangnya, dan tahun dibuang dulu. Yang tersisa harus tetap cukup panjang
  function lemah(pw, kata) {
    var s = String(pw).toLowerCase();
    UMUM.concat((kata || []).join(' ').toLowerCase().split(/[^a-z0-9]+/).filter(function (w) { return w.length > 2; })).sort(function (a, b) { return b.length - a.length; }).forEach(function (w) { s = s.split(w).join(''); });
    s = s.replace(/(19|20)\d\d/g, '').replace(/(.)\1+/g, '$1'); return s.length < 4;
  }
  // 12 huruf dan angka acak tanpa yang mirip (l, 1, o, 0), mis. k7mp-x3qd-9wtr
  function acakPw() { var h = 'abcdefghijkmnpqrstuvwxyz23456789'; return Array.prototype.map.call(rnd(12), function (b, i) { return (i && i % 4 === 0 ? '-' : '') + h[b % 32]; }).join(''); }

  root.Vault = {
    lemah: lemah, acakPw: acakPw,
    PW_MIN: PW_MIN, ROLES: ROLES, canSave: canSave, canManage: canManage, newKey: function () { return rnd(32); },
    hashUser: hashUser, makeUser: makeUser, login: login, encrypt: encrypt, decrypt: decrypt, encryptBytes: encryptBytes, decryptBytes: decryptBytes, toB64: toB64, fromB64: fromB64
  };
})(typeof self !== 'undefined' ? self : globalThis);
