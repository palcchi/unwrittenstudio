# Workflow tombol, card, dan konten

Editor sekarang menyediakan operasi hierarki, gambar nyata, pengukuran teks, dan preview bertingkat sebagai fondasi workflow desain. Semua perubahan tetap masuk ke dokumen project yang sama dan riwayat undo bersama Design/Motion.

## Membuat tombol yang mengikuti label

1. Buat teks dengan alat Text. Klik layer teks dan pilih **Text sizing → Auto width** di Typography.
2. Atur font, ukuran, weight, line height, atau letter spacing. Font tersedia: Inter, Arial, Georgia, Courier New. Inter dikirim bersama aplikasi; font sistem memakai fallback di perangkat.
3. Pilih layer lewat canvas atau Layers, lalu tekan **Shift+A**. Satu frame Auto Layout membungkus teks dengan padding dan ukuran Hug.
4. Atur padding, fill, dan corner radius pada frame tombol. Ganti namanya bila perlu.
5. Ubah isi label. Lebar teks dan ukuran Hug tombol dihitung ulang dalam satu edit; undo mengembalikan isi sekaligus ukurannya.
6. Pilih tombol → **Make component** → **Insert instance**. Instance mengikuti perubahan main; override lokal tetap memakai mekanisme komponen yang sudah ada.

Teks yang digambar dengan sebuah kotak memakai Auto height agar mengikuti lebar kotak. Auto width cocok untuk label; Auto height cocok untuk judul/deskripsi yang membungkus baris. Fixed mempertahankan ukuran eksplisit. Dokumen lama tidak diubah menjadi autosizing secara otomatis.

## Memasukkan gambar dan membuat card

1. Pilih frame/group tujuan, lalu **File → Place image…**, Shape dropdown → Place image…, atau **Ctrl/Cmd+Shift+K**.
2. Pilih PNG, JPEG, WebP, GIF, atau SVG statis. Gambar ditempatkan di container yang dipilih dengan rasio aslinya.
3. Inspector Image menyediakan **Crop to fill**, **Fit image**, focal X/Y (0–100%), dan **Replace image**. Penggantian mempertahankan layer ID, posisi, ukuran kotak, dan pengaturan crop sehingga referensi Motion/komponen tetap tersambung.
4. Tambahkan judul/deskripsi dan tombol. Pilih elemen dengan parent yang sama, lalu Shift+A; atur Vertical, gap, padding, dan lebar card.
5. Untuk deskripsi, pilih Auto height dan Fill width di parent dengan lebar Fixed. Saat lebar card berubah, teks membungkus ulang dan tinggi Hug mengikuti hasilnya.
6. Jadikan card komponen dan masukkan instance. Image, typography, dan hierarki ikut disalin serta disinkronkan.

SVG diimpor sebagai gambar, belum sebagai path vector yang bisa diedit. Hanya SVG statis yang berdiri sendiri diterima; script, HTML tertanam, referensi eksternal, dan animasi SVG ditolak. GIF, APNG, dan animated WebP diambil default/first frame-nya sebagai gambar PNG statis sehingga tidak berjalan di luar playhead Motion.

Batas input gambar adalah 2 MiB, maksimal 32.768 px per sisi dan 100 megapixel. Konversi animasi ke gambar statis juga harus memenuhi batas 2 MiB. Gambar disimpan sebagai data tertanam dalam JSON. Penyimpanan masih lokal; kapasitas browser tetap berlaku. Status **Saved on device / Session only** menunjukkan hasil penyimpanan, dan Backup JSON membawa aset beserta dokumen.

## Menata struktur

| Perintah | Cara mengakses |
|---|---|
| Group selection | Arrange, tombol Group di Structure, Ctrl/Cmd+G |
| Ungroup selection | Arrange, tombol Ungroup di Structure, Ctrl/Cmd+Shift+G |
| Frame selection | Arrange, tombol Frame di Structure, Ctrl/Cmd+Alt+G |
| Auto layout selection | Arrange, Structure, Shift+A |
| Reorder | Drag row ke bagian atas/bawah row lain di Layers |
| Reparent | Drag ke tengah frame/group, atau pilih Parent di Structure |

