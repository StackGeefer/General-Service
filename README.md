# General Service Rantau Field

Website General Service (GS): request kendaraan KRP, reservasi tatap muka, rumah dinas, serta reservasi Layanan Service, Listrik, dan AC. Tampilan dan cara kerjanya mengikuti website Material Warehouse & Heavy Transport.

## Menu

| Menu | Isi |
| --- | --- |
| Beranda | Jadwal hari ini dan besok, yang perlu ditindaklanjuti, 7 hari ke depan, ringkasan bulan ini dan bulan lalu, serta pengingat keamanan data untuk Owner |
| Kendaraan KRP | Request per tanggal atau lebih dari sehari, tombol **Copy Hari Ini** dan **Copy Besok** beserta daftarnya, **Print Hari Ini** dan **Print Tanggal** (tanggalnya dipilih, awalnya besok) untuk surat jalan yang baru atau berubah saja (langsung tercatat sudah diprint, **Batalkan Print** mengembalikannya), peringatan unit rusak, bentrok, dan SIM habis |
| Riwayat KRP | Daftar dan rekap per bulan atau setahun menurut fungsi, tujuan, kendaraan, dan driver, lengkap ke Excel. Tombol **Surat Jalan** menerbitkan Surat Perintah Perjalanan dengan nomor otomatis. Saat diprint, satu A4 berisi dua surat dari dua request berbeda |
| Data Kendaraan | Kondisi unit, mobil pengganti, dan driver. **Perbarui dari Excel** membaca file kondisi kendaraan dari vendor dan data driver My Trucking. Request mendatang yang kendaraan atau drivernya berubah ditandai di Beranda dan bisa disesuaikan |
| Layanan Service | Reservasi menurut Kebutuhan Operasional nomor 1-6 di kontrak: makanan dan minuman rapat (membuka Rapat Tatap Muka), pantry kantor dan mess, events, operasional RDP, mess Medan, dan reimbursable cost |
| Rapat Tatap Muka | Pesanan riil dengan harga satuan, konversi otomatis ke paket Blanko (nilai pesanan ditambah fee, dibagi harga tetap paket di bulan rapatnya), simulasi pembagian ke beberapa paket, snack atau makan siang dari jam rapat menurut matriks SE, dua PDF, pengingat ketentuan SE |
| Listrik dan AC | Permohonan perbaikan dan pemasangan per lokasi. Pekerjaannya dicentang dari daftar kedua kontrak (data `listrik-daftar`), satuan dan harganya terisi sendiri, atau ditulis sendiri. Unit AC dipilih dari data AC, PDF Form Permohonan seperti rapat, dan hasil pekerjaan. AC baru yang selesai dipasang otomatis masuk ke data AC. Ikut tampil di Daftar RDP |
| Perbaikan LTC | Permohonan perbaikan sipil atau material untuk satu rumah dinas. Pekerjaannya dicentang dari daftar kontrak (data `perbaikan-daftar`), satuan dan harganya terisi sendiri, atau ditulis sendiri. PDF Form Permohonan tanpa harga. Ikut tampil di Daftar RDP |
| ATK & Inventaris | Permohonan alat tulis kantor dan inventaris. Barangnya dicentang dari daftar (data `atk-daftar`), harga ikut di PDF Form Permohonan. Harga dan stok daftarnya diisi lewat tombol Harga dan stok. Reservasi langsung mengurangi stok, dan yang batal mengembalikannya. Inventaris yang selesai dikirim tercatat di rumah atau lokasinya |
| Riwayat | Riwayat dan rekap semua reservasi, satu bagian untuk tiap menu: Layanan Service (dengan rekap tagihan), Rapat Tatap Muka (per bulan atau setahun), Listrik dan AC, Perbaikan LTC, ATK & Inventaris |
| Daftar RDP | Data rumah, checklist fasilitas wajib menurut PRL penghuni (SK GM, hanya pekerja), barang di luar SK GM, inventaris di rumah dan kantor (tab Inventaris), unit AC per rumah atau kantor, dan semua perbaikan di tiap rumah |
| Cleaning Service dan Babat (disembunyikan) | Reservasi kebersihan, permintaan alat, babat rumput, angkut sampah, dan tebang pohon, beserta rekap bulanannya |
| Monitoring Kontrak (disembunyikan) | Nilai, masa, realisasi per bulan, status PR, RO, SA, dan perkiraan kapan nilai kontrak habis |
| Realisasi RK (disembunyikan) | RKAP dan realisasi per program tiap tahun, proyeksi setahun, dan rencana tahun depan |
| Data Pekerja | Sumber pilihan Fungsi dan Nama di semua form. **Perbarui dari Excel** menampilkan yang baru, berubah, dan tidak ada di file sebelum disimpan |
| TKO & Referensi | Dokumen PDF |

