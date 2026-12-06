# Reverse Engineering Research

## Page, frame and layer hierarchy — December 6 web correction

The official [Figma navigation and sidebar guide](https://help.figma.com/hc/en-us/articles/360039831974-Explore-the-navigation-bar-and-left-sidebar) distinguishes pages with independent canvases from frames/groups/objects listed in the Layers tree. Container descendants appear nested and can be collapsed. This is public documentation evidence; this pass did not run the authenticated Figma app or REA.

Our previous single-frame viewport conflated navigation with selection. The independent implementation now persists page membership, renders all root objects on the current page, composes local transforms for world selection/fit, and keeps Motion references in frame-local space. Browser checks cover two co-visible frames, frame selection without camera changes, moving a parent with stable child coordinates, page switching/rename, tree search and Motion return/reload. Domain checks cover migration, original-save recovery and transformed-parent math.

## Riset REA — Figma Design dan After Effects

Riset 6 Desember 2026 memakai rilis web dan kode sumber pada tag yang sama. Versi yang diperiksa adalah [FigCraft v0.19.0](https://github.com/storytold/figcraft/releases/tag/v0.19.0) dan [EffectCraft v0.26.0](https://github.com/storytold/effectcraft/releases/tag/v0.26.0). SHA-256 kedua arsip web cocok dengan daftar checksum pada rilis masing-masing. Perilaku Figma Design dan Adobe After Effects dirujuk dari dokumentasi resmi. Pemeriksaan runtime dilakukan terhadap aplikasi Craft. Cakupan Figma di sini adalah editor **Figma Design**. FigJam, Slides, Sites, Make, Buzz, dan Weave adalah produk tersendiri.

### Hasil runtime REA

REA menjalankan skenario Chromium pada build lokal. Skenario memakai API command yang disediakan kedua rilis, lalu membaca kembali state dan hasil render. Analisis statis REA memeriksa JavaScript penghubung di kedua build. Pemetaan engine Rust memakai source pada tag rilis. Hasil runtime berlaku untuk urutan command dan input di bawah, dengan fidelity dan kesiapan produksi mengikuti cakupan pengujian upstream. [Paritas FigCraft](https://github.com/storytold/figcraft/blob/v0.19.0/docs/target-app-parity.md) · [Paritas EffectCraft](https://github.com/storytold/effectcraft/blob/v0.26.0/docs/target-app-parity.md)

| Skenario | Hasil yang diamati |
|---|---|
| FigCraft · Auto Layout | Frame horizontal berisi dua persegi panjang, padding 8 px dan gap 12 px. Frame berukuran 108 × 56 px. Melebarkan anak pertama 20 px memperbesar frame menjadi 128 × 56 px. Undo mengembalikan ukuran awal. |
| FigCraft · Komponen dan prototype | Instance dari frame mengikuti perubahan main component dari 108 × 56 ke 118 × 56 px. Engine menerima koneksi dua frame, flow start, dan menghasilkan tautan prototype. Playback interaksi belum diuji dalam skenario ini. |
| EffectCraft · Timeline dan render | Composition 96 × 64, 30 fps, 2 detik. Position dari `[20, 32, 0]` ke `[60, 32, 0]` terbaca sebagai `[40, 32, 0]` pada 0,5 detik. Frame PNG pada 0 dan 0,5 detik berbeda. Gaussian Blur menghasilkan PNG berbeda pada waktu yang sama. |

ID bukti skenario REA untuk FigCraft adalah `ev_783d247a787f393ca2d5534d15f7ac9b946e62ab862aeef84d6f7b1099c56039` dan untuk EffectCraft `ev_1b415bc7f87bfef9a3dce6b3bdce7fa0bbd7ce5207463596456a2399ae15c6b3`.

### Figma Design

Alur kerja dimulai dari file dan halaman. Pengguna menyusun layer di dalam frame, memakai Auto Layout agar isi beradaptasi, lalu membangun komponen dan instances. Di tab Prototype, pengguna menghubungkan frame dan memberi trigger serta aksi untuk membentuk alur yang bisa dimainkan. Di Dev Mode, pengembang memeriksa ukuran, spacing, kode dan aset. [Panduan file Figma Design](https://help.figma.com/hc/en-us/articles/15297425105303-Explore-design-files) · [Dev Mode](https://help.figma.com/hc/en-us/articles/15023124644247-Guide-to-Dev-Mode-in-Figma)

| Area | Cara kerja | Referensi |
|---|---|---|
| Dokumen dan navigasi | File berisi halaman, section, frame, group dan layer. Frame bisa punya clipping, grid, constraints dan layout sendiri. Pan, zoom, snapping, guides, selection, reorder, visibility, lock dan undo mendukung pengeditan kanvas. | [File Figma Design](https://help.figma.com/hc/en-us/articles/15297425105303-Explore-design-files) · [Arsitektur FigCraft](https://github.com/storytold/figcraft/blob/v0.19.0/docs/architecture.md) |
| Gambar dan tipografi | Shape, Pen, vector networks, boolean operations dan mask membentuk geometri. Fill, stroke, gradient, gambar, blend mode, shadow dan blur mengubah tampilan. Teks menyimpan gaya per rentang karakter, font, line height dan paragraph alignment. | [Panel properti Figma](https://help.figma.com/hc/en-us/articles/360039832014-Design-prototype-and-explore-layer-properties-in-the-right-sidebar) · [Paritas FigCraft](https://github.com/storytold/figcraft/blob/v0.19.0/docs/target-app-parity.md) |
| Layout responsif | Flow vertikal, horizontal dan grid mengatur anak menurut gap, padding dan alignment. Fixed, Hug dan Fill menentukan dimensi. Ukuran anak dan induk bisa saling memengaruhi. | [Auto Layout Figma](https://help.figma.com/hc/en-us/articles/360040451373-Guide-to-auto-layout-in-Figma) · [Auto Layout FigCraft](https://github.com/storytold/figcraft/blob/v0.19.0/docs/auto-layout-parity.md) |
| Design system | Main component menyinkronkan perubahan ke instances. Override, variant dan component properties mengatur variasi lokal. Styles, collections, variables, modes dan library menyediakan nilai serta aset yang dapat dipakai ulang. | [Komponen Figma](https://help.figma.com/hc/en-us/articles/39635555294743-Components-collection-Components-fundamentals) · [Variables Figma](https://help.figma.com/hc/en-us/articles/15339657135383-Guide-to-variables-in-Figma) · [Komponen FigCraft](https://github.com/storytold/figcraft/blob/v0.19.0/docs/components-parity.md) |
| Prototyping | Flow punya titik mulai. Trigger seperti klik dapat menavigasi, membuka overlay, mengganti variant atau mengubah variable. Kondisi membaca state. Smart Animate menginterpolasi perubahan pada layer yang cocok antar-frame. | [Prototyping Figma](https://help.figma.com/hc/en-us/articles/360040314193-Guide-to-prototyping-in-Figma) · [Smart Animate](https://help.figma.com/hc/en-us/articles/360039818874-Smart-animate-layers-between-frames) · [Prototyping FigCraft](https://github.com/storytold/figcraft/blob/v0.19.0/docs/prototyping-parity.md) |
| Handoff dan integrasi | Inspect mengungkap properti, ukuran, spacing dan aset. Figma menyediakan Code Connect, plugin dan API. FigCraft punya command API, CLI dan plugin WASM sendiri. | [Dev Mode Figma](https://help.figma.com/hc/en-us/articles/15023124644247-Guide-to-Dev-Mode-in-Figma) · [CLI FigCraft](https://github.com/storytold/figcraft/blob/v0.19.0/docs/cli.md) |
| Kolaborasi dan file | Figma mendukung berbagi file, komentar, version history dan branching sesuai akses dan paket. FigCraft memiliki multiplayer preview. Impor `.fig` bersifat best effort dan ekspornya eksperimental. | [Version history](https://help.figma.com/hc/en-us/articles/360038006754-View-a-file-s-version-history) · [Branching](https://help.figma.com/hc/en-us/articles/360063144053-Guide-to-branching) · [Format FigCraft](https://github.com/storytold/figcraft/blob/v0.19.0/docs/file-format-parity.md) |

Kode FigCraft menaruh pages, node, styles, variables dan komponen di `crates/doc`. `crates/layout` menghitung posisi dan ukuran. `crates/engine` menangani command, undo dan sinkronisasi instances. `crates/render` mengubah scene menjadi piksel untuk kanvas dan ekspor. Selection, alat aktif dan viewport berada di sesi editor. Prototype punya runtime untuk transisi serta state interaksi. [Arsitektur FigCraft](https://github.com/storytold/figcraft/blob/v0.19.0/docs/architecture.md) · [Source engine](https://github.com/storytold/figcraft/tree/v0.19.0/crates/engine/src)

### Adobe After Effects

Alur kerja dimulai dari project, lalu pengguna mengimpor footage atau membuat composition. Composition memiliki resolusi, frame rate, durasi dan work area. Pengguna menata layer secara visual di viewer dan menentukan waktu tampil atau animasinya di Timeline. Setelah compositing, Render Queue mengambil composition, frame range, resolusi dan pengaturan keluaran. [Panduan After Effects](https://helpx.adobe.com/after-effects/desktop.html)

| Area | Cara kerja | Referensi |
|---|---|---|
| Project, composition dan footage | Project mengelola folder, media dan compositions. Layer bisa berupa footage, comp lain, solid, text, shape, null, camera atau light. Pre-comp mengelompokkan layer ke composition yang dapat dipasang kembali sebagai layer. | [Panduan After Effects](https://helpx.adobe.com/after-effects/desktop.html) · [Model project EffectCraft](https://github.com/storytold/effectcraft/blob/v0.26.0/docs/architecture.md#3-document-model) |
| Timeline dan timing | Layer punya in, out dan start. Stretch, reverse dan Time Remap mengubah pemetaan waktu. Playhead, marker, work area, scrub dan frame step mengontrol navigasi serta preview. | [Panduan After Effects](https://helpx.adobe.com/after-effects/desktop.html) · [Model waktu EffectCraft](https://github.com/storytold/effectcraft/blob/v0.26.0/docs/architecture.md#2-time) |
| Keyframe dan Graph Editor | Keyframe menyimpan nilai pada waktu tertentu. Linear, Hold dan Bezier mengubah interpolasi. Value Graph menunjukkan perubahan nilai. Speed Graph menunjukkan laju perubahan. Pada properti spasial, motion path menentukan lintasan dan temporal easing menentukan lajunya. | [Interpolasi keyframe Adobe](https://helpx.adobe.com/after-effects/desktop/animate-in-after-effects/animation-keyframes/keyframe-interpolation.html) |
| Transform dan pengendali | Anchor Point menjadi pivot Scale dan Rotation. Parenting meneruskan transform ke anak. Null bisa menjadi pengendali beberapa layer. Expressions menghitung properti per waktu dan dapat merujuk ke properti lain. | [Panduan After Effects](https://helpx.adobe.com/after-effects/desktop.html) · [Arsitektur EffectCraft](https://github.com/storytold/effectcraft/blob/v0.26.0/docs/architecture.md) |
| Shape, text dan compositing | Shape groups punya path, fill, stroke dan operator seperti Trim Paths serta Repeater. Text animators bekerja pada rentang karakter. Masks, track mattes, blend modes, adjustment layers, efek dan layer styles membentuk hasil komposit. | [Panduan After Effects](https://helpx.adobe.com/after-effects/desktop.html) · [Efek EffectCraft](https://github.com/storytold/effectcraft/blob/v0.26.0/docs/effects-parity.md) |
| Tracking, rotoscoping dan 3D | Tracking menghasilkan data gerak atau stabilisasi. Roto Brush menghasilkan matte antar-frame. Camera, light, material, shadow dan depth of field bergantung pada renderer dan jenis layer. | [Panduan After Effects](https://helpx.adobe.com/after-effects/desktop.html) · [Paritas EffectCraft](https://github.com/storytold/effectcraft/blob/v0.26.0/docs/target-app-parity.md) |
| Preview, render dan ekosistem | Preview memanfaatkan cache. Render Queue menetapkan format, codec, alpha, audio dan rentang waktu. After Effects punya scripting, preset dan ekosistem plug-in. EffectCraft punya plugin WASM dan pertukaran Lottie dengan peringatan untuk properti yang tidak terwakili. | [Panduan After Effects](https://helpx.adobe.com/after-effects/desktop.html) · [Plugin EffectCraft](https://github.com/storytold/effectcraft/blob/v0.26.0/docs/plugins.md) · [EffectCraft Web](https://github.com/storytold/effectcraft/blob/v0.26.0/docs/web.md) |

EffectCraft menyimpan waktu sebagai integer ticks dengan frame rate rasional. Property tree menampung nilai dasar, keyframes dan expression. Waktu composition dipetakan ke waktu layer dan sumber. Renderer mengevaluasi properti, membaca sumber, menangani transform, mask, efek, matte, motion blur serta blending, lalu menyerahkan frame ke viewer atau encoder. Jalur browser memakai workers untuk render dan analisis berdasarkan dukungan perangkat. [Arsitektur EffectCraft](https://github.com/storytold/effectcraft/blob/v0.26.0/docs/architecture.md) · [Source renderer](https://github.com/storytold/effectcraft/tree/v0.26.0/crates/render/src) · [EffectCraft Web](https://github.com/storytold/effectcraft/blob/v0.26.0/docs/web.md)

EffectCraft menyimpan project native sebagai `.ecproj`. Kode pada tag v0.26.0 menyediakan impor `.aep` dan `.aepx` serta ekspor `.aep` dengan cakupan terbatas dan laporan data yang hilang. Plug-in native Adobe membutuhkan ekosistem After Effects sendiri. Kompatibilitas file Adobe belum diuji dalam sesi ini. [Impor AEP](https://github.com/storytold/effectcraft/blob/v0.26.0/docs/aep-import.md) · [Ekspor AEP](https://github.com/storytold/effectcraft/blob/v0.26.0/docs/aep-export.md)

### Implikasi untuk Unwritten Studio

Figma Design memodelkan dokumen spasial dan interaksi antar-state. After Effects memodelkan komposisi yang dievaluasi pada waktu tertentu. Dalam Unwritten, perbedaan itu muncul pada [model desain](../src/domain/design/document.ts) dan [model motion](../src/domain/motion/composition.ts). Keduanya dapat berbagi geometri dan representasi visual, sementara frame desain, aturan layout, trigger prototype, layer time dan keyframe tetap punya semantik masing-masing. Saat membawa desain ke motion, konversi yang mempertahankan layer, urutan, teks, transform, clipping dan ID asal memberi dasar untuk membuat animasi per layer. Masing-masing fitur desain dan efek yang tidak bisa dibawa melalui konversi perlu status yang bisa diperiksa.

Untuk input sentuh, panel layer, properti dan timeline dapat dibuka sesuai konteks. Jalur preview dan ekspor perlu mengevaluasi properti pada waktu yang sama. Kasus yang dapat diuji mencakup Fixed/Hug/Fill saat konten berubah, perubahan main component terhadap instance, posisi pada frame di tengah dua keyframe, serta pengaruh rotation dan scale parent pada child.

## Catatan implementasi sebelumnya

Method: observable behavior, public documentation and interaction patterns of
the reference products (Figma, After Effects, Alight Motion, CapCut), studied
from product knowledge, vendor docs, and the Unwritten Figma file. No
proprietary code, assets, or private APIs were used; every capability below
is independently implemented in `src/domain` + `src/features`.

## A. Figma — design/workspace principles

| Feature | User interaction | Expected behavior | Engineering concept | Data model | Rendering | Our strategy | Testing |
|---|---|---|---|---|---|---|---|
| Infinite canvas | Pan (hand/space), zoom to cursor | Artboards float on unbounded plane | Viewport transform (scale+translate) separate from document | Document coords only | Apply viewport matrix at render | Zoom state + hand-pan + Fit (`DesignWorkspace`) | Domain: n/a; manual pan/zoom |
| Selection | Click, Shift-click, marquee | Primary + set semantics | Selection is UI state, never persisted | ID sets in UI state | Outline + handles overlay | Shift-click multi, bulk ops | Code-verified; browser pending |
| Layers panel | Rename, eye/lock, reorder | Mirrors document order | Single ordered layer list per frame | `parentId` + array order | Panel is a view of the same list | Search/eye/lock/reorder wired to document | Oracle: sync/order checks |
| Inspector | Numeric fields, swatches | Edits commit to document | Property editors write document mutations | Typed layer fields | Re-render from document | Transient-snapshot undo per gesture | Oracle: mutation purity |
| Undo/autosave | Ctrl+Z, continuous save | Every gesture one step; no Save button | Snapshot/command history + write-through store | Versioned envelope | n/a | 40-step snapshots + autosave, honest “Local draft” | Oracle: sanitize/history |

Separation learned: document ≠ selection ≠ viewport. Unwritten keeps all
three apart (`document.ts` vs workspace `useState`).

## B. After Effects — motion engineering

| Feature | Interaction | Behavior | Concept | Data model | Rendering | Our strategy | Testing |
|---|---|---|---|---|---|---|---|
| Composition | Comp settings (size/FPS/duration) | Independent timebase per comp | Frame-snapped seconds (`frame = round(t·fps)`) | `Composition{frameRate,duration}` | Evaluator per frame | `timeline/time.ts` | Oracle: `00:03:18` @30fps |
| Keyframes | Diamond click, value/time edit | Property value is a function of time | Sorted keyframe list + segment interpolation | `Keyframe{time,value,interpolation,bezier?}` | `evaluateProperty` | CRUD + retime ±frame | 22 oracles incl. retime-replace |
| Interpolation | Easy Ease, Bezier handles | Easing leaves the starting keyframe | Cubic Bezier y(x) solved numerically | `bezier{x1,y1,x2,y2}` on start kf | Same solver in preview/export | Presets + custom handles + live value graph | Oracle: symmetry/identity/overshoot |
| Graph editor | Value curve over time | Curve IS the evaluated function | Sample evaluator, don't store curve | Derived, never persisted | SVG polyline from samples | `ValueGraph` (28 samples) | Code-verified |
| Anchor point | Anchor tool | Scale/rotation pivot | Render pos compensates `-anchor·(scale−1)` | Keyframable `anchorX/Y` | `anchoredPosition` shared preview/export | Inspector fields + evaluator | Oracle: scale-1 identity, scale-2 shift |
| Parenting | Pick-whip | Child follows parent motion | Child += parent delta from parent base | `parentId` on MotionLayer | Second pass in `evaluateCompositionAtTime` | Parent picker; position-only (rotation/scale inheritance open) | Oracle: follow-delta 0→900 |
| Playback | Space, RAM-preview model | Deterministic frame evaluation | Same evaluator for scrub/play/export | n/a | 33 ms interval, loop/snap | Transport + frame-step | Bundle-verified |
| Pre-comps/masks/effects | Nest, mask, effect stack | Recursive comps; per-layer effect lists | Not yet modeled | — | — | **Open** (honest empty Effects state) | — |

## C. Alight Motion — mobile interaction

Touch-first lessons adopted: canvas-first layout, panels as overlays/sheets on
small screens instead of squeezed desktops, large touch targets, keyframe
diamonds tappable on lanes, transform via numeric fields when gestures are
imprecise. Animation presets map to our Bezier preset chips. Gesture Handler/
Reanimated adoption is pending a development-build phase (see Architecture).

## D. CapCut — media workflow

Adopted: project-browser recency model, export as an explicit honest step.
Not adopted (yet): media import/trim/split, audio/video tracks — Unwritten
has no media pipeline until the export renderer exists; showing fake video
tracks would violate the no-fake rule. Frame-sequence export
(`expo-video-encoder` class) is the documented Phase-6 path now that
FFmpegKit is retired.