Garis biru menandakan posisi antar-layer; highlight container menandakan layer akan dimasukkan ke dalamnya. Order sidebar adalah depan-ke-belakang, sedangkan Auto Layout mengalir menurut order dokumen belakang-ke-depan.

Operasi menjaga subtree, ID, world position, dan transform yang bisa direpresentasikan oleh model. Wrapping memerlukan selection pada parent yang sama. Layer/ancestor terkunci, siklus, pindah lintas page, atau kombinasi transform yang menghasilkan shear ditolak secara atomik. Grup mempertahankan opacity/visibility yang diwariskan saat di-ungroup. Frame selection menghasilkan frame transparan tanpa clip agar artwork yang diputar tidak terpotong.

Teks demo lama yang ukurannya mengikuti skala frame dibakukan ke ukuran visual setara ketika frame context berubah. Font, spacing, run gap, dan label tetap terlihat sama setelah wrapping.

## Motion mengikuti struktur

Composition melacak seluruh descendant frame, termasuk group dan nested frame. Layer yang sudah dianimasikan tetap mempunyai motion layer ID, keyframe ID, waktu, dan easing yang sama setelah grouping. Offset koordinat parent diterapkan pada nilai posisi keyframe/static override dalam transaksi yang sama dengan perubahan Design.

Pindah antar-container dengan basis rotasi/skala berbeda tidak selalu bisa mempertahankan independent eased X/Y tracks. Editor menolak perpindahan yang tidak bisa dipertahankan dengan penjelasan. Transfer layer beranimasi keluar composition dan ungroup container beranimasi yang masih memiliki anak juga dijaga. Menghapus seluruh subtree tetap menyimpan orphan tracks sesuai kontrak lama.

Wrapping tetap mempertahankan konteks composition aktif. Nested frame dapat dibuka secara eksplisit sebagai composition tersendiri; masing-masing frame mempunyai set override-nya sendiri. Timeline dan sidebar menampilkan layer bertingkat, dan memilih layer pada canvas memilih track di composition yang sedang aktif.

## Prototype dan export

Prototype merender seluruh subtree, termasuk nested component, text, image, transforms, opacity, clipping, dan layer tersembunyi. Pasang destination pada layer, lalu buka Preview prototype. Klik/tap atau Enter/Space pada layer berinteraksi dapat menuju frame tujuan; interaksi pada container juga menerima klik dari anak noninteraktif.

Ini masih prototype satu aksi navigasi per layer. Overlay, hover/drag triggers, back action, multiple actions, dan animated transitions belum ditambahkan.

Image placement dan line layout digunakan bersama oleh Design, Motion, prototype, serta export. SVG membawa data gambar; export SVG/PNG/JPEG/GIF menyertakan font Inter yang dipakai. Font sistem mengikuti fallback yang tersedia di perangkat. Kapabilitas format export tetap SVG/PNG/JPEG dan GIF; MP4/WebM belum tersedia.

## Validasi

- Suite domain hierarchy: geometry, order, lock/cycle/page guards, nested components, fitted legacy text, animation offsets, undo/redo, JSON.
- Suite typography: font metrics, Unicode wrapping, nested Hug/Fill, label changes, component propagation, persistence, dan matching Design/Motion SVG.
- Suite image: sumber embedded, validasi SVG, crop geometry, animated raster detection, JSON transfer, component propagation, dan export.
- Suite browser konten: grouping shortcuts, frame wrapping, Auto Layout button, fonts, import/replace/crop, reparent/reorder, component card, recursive prototype interaction, Motion, export fonts, dan reload.

Wrap, min/max sizing, distribusi ruang, constraints, dan elemen absolute kini tersedia; lihat [Layout responsif](./RESPONSIVE_LAYOUT.md). Pengembangan berikutnya tetap mencakup grid, variants/Assets browser, design styles/variables, vector editing, kolaborasi cloud, dan video export.