Monitoring Kontrak dan Realisasi RK disembunyikan sampai data SAP siap. Datanya tetap tersimpan dan tetap dipakai untuk vendor serta nomor kontrak di PDF. Owner atau Co-Owner bisa menampilkannya lagi di Pengaturan > Menu yang ditampilkan. Pilihannya ada di `master.fitur`, dan elemen menu yang ikut disembunyikan diberi `data-fitur` di `index.html`. Cleaning Service dan Babat disembunyikan dengan cara yang sama (`master.fitur.bersih`).

## Pembuat dan sejarah

- `DB.save` memanggil `G.catat` untuk semua berkas `krp-*`, `rapat-*`, dan `reservasi-*`, jadi menu baru tidak perlu mencatat sendiri. Isinya: `cby` dan `cat` (akun dan waktu pembuatan), `by` dan `at` (perubahan terakhir dari `G.cap`), serta `sej` (sejarah, paling banyak 40 terakhir).
- Print surat jalan masuk ke sejarah, tetapi tidak mengubah Last edit. Yang dicatat nama isian yang berubah, bukan nilai lamanya.
- **Pakai lagi** membuat data baru, jadi pembuat dan sejarahnya mulai dari awal. Data dari Excel atau cadangan lama yang pembuatnya tidak diketahui tidak diberi Created by.
- Isian baru perlu nama di `ISI` (`js/core.js`). Tanpa itu, sejarahnya tertulis "isian lain".

## Beranda

- `js/beranda.js` tidak menyimpan data sendiri. Tiap modul menyediakan isinya: `G.mod.krp`, `G.mod.rapat`, `G.mod.rdp`, dan `G.rsv.layanan()`.
- Request KRP dan rapat yang tanggalnya sudah lewat bisa ditandai selesai sekaligus. Reservasi pekerjaan ditandai satu per satu, karena volume nyatanya perlu diisi.
- Owner diingatkan bila baru ada satu akun yang bisa mengelola, cadangan sudah lebih dari 30 hari, atau token GitHub berakhir dalam 14 hari. Tanggal token diisi sendiri di Pengaturan > Koneksi GitHub, karena GitHub tidak memberitahukannya ke website.
- Beranda bisa dimatikan di Pengaturan > Menu yang ditampilkan. Halaman pertama lalu kembali ke Kendaraan KRP.

## Perbarui dari Excel

- Dipakai di Data Pekerja dan Data Kendaraan, isinya di `js/impor.js`. Perubahannya ditinjau dulu, dan hanya yang dicentang yang disimpan. Tidak ada yang dihapus: yang tidak ada di file bisa dinonaktifkan dengan mencentangnya.
- Kolom dikenali dari judulnya. Hasil Export Excel dari halaman yang sama bisa diubah lalu dipakai lagi.
- File kondisi kendaraan boleh berisi banyak sheet. Yang dibaca sheet dengan tanggal terbaru di namanya, mis. "24 Desember 2026".
- Nama driver yang disingkat atau beda ejaan dicocokkan dengan driver tetap unit itu dulu, lalu dengan semua driver. Kalau ada dua yang sama mirip, namanya ditulis apa adanya sebagai driver baru.
- Kolom yang kosong di file berarti tidak diketahui, jadi isian di web dipertahankan.

## Reservasi pekerjaan

