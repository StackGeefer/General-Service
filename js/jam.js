/*
 * Kotak pilihan jam 24 (00 sampai 23) untuk semua isian [data-jam] dari G.inp({ type: 'time' }).
 * Klik isiannya, klik jam, lalu klik menit. Mengetik lewat keyboard komputer tetap bisa (G.jam24 yang merapikan).
 * Isian memberi tahu perubahannya (change) sekali: saat menit dipilih, atau saat kotaknya ditutup.
 */
(function (root) {
  'use strict';
  var G = root.GS, kotak = null, isian = null, awal = '';

  function dua(n) { return ('0' + n).slice(-2); }
  function bagian() { return (G.jam24(isian.value) || ':').split(':'); }
  function gambar() {
    var v = bagian(), jam = [], mnt = [], i;
    for (i = 0; i < 24; i++) jam.push(dua(i));
    for (i = 0; i < 60; i += 5) mnt.push(dua(i));
    if (v[1] && mnt.indexOf(v[1]) < 0) mnt = mnt.concat(v[1]).sort();
    function petak(l, k, on) { return '<div class="jam-p">' + l.map(function (x) { return '<button type="button" tabindex="-1" data-jam-' + k + '="' + x + '"' + (x === on ? ' class="on" aria-pressed="true"' : '') + '>' + x + '</button>'; }).join('') + '</div>'; }
    kotak.innerHTML = '<div class="jam-j">Jam</div>' + petak(jam, 'j', v[0]) + '<div class="jam-j">Menit</div>' + petak(mnt, 'm', v[1]) +
      '<div class="jam-k">' + (isian.required ? '<span></span>' : '<button type="button" tabindex="-1" data-jam-x="kosong">Kosongkan</button>') + '<button type="button" tabindex="-1" data-jam-x="ok" class="ok">Selesai</button></div>';
  }
  // Di bawah isiannya, atau di atasnya kalau layar bawah tidak cukup
  function letak() {
    if (!kotak) return; if (!isian.isConnected) return tutup(true);
    var r = isian.getBoundingClientRect(), w = kotak.offsetWidth, h = kotak.offsetHeight, y = r.bottom + 6;
    if (y + h > root.innerHeight - 8) y = r.top - h - 6 >= 8 ? r.top - h - 6 : Math.max(8, root.innerHeight - h - 8);
    kotak.style.left = Math.max(8, Math.min(r.left, root.innerWidth - w - 8)) + 'px'; kotak.style.top = y + 'px';
  }
  function kabari() { if (isian.isConnected && isian.value !== awal) { awal = isian.value; isian.dispatchEvent(new Event('change', { bubbles: true })); } }
  function tutup(diam) { if (!kotak) return; var k = kotak; kotak = null; k.parentNode.removeChild(k); if (!diam) kabari(); }
  function buka(el) {
    if (el.disabled || el.readOnly || (kotak && isian === el)) return; tutup();
    isian = el; awal = el.value; kotak = document.createElement('div'); kotak.className = 'jam-kotak'; kotak.setAttribute('role', 'dialog'); kotak.setAttribute('aria-label', 'Pilih jam');
    // Fokus tetap di isiannya, jadi formulir tidak menganggap isian ini sudah ditinggalkan
    kotak.addEventListener('mousedown', function (e) { e.preventDefault(); });
    kotak.addEventListener('click', pilih); document.body.appendChild(kotak); gambar(); letak();
  }
  function pilih(e) {
    var b = e.target.closest('button'), v = bagian(), x; e.stopPropagation(); if (!b) return;
    if ((x = b.getAttribute('data-jam-j'))) { isian.value = x + ':' + (v[1] || '00'); gambar(); letak(); return; }
    if ((x = b.getAttribute('data-jam-m'))) isian.value = (v[0] || '00') + ':' + x;
    else if (b.getAttribute('data-jam-x') === 'kosong') isian.value = '';
    tutup();
  }
  function jamnya(e) { return e.target.matches && e.target.matches('[data-jam]') ? e.target : null; }

  document.addEventListener('click', function (e) { var t = jamnya(e); if (t) buka(t); else if (kotak && !kotak.contains(e.target)) tutup(); });
  document.addEventListener('focusout', function (e) { if (kotak && e.target === isian) tutup(); });
  document.addEventListener('input', function (e) { if (kotak && e.target === isian) gambar(); });
  // Ketikan dari keyboard sudah diberitahukan browser sendiri
  document.addEventListener('change', function (e) { if (e.target === isian) awal = isian.value; });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowDown' && jamnya(e) && !kotak) { e.preventDefault(); buka(e.target); }
    else if (kotak && (e.key === 'Escape' || e.key === 'Enter')) { e.stopPropagation(); e.preventDefault(); tutup(); }
  }, true);
  root.addEventListener('scroll', function () { if (kotak) letak(); }, true);
  root.addEventListener('resize', function () { if (kotak) letak(); });
})(window);
