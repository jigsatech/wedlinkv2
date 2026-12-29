# Prompt & Spesifikasi Teknis Perbaikan `wedlinkv2`

Gunakan dokumen ini sebagai **instruksi eksekusi langsung** di AI Studio / Gemini untuk memperbaiki seluruh alur integrasi **Template ZIP Undangan**, **User Client**, **User Admin**, dan **Link Share Tamu (`?to=` / `?kepada=`)** pada repositori `jigsatech/wedlinkv2`.

---

## Konteks Arsitektur Saat Ini
- **Stack:** React 19 + Vite + TypeScript (`src/`), Express (`server.ts`), Drizzle ORM + PostgreSQL (`src/db/schema.ts`), Bridge Script (`public/templates/shared/jigsatech-bridge.js`).
- **Mekanisme Custom ZIP:**
  - Admin mengunggah `.zip` -> `extractTemplateZip()` (`src/lib/zipTemplate.ts`) -> disimpan di tabel `theme_files` (`themes.componentKey = "custom:<slug>"`).
  - Saat HTML disajikan lewat `/uploaded-templates/:slug/*`, `server.ts` menyuntikkan `<script src="/templates/shared/jigsatech-bridge.js"></script>`.
  - `template_fields` menyimpan daftar kolom editable per tema, sedangkan `invitation_field_values` menyimpan nilai `coupleData.customTexts.*` dan `coupleData.customImages.*` per `(invitation_id, theme_id)`.

---

## Daftar Masalah & Ketidaksinkronan yang Harus Diperbaiki

1. **Key Schema Server (`static_txt_*`, `static_img_*`, `static_bg_*`) Tidak Cocok dengan Key Runtime Bridge (`txt_*`, `img_*`, `bg_*`)**
   - `extractStaticEditableSlotsFromHtml()` di `src/lib/templateEditableSchema.ts` menghasilkan key `static_txt_*`.
   - `tagEditableNodesByData()` di `public/templates/shared/jigsatech-bridge.js` men-tag DOM dengan `txt_<scope>_*`, `img_<scope>_*`, `bg_<scope>_*`.
   - Akibatnya, input manual di `ClientDashboard.tsx` tidak pernah memperbarui DOM template ZIP saat preview/render publik.
2. **Parser Statis Server Melewatkan Elemen JS-Rendered & Nested Tags**
   - Regex HTML di `templateEditableSchema.ts` gagal membaca teks dalam `<div>`, `<span>`, `<a>`, `<li>`, `<br>`, atau elemen yang di-render oleh JavaScript.
   - `POST /api/client/template-fields/sync` di `server.ts` hanya read-only. Belum ada endpoint admin untuk menyimpan hasil scan DOM nyata dari iframe `?inspect=1`.
3. **Field Standar (Venue, Jam, Rekening Bank, GMaps, Nama Tamu) Tidak Terhubung Otomatis pada Template ZIP Baru**
   - `buildExactTextEntries()` di `jigsatech-bridge.js` hanya mencocokkan teks yang persis sama dengan database undangan (gagal pada teks dummy bawaan template ZIP).
   - `themes.editableConfig` sudah ada di `src/db/schema.ts`, tetapi belum dipakai menyimpan mapping slot ZIP (`txt_*`, `img_*`, `link_gmaps_*`) ke path standar (`coupleData.groom.fullName`, `eventsData.0.venueName`, `giftsData.banks.0.accountNumber`, `guestName`, dll.).
4. **Embed Peta Google Maps (`<iframe>`) Belum Terdeteksi**
   - `extractStaticEditableSlotsFromHtml()` (`src/lib/templateEditableSchema.ts`) dan `Pass 3C` (`public/templates/shared/jigsatech-bridge.js`) baru mendeteksi `<a href*="google.com/maps">`, belum mendeteksi `<iframe src*="google.com/maps">`.