- Layanan Service, Listrik dan AC, Perbaikan LTC, ATK & Inventaris, Cleaning Service, dan Babat memakai satu mesin, `js/reservasi.js`. Tiap menu hanya mendaftarkan jenis pekerjaan dan isiannya.
- Alurnya: isi form, **Copy** untuk dikirim ke pelaksana, cetak PDF, lalu tekan **Selesai** dan isi volume atau jumlah yang benar-benar dikerjakan. Yang belum dikerjakan bisa langsung disiapkan untuk tanggal baru.
- PDF yang tersedia: Form Permohonan untuk Listrik dan AC, Perbaikan LTC, serta ATK & Inventaris (dengan harga), Surat Perintah Pelaksanaan Pekerjaan, formulir permintaan alat, formulir permintaan konsumsi untuk pantry, SPK bulanan beserta rincian pekerjaannya, dan laporan bulanan.
- Reservasi yang selesai otomatis masuk rekap bulan itu, menurut tanggal selesainya.
- Di samping form ada daftar mendatang dengan tombol **Copy** di kiri tiap baris. Yang lewat jadwal dan belum selesai dipisah di bawahnya.
- **Pakai lagi** membuat reservasi baru dengan isi yang sama untuk tanggal lain. Hasil, catatan, dan nomor suratnya tidak ikut.
- Riwayat (`#/pelayanan-riwayat/<id>`) dipakai bersama. Isi tiap bagian datang dari `riwayat()` di menunya, dan bulan yang dipilih berlaku untuk semua bagian. Rapat mendaftar lewat `G.rsv.bagian()` karena tidak memakai mesin ini. Alamat lama seperti `#/rapat-riwayat` tetap berfungsi.

## Tagihan bulanan

- Harga satuan, volume kontrak, GL, WBS, management fee, kontrak, dan penanda tangan berlaku per bulan. Pengaturannya dibuka dari rekap bulan yang dipilih, dan isian baru berlaku mulai bulan itu. Rekap dan surat bulan sebelumnya tetap memakai isian lama. Di kode: `G.atur` dan `G.simpanAtur`, isinya di `master.<menu>.ver`.
- Harga di laporan vendor disimpan bersama laporan bulan itu dan tidak mengubah pengaturan.
- Realisasi cukup dicatat sekali di Monitoring Kontrak. Kumulatif, sisa, serapan, dan Realisasi RK dihitung dari catatan itu.
- Rekap Babat dan Cleaning Service bisa dicocokkan dengan **Upload Excel bulanan** dari vendor. Bulan yang diupload memakai angka laporan, dan reservasi menjadi pembanding. File dibaca di browser dan tidak ikut disimpan. Untuk Babat dibaca sheet REALISASI, AREA, penebangan, dan REALISASI GABUNGAN. Untuk Cleaning Service dibaca sheet lap bulanan, peralatan, consumable, dan rekapitulasi.
- Upload ulang bulan yang sama menggantikan isian bulan itu, setelah ada konfirmasi.
- Total Layanan Service, Cleaning Service, dan Babat dicocokkan dengan Monitoring Kontrak di halaman rekapnya.

## Data dan keamanan

- Semua isi `data/` terenkripsi (AES-256-GCM). Kuncinya dibungkus dengan password tiap pengguna.
- `data/users.json` bisa diunduh siapa saja, jadi kekuatan password menentukan keamanan data. Password yang mudah ditebak tetap diterima dan hanya diberi catatan kecil (`Vault.lemah`), sedangkan tombol **Buatkan** membuat password acak. Password baru dihitung dengan PBKDF2 600.000 putaran, sedangkan akun lama tetap 250.000 sampai password-nya diganti.
- Kalau password Owner lupa dan tidak ada Co-Owner, datanya tidak bisa dibuka. Pindahkan isi `data/` ke `arsip/`, lalu isi `data/users.json` dengan `[]`, `data/index.json` dengan `[]`, dan `data/akses.json` dengan `{"ulang":"<waktu>"}`. Website menampilkan lagi halaman Buat akun Owner, dan datanya dimuat dari file cadangan.
- Aturan CSP di `index.html` hanya mengizinkan kode dari website ini dan koneksi ke `api.github.com`. Jangan memakai skrip, font, atau `onclick` langsung di HTML. Library ada di `vendor/`, font di `assets/font/` (lisensi OFL).
- Token GitHub hanya terbuka untuk peran Owner Utama, Co-Owner, dan Admin GS. Viewer tidak memegangnya.
- Pesan commit dari website hanya berisi nama modul, tanpa nama orang.
- Jangan pernah commit Excel, file cadangan, atau hasil `tools/satu-file.js` yang memuat data. Isinya tidak terenkripsi.
- Pengaturan > Cadangan data mengunduh semua data dan memulihkannya. Sebelum dipulihkan, data yang sedang dipakai diunduh dulu sebagai pengaman.
- Data tidak dihapus dari tampilan: request dan catatan dibatalkan (bisa dipulihkan), unit, pekerja, area, dan lokasi dinonaktifkan, dokumen diarsipkan. Semuanya bisa ditampilkan lagi. Kecuali Rapat Tatap Muka, yang juga punya tombol **Hapus**, dan request KRP, yang hanya bisa dihapus dan tidak punya status batal. Nomor surat jalan request yang dihapus tidak dipakai lagi (`master.krpNo`).
- Harga satuan, nilai kontrak, nomor kontrak, dan nama vendor hanya ada di `data/`. Jangan menulisnya di kode, contoh isian, pesan commit, atau PR.

