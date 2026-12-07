# Layout responsif

Milestone ini melengkapi layout dengan batas ukuran, distribusi ruang, wrap, constraints, dan elemen absolute. Kontrol tersedia sesuai selection di inspector; semua hasil layout menjadi geometri dokumen yang sama untuk Design, Motion, prototype, dan export.

## Membuat halaman card yang mengikuti lebar frame

1. Siapkan beberapa card dengan gambar, judul, deskripsi, dan tombol. Setiap card memakai Auto Layout Vertical, padding, gap, lebar Fixed, dan tinggi Hug.
2. Untuk judul/deskripsi, pilih Text sizing → Auto height dan Auto layout width sizing → Fill. Teks mengikuti lebar card dan tinggi card mengikuti hasil pembungkusan baris.
3. Masukkan card ke dalam frame Auto Layout Horizontal. Atur lebar frame Fixed, tinggi Hug, padding 32, dan gap 24.
4. Pilih setiap card. Di Layout, buka **Min / max**, isi **Min W 280** dan **Max W 420**, lalu pilih sizing lebar **Fill**.
5. Pilih frame halaman dan aktifkan **Wrap**. Atur **Line gap** untuk jarak antarbaris. Pilih distribusi **Between** bila sisa ruang perlu dibagi di antara card dalam satu baris.
6. Ubah lebar frame menjadi 1440, 768, lalu 390 px. Card berpindah baris menurut ruang yang tersedia. Tinggi frame Hug mengikuti semua baris.

Wrap bukan sistem breakpoint. Editor tidak otomatis mengganti direction, font, visibility, atau variant pada ukuran tertentu. Grid belum termasuk milestone ini.

### Aturan ukuran

| Kontrol | Perilaku |
|---|---|
| Fixed | Ukuran eksplisit, tetap dibatasi min/max bila dipasang. |
| Hug | Mengikuti konten yang terlihat dalam alur, dengan padding dan gap. Min/max dapat membatasi hasilnya. |
| Fill | Membagi ruang yang tersedia. Anak yang mencapai batas maksimum mengembalikan sisa bagiannya kepada anak Fill lain. |
| Min / max | Batas opsional untuk lebar/tinggi. Kosongkan input atau gunakan tombol minus untuk menghapus satu batas. |

Min tidak boleh melebihi Max. Ubah atau hapus batas pasangannya sebelum memasukkan nilai yang melampauinya. Ukuran minimal editor adalah 4 px.

Jika ukuran minimum dan gap seluruh anak melebihi ruang yang tersedia, batas minimum tetap dihormati. Konten dapat melampaui frame; Clip content menentukan apakah kelebihannya dipotong. Editor tidak diam-diam mengecilkan elemen di bawah batas minimum.

### Wrap dan distribusi

- Horizontal wrap membuat baris baru setelah lebar yang tersedia habis.
- Vertical wrap membuat kolom baru setelah tinggi yang tersedia habis.
- Arah utama wrap harus Fixed atau mendapat ukuran Fill dari parent. Mengaktifkan wrap mengubah sumbu utama Hug menjadi Fixed; sumbu melintang tetap dapat Hug.
- **Gap** adalah jarak minimum antaritem dalam baris/kolom; **Line gap** mengatur jarak antarbaris/kolom.
- **Start / Center / End / Between** mengatur sisa ruang sepanjang arah utama. Between menambah gap di antara item, sementara satu item pada sebuah baris tetap berada di awal.
- Alignment Start / Center / End mengatur posisi pada arah melintang.
- Untuk anak Fill dalam wrap, **minimum ukurannya menjadi dasar pemilihan baris**. Tanpa minimum eksplisit, dasar itu 4 px. Pasang Min W yang bermakna pada card agar titik perpindahan baris jelas.

Aturan baris tidak bergantung pada lebar hasil resize sebelumnya. Memperkecil lalu memperbesar frame kembali ke ukuran semula menghasilkan susunan yang sama.

## Badge atau tombol di atas card