5. **Parameter `?kepada=` Hilang di `InvitationPage.tsx`**
   - `jigsatech-bridge.js` membaca `?to=` dan `?kepada=`, tetapi `src/pages/InvitationPage.tsx` hanya membaca `searchParams.get('to') || ''`. Akibatnya `?kepada=Nama` tidak diteruskan ke `iframeSrc`.
6. **Filter `isDateOrCoupleNameText()` di `ClientDashboard.tsx` Terlalu Agresif**
   - Slot teks nama/tanggal disembunyikan dari daftar edit manual client. Jika auto-replace nama/tanggal gagal pada struktur HTML unik, client tidak punya cara mengeditnya lewat form.

---

## Tugas Eksekusi (Kerjakan Berurutan)

### Langkah 1: Quick Fixes (Routing Tamu & Embed Google Maps)
1. **`src/pages/InvitationPage.tsx`**:
   - Ubah pembacaan query param tamu dari `searchParams.get('to') || ''` menjadi:
     ```ts
     const guestParam = searchParams.get('to') || searchParams.get('kepada') || '';
     ```
2. **`src/lib/templateEditableSchema.ts` (`extractStaticEditableSlotsFromHtml`)**:
   - Tambahkan deteksi `<iframe\b[^>]*\bsrc=["']([^"']*(?:google\.com\/maps|maps\.google\.com)[^"']*)["']` dan daftarkan sebagai `coupleData.customTexts.link_gmaps_<n>` dengan label `Embed Peta Google Maps`.
3. **`public/templates/shared/jigsatech-bridge.js` (`Pass 3C` & `applyCustomOverrides`)**:
   - Pada `Pass 3C`, deteksi juga `iframe[src*="google.com/maps"], iframe[src*="maps.google.com"]` dan tag dengan `data-jt-src-path="coupleData.customTexts.link_gmaps_<n>"`.
   - Pada `applyCustomOverrides()`, jika `srcNodes[s]` adalah `<iframe>` untuk path `link_gmaps_*`, izinkan URL Google Maps/embed dan ubah link biasa menjadi format embed jika diperlukan (atau set `src` langsung jika sudah URL embed).

---

### Langkah 2: Single Source of Truth untuk `template_fields` (Sinkronisasi Key Admin Inspector -> DB)
1. **`server.ts`**:
   - Tambahkan endpoint **`PUT /api/admin/themes/:id/fields`** (`requireAuth`, `requireAdmin`):
     - Menerima payload `{ fields: Array<{ path, kind, label, section, sampleText?, sampleImageUrl? }> }` yang berasal dari event `jigsatech:template-schema` di iframe `?inspect=1`.
     - Validasi dan normalisasi path (pertahankan key deterministik bridge: `coupleData.customTexts.txt_*`, `id_*`, `nk_*`, `link_gmaps_*`, `link_video_*`, dan `coupleData.customImages.img_*`, `bg_*`).
     - Panggil `upsertTemplateFields()` untuk memperbarui `template_fields` tema tersebut di PostgreSQL.
2. **`src/components/AdminThemeContentEditor.tsx`**:
   - Tambahkan tombol **"Pindai Ulang Kolom dari Preview"** (atau jalankan otomatis saat iframe pratinjau di Admin mengirim `jigsatech:template-schema` untuk tema `custom:*`).
   - Kirim hasil scan tersebut ke `PUT /api/admin/themes/:id/fields` agar `template_fields` di DB **100% identik** dengan `data-jt-path` / `data-jt-img-path` / `data-jt-bg-path` di DOM `jigsatech-bridge.js`.

---

### Langkah 3: Semantic Field Mapping via `themes.editableConfig`
Agar template ZIP apa pun langsung terhubung ke form standar client (Nama Mempelai, Tanggal, Venue, GMaps, Rekening Bank, Nama Tamu `?to=`):
1. **Struktur Data (`src/types/domain.ts`)**:
   - Tambahkan properti opsional pada `ThemeEditableConfig`:
     ```ts
     slotMappings?: Record<string, string>;
     // key = customKey dari bridge (mis. "txt_hero_1", "img_couple_1", "link_gmaps_1")
     // value = path standar undangan (mis. "coupleData.groom.fullName", "eventsData.0.venueName", "eventsData.0.mapsUrl", "giftsData.banks.0.accountNumber", "guestName")
     ```
