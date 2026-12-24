# General Service Rantau Field

Website General Service (GS): request kendaraan KRP, reservasi tatap muka, rumah dinas, tagihan pelayanan bulanan, serta monitoring kontrak dan realisasi RK. Tampilan dan cara kerjanya mengikuti website Material Warehouse & Heavy Transport.

## Menu

| Menu | Isi |
| --- | --- |
| Kendaraan KRP | Request per tanggal, tombol **Copy Hari Ini**, peringatan unit rusak, bentrok, dan SIM habis |
| Riwayat KRP, Data Kendaraan | Rekap bulanan ke Excel, kondisi unit, mobil pengganti, driver |
| Reservasi Tatap Muka | Pesanan riil dengan harga satuan, konversi otomatis ke paket Blanko sesuai harga maksimal kontrak, dua PDF, pengingat ketentuan SE |
| Daftar RDP | Data rumah, unit AC per rumah atau kantor, request perbaikan AC dan listrik |
| Layanan Service | Tagihan bulanan konsumsi, pantry, event, LPG, dan lainnya. Konsumsi diambil dari Reservasi Tatap Muka lalu dicocokkan dengan Blanko |
| Cleaning Service | Nilai kebersihan tiap area per minggu, tagihan bulanan, peralatan dan bahan |
| Babat | Volume pembabatan dan sampah tiap lokasi per minggu, penebangan pohon, tagihan bulanan |
| Monitoring Kontrak | Nilai, masa, realisasi per bulan, status PR, RO, SA, dan perkiraan kapan nilai kontrak habis |
| Realisasi RK | RKAP dan realisasi per program tiap tahun, proyeksi setahun, dan rencana tahun depan |
| Data Pekerja | Sumber pilihan Fungsi dan Nama di semua form |
| TKO & Referensi | Dokumen PDF |

## Tagihan bulanan

- Realisasi cukup dicatat sekali di Monitoring Kontrak. Kumulatif, sisa, serapan, dan Realisasi RK dihitung dari catatan itu.
- Babat dan Cleaning Service bisa diisi dengan **Upload Excel bulanan** dari vendor. File dibaca di browser dan tidak ikut disimpan. Untuk Babat dibaca sheet REALISASI, AREA, penebangan, dan REALISASI GABUNGAN. Untuk Cleaning Service dibaca sheet lap bulanan, peralatan, consumable, dan rekapitulasi.
- Upload ulang bulan yang sama menggantikan isian bulan itu, setelah ada konfirmasi.
- Total Layanan Service, Cleaning Service, dan Babat dicocokkan dengan Monitoring Kontrak di halaman rekapnya.

## Data dan keamanan

- Semua isi `data/` terenkripsi (AES-256-GCM). Kuncinya dibungkus dengan password tiap pengguna.
- Token GitHub hanya terbuka untuk peran Owner Utama, Co-Owner, dan Admin GS. Viewer tidak memegangnya.
- Pesan commit dari website hanya berisi nama modul, tanpa nama orang.
- Jangan pernah commit Excel, file cadangan, atau hasil `tools/satu-file.js` yang memuat data. Isinya tidak terenkripsi.
- Data tidak dihapus dari tampilan: request dan catatan dibatalkan (bisa dipulihkan), unit, pekerja, area, dan lokasi dinonaktifkan, dokumen diarsipkan.
- Harga satuan, nilai kontrak, nomor kontrak, dan nama vendor hanya ada di `data/`. Jangan menulisnya di kode, contoh isian, pesan commit, atau PR.

## Pertama kali dipakai

1. Buka website, buat akun Owner Utama, lalu pilih file data awal atau cadangan.
2. Pengaturan > Koneksi GitHub: tempel token yang hanya punya akses **Contents: Read and write** ke repo ini. Data dikirim ke repo dalam satu commit.
3. Pengaturan > Pengguna: tambah akun lain.

Sebelum token dipasang, data hanya tersimpan di browser yang dipakai.

## Kode

HTML, CSS, dan JavaScript biasa tanpa proses build. `js/db.js` mengatur baca dan simpan, `js/vault.js` enkripsi dan akun, `js/krp.js`, `js/rapat.js`, `js/rdp.js`, `js/layanan.js`, `js/cs.js`, `js/babat.js`, `js/kontrak.js`, `js/data.js` tiap menu, `js/xlsx.js` pembaca Excel, `js/cetak.js` PDF dan Excel. Setelah mengubah CSS atau JS, naikkan angka `?v=` di `index.html`.