## Isian dan pembaruan otomatis

- Di tabel isian, seperti harga konsumsi dan nilai area, **Enter** turun ke baris berikutnya dan **Shift + Enter** naik.
- Tiap halaman yang punya form mendaftar lewat `G.formulir()` di `js/core.js`. Isian yang belum disimpan bertahan saat pindah menu dan saat halaman dimuat ulang, dan ditanyakan dulu sebelum diganti data lain.
- Halaman tampil dari simpanan terenkripsi di browser, lalu memeriksa simpanan terbaru di GitHub. Selama halaman terbuka, simpanan orang lain diambil tiap menit tanpa mengganggu form yang sedang diisi.
- Satu kali simpan = satu commit. Bila ada yang menyimpan lebih dulu, perubahan dijalankan ulang di atas data terbaru.
- Token yang ditolak GitHub tidak menutup website. Data tetap bisa dilihat dari salinan yang tayang, dan muncul pemberitahuan untuk memasang token baru.
- Versi baru website dimuat ulang sendiri: diperiksa saat website dibuka, saat tab dibuka kembali, dan tiap menit. Ditunda selama ada isian yang diketik, tabel yang belum disimpan, atau jendela yang terbuka.

## Tampilan HP

- Tabel tampil sebagai kartu (`.stack` di `css/gs.css`). Keterangan kecil menyambung di baris yang sama, dan sel tanpa isi memakai `G.nol` supaya barisnya disembunyikan.
- Tombol **Semua menu** membuka daftar menu lengkap beserta tautan ke website lain.
- Sesudah **Copy** dan sesudah PDF diunduh, pemberitahuannya punya tombol **Bagikan** untuk mengirimnya ke WhatsApp atau aplikasi lain. Isinya tidak pernah dimasukkan ke alamat web.
- Tombol atau geser **Kembali** menutup rincian atau dokumen yang sedang terbuka dulu (`G.lapis` di `js/core.js`, `tutupLapis` di `js/app.js`). Form di dalam rincian yang sudah diubah ditanyakan sebelum ditutup.
- Semua kolom isian minimal 16px. Di bawah itu, Safari iPhone memperbesar halaman tiap kali kolomnya disentuh.

## Pertama kali dipakai

1. Buka website, buat akun Owner Utama, lalu pilih file data awal atau cadangan.
2. Pengaturan > Koneksi GitHub: tempel token yang hanya punya akses **Contents: Read and write** ke repo ini. Data dikirim ke repo dalam satu commit.
3. Pengaturan > Pengguna: tambah akun lain.

Sebelum token dipasang, data hanya tersimpan di browser yang dipakai.

## Kode

HTML, CSS, dan JavaScript biasa tanpa proses build. `js/db.js` mengatur baca dan simpan, `js/vault.js` enkripsi dan akun, `js/krp.js`, `js/rapat.js`, `js/rdp.js`, `js/reservasi.js`, `js/layanan.js`, `js/cs.js`, `js/babat.js`, `js/kontrak.js`, `js/data.js` tiap menu, `js/xlsx.js` pembaca Excel, `js/impor.js` Perbarui dari Excel, `js/cetak.js` PDF dan Excel. Setelah mengubah CSS atau JS, naikkan angka `?v=` di `index.html`.
