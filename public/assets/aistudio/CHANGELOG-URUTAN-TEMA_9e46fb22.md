# Perubahan Fitur Pengaturan Posisi / Urutan Tema

Dokumentasi ringkas perubahan untuk mendukung pengeditan posisi/urutan tampilan template desain pada **Admin Console → Manajemen Tema**, **Landing Page**, dan **Dasbor Klien**.

---

## Ringkasan Perubahan

### 1. Frontend — `src/pages/AdminDashboard.tsx`
- Menambahkan badge indikator **`Posisi #1`, `#2`, ...** di sudut kanan atas thumbnail setiap kartu tema pada halaman **Manajemen Tema**.
- Menambahkan tombol panah **↑ (`ArrowUp`)** dan **↓ (`ArrowDown`)** pada footer setiap kartu tema melalui handler `handleMoveTheme(index, direction)` untuk menggeser urutan tema secara langsung tanpa harus membuka modal edit.
- Input angka **Posisi / Urutan Tampilan Web (`sortOrder`)** di dalam modal **Edit Tema** tetap tersedia untuk pengaturan angka manual.

### 2. Backend — `server.ts`
- Menambahkan endpoint **`PUT /api/admin/themes/reorder`** (dilindungi `requireAuth` dan `requireAdmin`) yang menerima `{ orderedIds: string[] }` dan memperbarui kolom `sort_order` secara berurutan (`1..N`) di dalam transaksi database (`db.transaction`).
- Memperbarui query pengambilan tema di **`GET /api/client/invitation`** agar mengurutkan berdasarkan `asc(themes.sortOrder), asc(themes.createdAt)`, konsisten dengan `GET /api/public/landing` dan `GET /api/admin/themes`.

### 3. Skema Database — `supabase/schema.sql`
- Menambahkan kolom `sort_order integer NOT NULL DEFAULT 0` pada definisi tabel `public.themes`.
- Menambahkan `ALTER TABLE public.themes ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0;` dan index `idx_themes_sort_order` pada `(sort_order ASC, created_at ASC)`.

---

## SQL untuk Supabase SQL Editor

Jalankan skrip berikut di **Supabase SQL Editor** apabila ingin memastikan kolom, index, dan urutan awal sudah rapi di database:

```sql
-- 1. Pastikan kolom sort_order dan index tersedia di tabel themes
ALTER TABLE public.themes
  ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_themes_sort_order
  ON public.themes(sort_order ASC, created_at ASC);

-- 2. (Opsional) Beri nomor urut awal 1, 2, 3... sesuai urutan saat ini
WITH ordered AS (
  SELECT id, ROW_NUMBER() OVER (ORDER BY sort_order ASC, created_at ASC) AS new_pos
  FROM public.themes
)
UPDATE public.themes t
SET sort_order = ordered.new_pos
FROM ordered
WHERE t.id = ordered.id;
```

---

## Verifikasi

- `npm run lint` (`tsc --noEmit`) berjalan dengan hasil lulus (exit code `0`).
- Dev server `npm run dev` berjalan di `http://localhost:3000` dengan koneksi database Supabase.
