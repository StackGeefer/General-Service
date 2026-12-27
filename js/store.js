/*
 * Penyimpanan di browser: file data terenkripsi -> IndexedDB, pengaturan kecil -> localStorage.
 * Awalan "gs" dipakai agar tidak bercampur dengan website Warehouse & Monitoring Kontrak di alamat yang sama.
 */
(function (root) {
  'use strict';
  var DB = 'general-service-rantau', ST = 'files', mem = {};
  function tx(mode, fn) {
    return new Promise(function (resolve, reject) {
      if (!root.indexedDB) return reject(new Error('IndexedDB tidak tersedia'));
      var rq = indexedDB.open(DB, 1);
      rq.onupgradeneeded = function () { rq.result.createObjectStore(ST); };
      rq.onerror = function () { reject(rq.error); };
      rq.onsuccess = function () {
        var t = rq.result.transaction(ST, mode), r = fn(t.objectStore(ST));
        t.oncomplete = function () { rq.result.close(); resolve(r && r.result); };
        t.onerror = t.onabort = function () { rq.result.close(); reject(t.error); };
      };
    });
  }
  root.Store = {
    get: function (k) { return tx('readonly', function (s) { return s.get(k); }).catch(function () { return mem[k]; }); },
    keys: function () { return tx('readonly', function (s) { return s.getAllKeys(); }).catch(function () { return Object.keys(mem); }); },
    // Beberapa file sekaligus dalam satu transaksi: semua tersimpan atau tidak sama sekali
    setAll: function (o) {
      Object.keys(o).forEach(function (k) { mem[k] = o[k]; });
      return tx('readwrite', function (s) { Object.keys(o).forEach(function (k) { s.put(o[k], k); }); });
    },
    buang: function (ks) { ks.forEach(function (k) { delete mem[k]; }); return tx('readwrite', function (s) { ks.forEach(function (k) { s.delete(k); }); }).catch(function () {}); },
    load: function (k, def) { try { var v = localStorage.getItem('gs:' + k); return v ? JSON.parse(v) : def; } catch (e) { return def; } },
    save: function (k, v) { try { if (v == null) localStorage.removeItem('gs:' + k); else localStorage.setItem('gs:' + k, JSON.stringify(v)); } catch (e) { /* penyimpanan browser penuh / diblokir */ } }
  };
})(typeof self !== 'undefined' ? self : this);
