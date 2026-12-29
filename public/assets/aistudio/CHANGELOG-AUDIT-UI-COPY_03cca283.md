# Audit Tampilan & Copywriting (Anti-AI Slop)

Dokumentasi perubahan untuk membersihkan pola visual generik dan gaya penulisan kaku pada halaman publik serta halaman masuk agar tampil lebih natural.

---

## Ringkasan Perubahan

### 1. Halaman Utama — `src/pages/LandingPage.tsx`
- **Hero & Copywriting**:
  - Mengganti teks bawaan yang terlalu puitis/kaku menjadi bahasa yang lugas: *"Buat undangan pernikahan yang rapi, personal, dan gampang dibagikan."*
  - Mengubah tombol utama menjadi **Lihat Contoh Tema** dan **Tanya via WhatsApp**, serta tombol header menjadi **Masuk Akun**.
- **Poin Keunggulan di Hero**:
  - Menghapus metrik SaaS generik (`< 2 Detik Waktu muat mobile-first`, `100% Tautan tamu personal WA`).
  - Menggantinya dengan tiga poin praktis: **Pilihan Desain**, **Nama Tamu Otomatis**, dan **Bisa Diedit Sendiri**.
- **Pratinjau HP Interaktif**:
  - Menambahkan tombol navigasi `<` dan `>` beserta label nama tema aktif di bawah frame HP agar pengunjung dapat mengganti pratinjau secara manual.
  - Mengubah label tombol pratinjau menjadi **Lihat Contoh Undangan**.
- **Katalog Tema (`#katalog`)**:
  - Menghapus label nama font CSS (`defaultFont`) dari kartu tema publik dan menyederhanakan aksi kartu menjadi **Lihat Demo** dan **Pesan Tema Ini**.
- **Bagian Fitur (`#keunggulan`)**:
  - Mengubah daftar bernomor `01.`–`04.` beserta klaim *"menghemat 3 jam"* menjadi tata letak grid **2×2** dengan empat kartu manfaat yang ringkas.
- **Paket Harga, FAQ & Footer**:
  - Menyederhanakan teks menjadi lebih langsung (*"Harga jelas, bayar sekali per acara"*, *"Chat WhatsApp"*, *"Masuk Akun"*).
  - Menghilangkan pengulangan slogan di bagian footer.

### 2. Halaman Masuk — `src/pages/LoginPage.tsx`
- Menghapus elemen dekoratif `FLOATING_PETALS` dan `FIREFLY_GLOWS` di atas foto ilustrasi.
- Mengubah judul dan subjudul menjadi lebih ringkas:
  - Kolom kiri: *"Atur isi undangan, daftar tamu, dan rekap kehadiran dari satu tempat."*
  - Kolom kanan: **Masuk ke Akun** dengan keterangan *"Gunakan email dan kata sandi yang sudah didaftarkan."*

### 3. Seed & Normalisasi Database — `src/db/seed.ts`
- Memperbarui teks default `heroData` dan `seoDescription`.
- Menambahkan pembaruan idempoten pada `normalizeLegacyPlanTiers()` agar data `site_settings` yang masih menggunakan teks default lama (`Undangan pernikahan digital yang tenang, hangat, dan berkesan.`) otomatis diperbarui tanpa menimpa perubahan manual admin.

---

## Verifikasi

- `npm run lint` (`tsc --noEmit`) lulus tanpa error (`exit code 0`).
- Verifikasi browser pada `http://localhost:3000/` dan `http://localhost:3000/login` berjalan normal (`HTTP 200`, `0` console/page error); kontrol geser pratinjau HP, filter kategori katalog, dan akordeon FAQ berfungsi dengan baik.
