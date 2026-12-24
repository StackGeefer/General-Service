# General Service Rantau Field

Website General Service (GS): request kendaraan KRP, reservasi tatap muka, serta RDP, AC, dan listrik. Tampilan dan cara kerjanya mengikuti website Material Warehouse & Heavy Transport.

## Menu

| Menu | Isi |
| --- | --- |
| Kendaraan KRP | Request per tanggal, tombol **Copy Hari Ini**, peringatan unit rusak, bentrok, dan SIM habis |
| Riwayat KRP, Data Kendaraan | Rekap bulanan ke Excel, kondisi unit, mobil pengganti, driver |
| Reservasi Tatap Muka | Pesanan riil dengan harga satuan, konversi otomatis ke paket Blanko sesuai harga maksimal kontrak, dua PDF, pengingat ketentuan SE |
| RDP, AC & Listrik | Data rumah, unit AC per rumah atau kantor, request perbaikan |
| Data Pekerja | Sumber pilihan Fungsi dan Nama di semua form |
| TKO & Referensi | Dokumen PDF |

## Data dan keamanan

- Semua isi `data/` terenkripsi (AES-256-GCM). Kuncinya dibungkus dengan password tiap pengguna.
- Token GitHub hanya terbuka untuk peran Owner Utama, Co-Owner, dan Admin GS. Viewer tidak memegangnya.
- Pesan commit dari website hanya berisi nama modul, tanpa nama orang.
- Jangan pernah commit Excel, file cadangan, atau hasil `tools/satu-file.js` yang memuat data. Isinya tidak terenkripsi.
- Data tidak dihapus dari tampilan: request dibatalkan, unit dan pekerja dinonaktifkan, dokumen diarsipkan.

## Pertama kali dipakai

1. Buka website, buat akun Owner Utama, lalu pilih file data awal atau cadangan.
2. Pengaturan > Koneksi GitHub: tempel token yang hanya punya akses **Contents: Read and write** ke repo ini. Data dikirim ke repo dalam satu commit.
3. Pengaturan > Pengguna: tambah akun lain.

Sebelum token dipasang, data hanya tersimpan di browser yang dipakai.

## Kode

HTML, CSS, dan JavaScript biasa tanpa proses build. `js/db.js` mengatur baca dan simpan, `js/vault.js` enkripsi dan akun, `js/krp.js`, `js/rapat.js`, `js/rdp.js`, `js/data.js` tiap menu, `js/cetak.js` PDF dan Excel. Setelah mengubah CSS atau JS, naikkan angka `?v=` di `index.html`.