1. Pilih badge yang berada di dalam card Auto Layout.
2. Di Position, pilih **Absolute**.
3. Atur X/Y untuk posisi awal.
4. Pilih Horizontal constraint **Right** dan Vertical constraint **Top**.
5. Resize card. Jarak badge ke kanan dan atas tetap terjaga.

Elemen absolute tidak memakai slot, gap, atau ruang Hug. Anak-anak di dalam elemen absolute masih dapat mempunyai Auto Layout sendiri. Ukuran Fill dari parent tidak tersedia ketika elemen memakai posisi absolute.

Mengubah posisi kembali ke Auto layout memasukkan elemen ke alur dokumen. Constraints hanya aktif pada elemen yang ditempatkan bebas atau absolute.

## Constraints pada frame biasa

Pilih anak sebuah frame/group tanpa Auto Layout, lalu atur Constraints di bagian Position.

| Sumbu horizontal | Sumbu vertikal | Hasil |
|---|---|---|
| Left | Top | Menjaga jarak ke sisi awal. |
| Center | Center | Menjaga offset pusat layer terhadap pusat parent. |
| Right | Bottom | Menjaga jarak ke sisi akhir. |
| Left and right | Top and bottom | Mengubah ukuran sambil menjaga kedua margin. |

Constraints memakai kotak lokal parent. Rotasi dan skala tetap merupakan transform terpisah; ini bukan constraint terhadap bounding box dunia yang sudah diputar.

Stretch mengikuti min/max. Bila batas ukuran membuat kedua margin tidak mungkin dipenuhi, sisi kiri/atas dipertahankan. Teks Auto height dihitung ulang setelah lebar stretch ditentukan.

Memindahkan layer secara manual atau mengganti parent menetapkan jarak acuan baru. Resize parent tidak mengubah jarak acuan tersebut. Layer terkunci tetap dapat mengikuti layout parent; konten tersembunyi tidak mengambil ruang alur.

## Komponen dan Motion

Min/max, layout, posisi absolute, dan constraints ikut disalin ke instance. Instance dengan ukuran berbeda memakai ukuran parent-nya sendiri untuk menempatkan anak yang dipin. Posisi turunan dari layout tidak otomatis menjadi override lokal. Reset overrides memulihkan aturan komponen sambil mempertahankan penempatan root instance.

Resize menggunakan satu transaksi undo untuk frame dan semua anak yang terdampak. IDs, hubungan source Motion, keyframe IDs, waktu, easing, dan nilai keyframe tetap dipertahankan.

Properti Motion yang tidak diberi keyframe atau override memakai posisi Design hasil layout terbaru. Properti posisi yang sudah dianimasikan tetap memakai nilai keyframe Motion; resize Design tidak menulis ulang jalur animasinya. Preview Motion dan export animasi menggunakan evaluasi yang sama.

## Penyimpanan dan batas tahap ini

Metadata baru bersifat opsional. Dokumen lama tetap dapat dibuka, dan layer tanpa pengaturan baru mempertahankan perilaku sebelumnya. Geometry, batas ukuran, dan acuan constraints ikut tersimpan dalam project serta Backup JSON.

Tahap ini belum menambahkan grid, breakpoint rules, baseline alignment, Scale constraints, atau distribusi Space around/evenly. Assets browser, component properties/variants, styles/variables, dan kolaborasi tetap berada pada roadmap berikutnya.

## Validasi

Suite domain memeriksa distribusi Fill berbatas, layout dua arah, wrap, round-trip resize, nested Hug/Fill, teks, elemen absolute, constraints, komponen, undo, JSON, Motion, dan SVG.

Suite browser memakai halaman card nyata: mengatur min/max dari inspector, menghapus dan mengembalikan batas, mengaktifkan wrap, memindahkan badge ke absolute, resize 1440/768/390, mengubah deskripsi, memasang constraints, membuat instance dengan lebar berbeda, membuka prototype/Motion, export, dan reload.

Acuan perilaku: [Auto Layout Figma](https://help.figma.com/hc/en-us/articles/360040451373-Guide-to-auto-layout-in-Figma) dan [horizontal/vertical flows](https://help.figma.com/hc/en-us/articles/31289464393751-Use-the-horizontal-and-vertical-flows-in-auto-layout).
