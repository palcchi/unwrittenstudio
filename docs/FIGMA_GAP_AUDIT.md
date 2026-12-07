# Audit Figma dan Unwritten Studio

**Tanggal audit: 7 Desember 2026.** Baseline kode: [`a02b925283357222b8bf9f31ee4b9a95345c4a94`](https://github.com/palcchi/unwrittenstudio/commit/a02b925283357222b8bf9f31ee4b9a95345c4a94), sesudah PR #7. Status di bawah berasal dari implementasi dan kontrak tes yang ada, bukan dari daftar fitur yang masih direncanakan dalam dokumen lama.

Unwritten Studio sudah mempunyai fondasi canvas, editing, Auto Layout sederhana, komponen lokal, dan animasi yang berfungsi. Jarak terbesar menuju pengalaman kerja Figma ada pada **kelengkapan alur editing**: memasukkan aset, menyusun hierarki, mengatur teks yang menyesuaikan isi, memakai komponen dari katalog, membuat prototype bertingkat, dan membagikan pekerjaan.

## Pembaruan implementasi setelah audit

Bagian audit di bawah mempertahankan snapshot baseline untuk menjelaskan alasan prioritas. Implementasi berikutnya sudah menyelesaikan fondasi workflow konten: Group/Ungroup, Frame selection, Shift+A untuk membungkus selection, drag reorder/reparent dan pemilih parent, import/replace/crop gambar termasuk SVG statis sebagai image, font picker dasar dan ukuran teks menurut isi, preview prototype rekursif, serta track Motion untuk descendant bertingkat. Geometri dan keyframe disimpan dalam satu transaksi undo; operasi yang tidak dapat mempertahankan animasi ditolak dengan alasan.

Status serta cara memakai fitur konten ada di [Workflow tombol, card, dan konten](./CONTENT_WORKFLOWS.md). Milestone berikutnya juga telah menambahkan min/max sizing, Fill berbatas, distribusi ruang, horizontal/vertical wrap, constraints, serta elemen absolute. Panduan dan batasnya ada di [Layout responsif](./RESPONSIVE_LAYOUT.md).

Variants, Assets browser, grid, vector editing, cloud collaboration, dan export video tetap merupakan pengembangan berikutnya. Pernyataan baseline tentang fitur yang telah ditambahkan di atas telah digantikan oleh pembaruan ini.

## 1. Mengapa toolbar masih terasa berbeda

Pada baseline, toolbar dimulai dari pilihan Design/Motion, diikuti alat editing, lalu zoom. Wadah dan state aktifnya sudah lembut, tetapi urutan ini memberi pilihan mode prioritas visual lebih besar daripada alat yang paling sering dipakai.

Dokumentasi [toolbar Figma](https://help.figma.com/hc/en-us/articles/360041064174-Access-design-tools-from-the-toolbar) membagi alat berdasarkan pekerjaan: memilih atau memindahkan, membuat region, membuat shape, menggambar, menulis, memberi komentar, dan menjalankan Actions. Mode adalah perpindahan konteks kerja. Banyak kelompok itu belum tersedia di aplikasi kita; menambahkan ikonnya saja akan menyesatkan.

**Cakupan koreksi toolbar dalam revisi ini:** alat editing ditempatkan di kiri; pemilih Design/Motion di kanan sesudah pemisah; zoom dipindahkan ke bagian atas inspector kanan, dengan akses pengganti di header ketika panel disembunyikan pada layar sempit. Tombol dan dropdown tetap terhubung. Perubahan ini memperbaiki susunan kontrol; tidak berarti fitur lain dalam audit ini sudah dibuat.

### Perbedaan layout workspace yang masih tersisa

| Bagian | Keadaan kita | Pengembangan yang dibutuhkan |
|---|---|---|
| Navigasi kiri | Pages dan Layers; pencarian nama layer; lebar sidebar bisa diubah. | Katalog Assets untuk komponen dan media; akses styles/variables sesuai konteks; pengelolaan page lebih lengkap. |
| Canvas | Banyak frame dalam satu halaman; pan, zoom, selection, snapping, dan frame aktif. | Pengelolaan struktur langsung: group, frame selection, drag masuk/keluar frame, guides, pengukuran jarak, dan kontrol vector. |
| Inspector kanan | Berubah menurut selection; transform, typography dasar, appearance, Auto Layout, component, dan Prototype. | Pengaturan typography lengkap, variasi fill/effect, responsive constraints, component properties, dan hubungan antarvariabel. |
| Toolbar bawah | Alat yang sudah bekerja dengan ikon dan shortcut; pemilih workspace. | Tambahkan kelompok baru hanya ketika fungsi dan interaksinya lengkap. Pen, image, comment, dan Actions belum dapat dianggap tersedia. |
| Timeline Motion | Keyframe dan property tracks di bawah canvas; transport, snap, loop, dan curve editor. | Track untuk descendant yang lebih dalam, ukuran panel yang dapat diatur, dan alur motion system yang dapat dipakai ulang. |
| Berbagi hasil | Export file dan backup JSON lokal. | Tautan dokumen bersama, reviewer, komentar, version history, serta handoff implementasi. |

Rujukan layout: [Explore design files](https://help.figma.com/hc/en-us/articles/15297425105303-Explore-design-files). Detail tampilan Figma dapat berubah; tujuan kita adalah susunan yang mudah dipahami dan konsisten dengan fungsi yang benar-benar tersedia.

Dokumentasi terbaru juga memperlihatkan navigation bar vertikal di paling kiri. File, Assets, Tools, dan Variables membuka pekerjaan yang berbeda; Tools di sana merupakan pintu ke plugins/widgets dan alat tambahan, bukan salinan tombol shape/text. Kita dapat menambahkan navigasi Assets/Variables saat alurnya tersedia. Rujukan: [navigation bar dan sidebar](https://help.figma.com/hc/en-us/articles/360039831974-Explore-the-navigation-bar-and-left-sidebar) dan [lokasi zoom](https://help.figma.com/hc/en-us/articles/360041065034-Adjust-your-zoom-and-view-options).

## 2. Status fitur yang sebenarnya

**Working** berarti alur dasar tersebut tersedia dan terhubung ke dokumen. **Partial** berarti sebagian berfungsi dengan batasan yang dijelaskan. **Absent** berarti belum ada alur pengguna yang dapat dipakai. Status Working tidak berarti seluruh kemampuan Figma pada kategori tersebut sudah setara.

| Fitur | Status | Yang sudah bekerja dan batasannya | Bukti kode |
|---|---|---|---|
| Pages dan multi-frame canvas | Working | Tambah/rename page, gambar frame, empat preset ukuran, frame lain tetap terlihat. Hapus/duplikasi/urut ulang page belum tersedia. | [Pages](../src/domain/design/pages.ts), [workspace](../src/features/design/DesignWorkspace.tsx), [sidebar](../src/features/design/DesignSidebar.web.tsx) |
| Navigasi canvas | Working | Hand, Space-drag, middle-button pan, wheel pan, zoom berpusat pada pointer, Fit page/selection, koordinat negatif. | [Canvas](../src/features/design/DesignCanvas.web.tsx) |
| Selection dan transform | Partial | Shift multi-select, marquee, pindah selection, resize per layer, rotasi/scale numerik, flip, align, distribute, Mixed fields, snapping. Belum ada bounding box transform bersama, Scale tool, atau handle rotasi. | [Canvas](../src/features/design/DesignCanvas.web.tsx), [inspector](../src/features/design/DesignInspector.tsx), [snapping](../src/domain/design/snapping.ts) |
| Shape dan vector | Partial | Rectangle, ellipse, line, frame, text. Belum ada arrow, polygon, star, Pen/Pencil, edit titik/path, Boolean, Section, atau Slice. Line saat ini merupakan kotak tipis yang diputar. | [Model](../src/domain/design/document.ts), [toolbar](../src/features/design/DesignToolbar.tsx), [renderer SVG](../src/domain/export/svg.ts) |
| Image dan SVG import | Absent | Nama jenis layer `image` sudah ada, tetapi tidak ada source gambar atau alur upload/place/crop. Background demo berjenis image hanya dirender sebagai warna polos. Export SVG tidak sama dengan import SVG. | [Model](../src/domain/design/document.ts), [canvas](../src/features/design/DesignCanvas.web.tsx), [renderer SVG](../src/domain/export/svg.ts) |
| Group dan hierarki | Partial | Hierarki dari dokumen dapat dirender; expand/collapse, rename, hide, lock, serta Bring forward/Send backward tersedia. Group/Ungroup, Frame selection, drag urutan layer, dan drag reparent belum tersedia. | [Sidebar](../src/features/design/DesignSidebar.web.tsx), [workspace](../src/features/design/DesignWorkspace.tsx), [geometry](../src/domain/design/geometry.ts) |
| Clipboard | Partial | Copy/paste/duplicate internal mempertahankan child tree dan metadata komponen. Belum ada pertukaran image/SVG melalui clipboard sistem atau copy antar-aplikasi. | [Workspace](../src/features/design/DesignWorkspace.tsx), [component cloning](../src/domain/design/components.ts) |
| Typography | Partial | Edit teks langsung atau dari inspector; size, weight, alignment, dan warna. Tulisan **Inter adalah label statis**, bukan font picker. Font family, line-height, letter-spacing, paragraph/list, decoration, dan styling rentang teks belum dapat diedit. | [Inspector](../src/features/design/DesignInspector.tsx), [canvas](../src/features/design/DesignCanvas.web.tsx), [model teks](../src/domain/design/text.ts) |
| Auto Layout | Partial | Stack horizontal/vertical, gap, empat padding, cross-axis alignment, nested layout, Fixed/Hug/Fill, serta undo dan persistence tersedia. Belum ada wrap, grid, main-axis distribution, min/max, absolute child, baseline, atau ukuran teks berdasarkan isi. | [Kontrol](../src/features/design/AutoLayoutSection.tsx), [mesin layout](../src/domain/design/layout.ts) |
| Responsive constraints dan guides | Absent | Belum ada pin kiri/kanan/center/stretch saat frame biasa di-resize; layout grid kolom/baris, ruler, manual guide, dan pengukuran jarak belum tersedia. Snapping alignment yang ada tidak menggantikan constraints. | [Model](../src/domain/design/document.ts), [inspector](../src/features/design/DesignInspector.tsx), [snapping](../src/domain/design/snapping.ts) |
| Komponen lokal | Partial | Main/instance, update source, overrides, reset, detach, Go to main, dan nested links bekerja. Belum ada variants, component properties, instance swap, Assets browser, atau shared library. Edit struktur instance melepaskan hubungan pada boundary yang terdampak. | [Kontrol komponen](../src/features/design/ComponentSection.tsx), [sinkronisasi komponen](../src/domain/design/components.ts) |
| Styles dan variables | Absent | Nilai desain masih disimpan per layer. Belum ada named color/text/effect styles, collections, aliases, modes, atau token binding. Theme tokens milik UI editor bukan variables untuk desain pengguna. | [Model](../src/domain/design/document.ts), [inspector](../src/features/design/DesignInspector.tsx), [theme editor](../src/theme/tokens.ts) |
| Fill, stroke, dan effects | Partial | Satu solid fill, satu stroke, opacity, satu radius seragam, dan Clip content. Belum ada beberapa fill/stroke, gradient, corner independen, detail stroke, mask, blend mode, shadow, atau blur. Clip frame tidak sama dengan mask. | [Inspector](../src/features/design/DesignInspector.tsx), [canvas](../src/features/design/DesignCanvas.web.tsx), [export](../src/domain/export/svg.ts) |
| Prototype | Partial | Satu tujuan frame per layer dengan trigger tap/click. Belum ada konektor canvas, multiple interactions, hover/drag, overlay, Smart Animate, conditional logic, interactive component, atau scroll behavior. **Preview hanya merender anak langsung frame**, sehingga hierarki yang lebih dalam belum dipresentasikan setara dengan canvas Design. | [Prototype inspector dan modal preview](../src/features/design/DesignWorkspace.tsx), [prototypeTargetId](../src/domain/design/document.ts) |
| Design ke Motion | Partial | Composition merujuk frame; keyframes, playhead, easing/Bezier, static overrides, dan history bersama bekerja. **Track awal hanya dibuat untuk anak langsung frame yang motion-enabled**; semua descendant belum otomatis memperoleh track yang bisa diedit sendiri. | [Composition](../src/domain/motion/composition.ts), [project sync](../src/domain/project/project.ts), [timeline](../src/features/motion/Timeline.tsx) |
| Simpan, backup, dan history | Partial | Simpan di browser, backup/import JSON, undo/redo satu sesi lintas Design/Motion. Belum ada cloud sync, named versions, history lintas sesi, atau merge perubahan kolaborator. | [Persistence](../src/storage/persistence.ts), [history](../src/domain/commands/projectHistory.ts), [Projects](../src/features/home/HomeScreen.tsx) |
| Export | Partial | Frame SVG/PNG/JPEG; animasi GIF dengan sisi terpanjang maksimal 640 px dan maksimal 15 FPS; editable JSON backup. Belum ada video/audio workflow atau export kode implementasi. | [Dialog](../src/features/export/ExportDialog.tsx), [raster export](../src/features/export/raster.ts), [SVG](../src/domain/export/svg.ts) |
| Review, sharing, dan handoff | Absent | Belum ada pengguna bersama, comments/mentions, shared document link, permissions, Dev Mode, atau code inspection. URL GitHub Pages membuka aplikasinya; isi proyek tetap di browser masing-masing. | [Persistence](../src/storage/persistence.ts), [app](../src/App.tsx), [workspace](../src/features/design/DesignWorkspace.tsx) |

Kontrak tes yang mendukung fitur yang sudah ada: [precision](../scripts/check-design-precision.cjs), [layout](../scripts/check-layout.cjs), [components](../scripts/check-components.cjs), [browser Design](../scripts/check-design-workflows-web.cjs), [browser components](../scripts/check-components-web.cjs), dan [editor workflows](../scripts/check-editor-workflows.cjs). Audit ini membaca implementasi dan tes tersebut; tidak menganggap nama file tes sebagai bukti semua fitur yang belum diuji sudah bekerja.

Pembanding fungsi Figma diperiksa melalui dokumentasi resmi: [Auto Layout, termasuk wrap dan grid](https://help.figma.com/hc/en-us/articles/360040451373-Guide-to-auto-layout-in-Figma), [component properties](https://help.figma.com/hc/en-us/articles/5579474826519-Explore-component-properties), [variables, collections, dan modes](https://help.figma.com/hc/en-us/articles/14506821864087-Overview-of-variables-collections-and-modes), [prototyping](https://help.figma.com/hc/en-us/articles/360040314193-Guide-to-prototyping-in-Figma), dan [multiple actions/conditionals](https://help.figma.com/hc/en-us/articles/15253220891799-Multiple-actions-and-conditionals). Ketersediaan beberapa kemampuan Figma bergantung pada paket dan akses file.

## 3. Dampaknya pada alur kerja nyata

### Membuat button yang mengikuti teks

Alur yang diinginkan: ketik label, buat container dari selection, beri padding, pilih Hug, lalu ubah label tanpa membenahi ukuran secara manual.

Saat ini pengguna dapat menggambar frame, menambahkan teks di dalamnya, lalu memakai Auto Layout. Namun belum ada Frame selection/Group/Shift+A untuk membungkus selection. Hug dihitung dari ukuran kotak child yang tersimpan, bukan ukuran aktual teks. Label yang lebih panjang belum otomatis menghasilkan button yang lebih lebar. Acceptance utama adalah perubahan label pendek menjadi panjang harus memperbarui ukuran teks dan container dalam satu undo step.

### Membuat card dan memakainya berulang

Alur yang diinginkan: masukkan foto, susun title/body/button, terapkan layout, jadikan component, lalu buat beberapa instance dengan isi berbeda.

Sinkronisasi component dan override sudah berfungsi. Hambatan muncul lebih awal: foto belum dapat diimpor, memasukkan layer ke container belum bisa lewat drag, dan font belum dapat dipilih. Setelah jadi component pun pengguna harus mencari main di layer/canvas untuk menekan Insert instance; belum ada katalog Assets. Variants seperti default/hover/disabled belum tersedia sebagai sistem state.

### Menjaga identitas brand di banyak frame

Alur yang diinginkan: pilih font brand, tetapkan color/text styles, pakai variables untuk spacing dan tema, lalu ubah satu sumber untuk memperbarui desain terkait.

Saat ini warna dan ukuran diubah langsung pada layer atau melalui source component. Komponen membantu bagian yang berulang, tetapi tidak menggantikan styles/variables untuk seluruh dokumen. Mengubah warna brand pada beberapa elemen yang tidak berada di komponen yang sama masih membutuhkan seleksi dan edit manual.

### Membuat prototype dari desain bertingkat

Alur yang diinginkan: susun screen dari nested frames/components, hubungkan button, tentukan trigger/transisi, lalu preview dengan tampilan yang sama dengan canvas.

Kita sudah bisa memilih tujuan frame untuk sebuah layer dan membukanya saat tap. Namun renderer preview hanya mengambil anak langsung frame. Memperbaiki kesetaraan renderer dan hit area nested layer perlu didahulukan sebelum menambah pilihan transisi: prototype yang terlihat berbeda dari desain akan sulit dipercaya saat review.

### Mengubah desain menjadi animasi

Alur sekarang sudah menyambungkan frame dan ID layer ke composition; perubahan source bisa diteruskan tanpa membuang keyframe. Canvas Motion tetap memperlihatkan frame lain. Batas utamanya adalah track anak langsung: layer lebih dalam dapat ikut tampil atau mengikuti transform parent, tetapi belum otomatis menjadi target animasi independen. Perlu definisi yang jelas untuk memilih frame aktif, memilih descendant, mengedit keyframe, dan kembali ke Design tanpa kehilangan konteks.

**Motion bukan keunggulan eksklusif dibanding Figma.** Dokumentasi saat audit menyatakan Figma Motion berada dalam **open beta**, dengan timeline, keyframes, auto-keyframe, easing, preset, animated components, serta timing/easing variables. Penilaian produk harus membandingkan kualitas dan kelengkapan alur yang benar-benar berjalan. Rujukan: [Explore Figma Motion](https://help.figma.com/hc/en-us/articles/41274629073303-Explore-Figma-Motion) dan [timeline Figma Motion](https://help.figma.com/hc/en-us/articles/41405906446999-Use-the-Figma-Motion-timeline).

Figma juga mendokumentasikan export animasi MP4, WebM, GIF, dan animated SVG dengan pengaturan ukuran dan frame rate. Pada aplikasi kita, hasil animasi saat ini baru GIF terbatas; SVG yang tersedia adalah still pada satu waktu. Rujukan: [export animasi Figma](https://help.figma.com/hc/en-us/articles/41307983648407-Export-animations-from-Figma).

### Review dan handoff

Saat ini pengguna dapat mengirim SVG/PNG/JPEG/GIF untuk dilihat atau JSON agar orang lain mengimpor salinan yang bisa diedit. Tautan GitHub Pages tidak membagikan isi dokumen. Belum ada komentar terikat layer/waktu, version history persisten, permission viewer/editor, atau inspect/code handoff. Workflow bersama membutuhkan penyimpanan bersama dan model akses yang nyata; menambah tombol Share saja tidak menyelesaikannya.

## 4. Prioritas implementasi dan kriteria selesai

Urutan ini merupakan rekomendasi pekerjaan berikutnya, bukan jadwal atau pernyataan bahwa fitur sudah diimplementasikan.

| Prioritas | Pekerjaan | Kriteria selesai yang dapat diperiksa |
|---|---|---|
| **P0 — Editing inti** | Koreksi toolbar dan akses zoom. | Tools mendahului mode; dropdown melekat pada tool; zoom tetap terjangkau pada desktop dan panel tersembunyi; keyboard dan pan tetap bekerja; tidak ada ikon untuk fungsi yang belum tersedia. |
| **P0 — Editing inti** | Group/Ungroup, Frame selection, drag urutan dan parent. | Artwork tidak bergeser saat parent berubah; hierarki, lock, source IDs, component links, dan undo tetap benar; pengguna dapat membangun card tanpa mengedit JSON. |
| **P0 — Editing inti** | Image placement dan import SVG. | File nyata dapat dimasukkan, terlihat pada canvas, tersimpan/reload, muncul pada export, dan ikut backup; status unsupported ditangani dengan jelas. |
| **P0 — Editing inti** | Typography dan pengukuran teks. | Font dapat dipilih; size/weight/line-height/spacing konsisten di preview dan export; ukuran teks berubah mengikuti isi; button Hug mengikuti label panjang. |
| **P1 — Layout dan reuse** | Auto Layout wrap/grid, min/max, constraints, absolute child. | Layout card tetap benar saat container dipersempit/diperlebar; tidak ada circular sizing; hasil tersimpan sama dengan preview dan export; resize dapat di-undo. |
| **P1 — Layout dan reuse** | Assets browser, variants, component properties, styles/variables. | Instance bisa dicari dan dimasukkan dari katalog; perubahan source memperbarui instance tanpa menghapus override; state component dan tema dapat dipilih tanpa menduplikasi desain manual. |
| **P0 — Keandalan preview** | Renderer prototype nested yang sama dengan Design. | Screen bertingkat terlihat sama pada Design dan preview; button nested menerima klik pada hit area yang tepat. |
| **P1 — Prototype** | Konektor, trigger, transition, overlay/scroll. | Interaction dapat diubah/dihapus dan di-undo; alur multi-screen dapat dijalankan sampai kembali ke awal. |
| **P1 — Motion** | Track descendant dan reuse animasi yang jelas. | Child nested dapat dipilih dan dianimasikan sendiri; source/track IDs tetap stabil setelah edit struktur; pindah workspace dan undo tidak menghilangkan animasi. |
| **P2 — Kolaborasi** | Cloud documents, permissions, comments, version history. | Orang lain membuka dokumen yang sama dari tautan; viewer tidak bisa mengedit; komentar mengarah ke layer/waktu yang benar; versi dapat dipulihkan; konflik dan keadaan offline mempunyai perilaku yang terdefinisi. |
| **P2 — Handoff** | Inspect nilai/styles/assets dan export implementasi yang didukung. | Developer memperoleh ukuran, spacing, typography, assets, dan motion values dari sumber dokumen yang sama; output kode diberi batasan yang jelas dan diverifikasi pada contoh nyata. |

Fitur lanjutan seperti vector networks, Boolean, mask/effect stack, plugin runtime, dan AI tetap perlu spesifikasi tersendiri. Prioritas pertama adalah membuat alur button, card, brand, prototype, dan Motion selesai dengan konsisten. Jumlah ikon atau jumlah menu bukan ukuran penyelesaian fitur.