2. **Backend (`server.ts`)**:
   - Pastikan endpoint `GET /api/admin/themes`, `GET /api/client/workspace`, `GET /api/public/invitations/:slug`, dan `GET /api/client/preview/:slug` menyertakan `theme.editableConfig` (kolom ini sudah ada di `themes`).
   - Tambahkan endpoint (atau dukung di `PATCH /api/admin/themes/:id` dan `PUT /api/admin/themes/:id/fields`) untuk menyimpan `editableConfig.slotMappings`.
3. **Admin UI (`src/components/AdminThemeContentEditor.tsx`)**:
   - Pada tab **Kolom Khusus Template**, tampilkan dropdown **Hubungkan ke Data Standar** di setiap field `customTexts.*` / `customImages.*` (opsi: *Manual/Teks Bebas*, `Nama Panggilan Pria`, `Nama Lengkap Pria`, `Nama Panggilan Wanita`, `Nama Lengkap Wanita`, `Tanggal Utama`, `Kota`, `Nama Venue Akad`, `Alamat Akad`, `Link GMaps Akad`, `Nama Bank 1`, `No. Rekening 1`, `Atas Nama 1`, `Nama Tamu (?to=)`, dll.).
   - Simpan pilihan tersebut ke `themes.editableConfig.slotMappings`.
4. **Runtime Bridge (`public/templates/shared/jigsatech-bridge.js`)**:
   - Sebelum `applyCustomOverrides(data)` dijalankan, baca `data.theme?.editableConfig?.slotMappings`.
   - Untuk setiap `[customKey, standardPath]` di `slotMappings`:
     - Ambil nilai aktual dari `data` berdasarkan `standardPath` (atau `guestParam` jika `standardPath === 'guestName'`).
     - Terapkan nilai tersebut ke elemen DOM yang memiliki `data-jt-auto-key="<customKey>"`, `data-jt-img-key="<customKey>"`, `data-jt-bg-key="<customKey>"`, atau `data-jt-href-path` / `data-jt-src-path`, serta set `data-jt-path="<standardPath>"` agar inline edit di preview langsung men-patch field standar undangan.
5. **Client UI (`src/pages/ClientDashboard.tsx`)**:
   - Jika sebuah `templateField` sudah di-map ke field standar di `theme.editableConfig.slotMappings`, sembunyikan dari daftar "Kolom Tambahan" agar tidak duplikat dengan form utama.
   - Sebaliknya, pada `isDateOrCoupleNameText()`, jangan sembunyikan slot jika tema adalah `custom:*` dan slot tersebut **belum** di-map ke field standar, sehingga client tetap bisa mengeditnya secara manual bila auto-detect gagal.

---

### Langkah 4: Verifikasi Akhir
Setelah melakukan perubahan di atas, jalankan pemeriksaan berikut:
1. `npm run lint` (`tsc --noEmit`) — pastikan tidak ada error TypeScript.
2. `npm run build` (`vite build`) — pastikan bundle frontend build tanpa error.
3. Uji alur end-to-end:
   - Upload template ZIP baru di Admin -> buka Editor Tema -> jalankan scan kolom -> pastikan `template_fields` terisi key `txt_*` / `img_*` / `link_gmaps_*`.
   - Map minimal 1 nama mempelai, 1 venue/GMaps, 1 rekening, dan 1 slot nama tamu di `editableConfig.slotMappings`.
   - Buka sebagai Client -> ubah data di form standar & ubah teks manual di kolom tambahan -> cek live preview & halaman publik `/:slug?kepada=Budi` dan `/:slug?to=Budi`.
