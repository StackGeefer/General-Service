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

  // ---------- Elemen form ----------
  G.fld = function (label, html, cls, hint) { return '<label class="fleet-fld ' + (cls || '') + '"><span>' + label + '</span>' + html + (hint ? '<small class="muted">' + hint + '</small>' : '') + '</label>'; };
  G.inp = function (id, val, o) {
    o = o || {};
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
  G.sel = function (id, opts, cur, chg, cls) { return '<select class="select ' + (cls || '') + '" id="' + id + '"' + (chg ? ' data-chg="' + chg + '"' : '') + '>' + G.opts(opts, cur) + '</select>'; };
  G.filt = function (id, all, opts, cur, chg) { return G.sel(id, [['', all]].concat(opts), cur, chg, cur ? 'on' : ''); };
  G.val = function (id) { var e = document.getElementById(id); return e ? (e.type === 'checkbox' ? e.checked : e.value.trim()) : ''; };
  G.btn = function (label, act, o) { o = o || {}; return '<button type="button" class="btn ' + (o.cls || '') + '" data-act="' + act + '"' + (o.id ? ' data-id="' + esc(o.id) + '"' : '') + (o.v != null ? ' data-v="' + esc(o.v) + '"' : '') + (o.title ? ' title="' + esc(o.title) + '"' : '') + (o.dis ? ' disabled' : '') + '>' + (o.ico || '') + label + '</button>'; };
  G.kpi = function (k, v, s, act, val, on) {
    return '<div class="kpi' + (act ? ' kpi-click' + (on ? ' on' : '') : '') + '"' + (act ? ' role="button" tabindex="0" data-act="' + act + '" data-v="' + esc(val) + '"' : '') + '><div class="k">' + esc(k) + '</div><div class="v">' + esc(v) + '</div><div class="s">' + esc(s || '') + '</div></div>';
  };
  G.chips = function (list, cur, act) {
    return '<div class="chips">' + list.map(function (t) { return '<button type="button" class="chip-toggle' + (t[0] === cur ? ' on' : '') + '" data-act="' + act + '" data-v="' + esc(t[0]) + '" aria-pressed="' + (t[0] === cur) + '">' + esc(t[1]) + (t[2] != null ? ' <span class="chip-n">' + t[2] + '</span>' : '') + '</button>'; }).join('') + '</div>';
  };
  G.badge = function (t, c) { return '<span class="badge ' + (c || '') + '">' + esc(t) + '</span>'; };
  G.empty = function (t, s) { return '<div class="empty"><h3>' + esc(t) + '</h3><p>' + esc(s || '') + '</p></div>'; };
  G.table = function (heads, rows, kosong) {
    return '<div class="table-wrap"><table class="grid fleet-table stack"><thead><tr>' + heads.map(function (h) { return '<th' + (/^#/.test(h) ? ' class="num"' : '') + '>' + esc(h.replace(/^#/, '')) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      (rows.length ? rows.map(function (r) {
        return '<tr' + (r.cls ? ' class="' + r.cls + '"' : '') + (r.act ? ' data-act="' + r.act + '" data-id="' + esc(r.id) + '"' : '') + '>' + r.c.map(function (c, i) { return '<td' + (/^#/.test(heads[i]) ? ' class="num"' : '') + ' data-l="' + esc(heads[i].replace(/^#/, '')) + '">' + c + '</td>'; }).join('') + '</tr>';
      }).join('') : '<tr><td colspan="' + heads.length + '" class="muted kosong">' + esc(kosong || 'Tidak ada data') + '</td></tr>') + '</tbody></table></div>';
  };

  // ---------- Toast, loading, konfirmasi, drawer ----------
  G.toast = function (msg, bad) {
    var box = G.$('#toasts'), t = document.createElement('div');
    t.className = 'toast' + (bad ? ' bad' : ''); t.textContent = msg; t.setAttribute('role', bad ? 'alert' : 'status');
    while (box.children.length >= 2) box.firstChild.remove();
    box.appendChild(t);
    setTimeout(function () { t.remove(); }, bad ? 7000 : 3000);
  };
  G.loading = function (msg) {
    var el = G.$('#loading');
    if (msg === false) { el.classList.add('hidden'); return; }
    G.$('#loadingText').textContent = msg; el.classList.remove('hidden');
  };
  // Konfirmasi di dalam halaman. isi = HTML yang sudah di-escape
  G.ask = function (judul, isi, ya, bahaya) {
    return new Promise(function (resolve) {
      var m = G.$('#modal'), before = document.activeElement;
      m.innerHTML = '<div class="ask card" role="dialog" aria-modal="true" aria-label="' + esc(judul) + '"><h3>' + esc(judul) + '</h3><div class="ask-b">' + isi + '</div><div class="toolbar ask-f"><button type="button" class="btn" data-r="0">Batal</button><button type="button" class="btn ' + (bahaya ? 'danger' : 'primary') + '" data-r="1">' + esc(ya || 'Ya') + '</button></div></div>';
      m.classList.remove('hidden');
      G.$('[data-r="1"]', m).focus();
      function done(v) { m.classList.add('hidden'); m.innerHTML = ''; m.onclick = null; document.removeEventListener('keydown', key, true); if (before && before.focus) before.focus(); resolve(v); }
      function key(e) { if (e.key === 'Escape') { e.stopPropagation(); done(false); } }
      m.onclick = function (e) { var b = e.target.closest('[data-r]'); if (b) done(b.getAttribute('data-r') === '1'); else if (e.target === m) done(false); };
      document.addEventListener('keydown', key, true);
    });
  };
  G.drawer = function (judul, sub, body, wide) {
    var d = G.$('#drawer');
    d.innerHTML = '<div class="drawer-head"><div style="flex:1;min-width:0"><div class="small muted">' + (sub || '') + '</div><h2>' + esc(judul) + '</h2></div><button type="button" class="icon-btn" data-act="app.closeDrawer" aria-label="Tutup"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div><div class="drawer-body">' + body + '</div>';
    d.classList.toggle('wide', !!wide); d.classList.add('open'); d.setAttribute('aria-hidden', 'false'); G.$('#scrim').classList.add('open');
  };
  G.closeDrawer = function () { G.$('#drawer').classList.remove('open'); G.$('#drawer').setAttribute('aria-hidden', 'true'); G.$('#scrim').classList.remove('open'); };

  G.copy = async function (text, msg) {
    var ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {
      var ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select();
      try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
      ta.remove();
    }
    G.toast(ok ? (msg || 'Tersalin') : 'Browser menolak menyalin. Blok teksnya lalu salin manual.', !ok);
    return ok;
  };
  G.download = function (blob, name) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 30000);
  };
  G.script = function (src) {
    return new Promise(function (resolve, reject) {
      if (G.$('script[data-src="' + src + '"]')) return resolve();
      var s = document.createElement('script'), isi = root.GS_BUNDLE && root.GS_BUNDLE[src]; s.setAttribute('data-src', src);
      if (isi) { s.textContent = isi(); document.head.appendChild(s); return resolve(); } // versi satu file
      s.src = src;
      s.onload = resolve; s.onerror = function () { s.remove(); reject(new Error('Gagal memuat ' + src + '. Cek koneksi internet.')); };
      document.head.appendChild(s);
    });
  };

  // ---------- Hak akses ----------
  G.canEdit = function () { return !!G.S.user && Vault.canSave(G.S.user.role); };
  G.canManage = function () { return !!G.S.user && Vault.canManage(G.S.user.role); };
  G.me = function () { return G.S.user ? G.S.user.name : ''; };
  G.cap = function (r) { return Object.assign(r, { at: new Date().toISOString(), by: G.me() }); };

  // ---------- Pekerja per fungsi (dropdown bertingkat) ----------
  G.fungsiList = function (extra) {
    var m = DB.peek('master') || {}, urut = ['FM', 'HSSE', 'SCM', 'PE', 'PO', 'RAM', 'WOWS', 'Plan Eval', 'L&R', 'Finance', 'ICT', 'Bapor'];
    var a = G.uniq((m.pekerja || []).map(function (p) { return p.fungsi; }).concat(extra || [], m.fungsi || []));
    return a.sort(function (x, y) { var i = urut.indexOf(x), j = urut.indexOf(y); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j) || x.localeCompare(y); });
  };
  G.pekerja = function (fungsi) { return ((DB.peek('master') || {}).pekerja || []).filter(function (p) { return p.aktif !== false && (!fungsi || p.fungsi === fungsi); }); };
  G.orang = function (nama) { return ((DB.peek('master') || {}).pekerja || []).filter(function (p) { return p.nama === nama; })[0]; };
  // Pilihan nama: atasan dulu, lalu urut abjad. Selalu ada opsi ketik manual.
  G.userOpts = function (fungsi) {
    var a = G.pekerja(fungsi).slice().sort(function (x, y) { return (x.posisi ? 0 : 1) - (y.posisi ? 0 : 1) || x.nama.localeCompare(y.nama); });
    return [['', fungsi ? 'Pilih nama…' : 'Pilih fungsi dulu…']].concat(a.map(function (p) { return [p.nama, p.nama + ' · ' + p.jabatan]; }), [['*', 'Nama lain (ketik)…']]);
  };
})(typeof self !== 'undefined' ? self : this);
