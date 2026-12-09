# Medpart

Sistem media partner & event kampus berbahasa Indonesia. Mahasiswa menemukan dan mendaftar event,
absen dengan QR, lalu menerima e-sertifikat. Panitia mengajukan & mengelola event. Admin menyetujui
event, mengelola role, dan melihat rekapitulasi.

- **Backend:** FastAPI + Pydantic v2 + Vercel Postgres (JSON), Python 3.11
- **Frontend:** React 19 + TypeScript + Vite + Tailwind CSS v4 + shadcn/ui + TanStack Query
- **Login:** mandiri (email/NIM + password, sesi JWT di cookie) — tanpa Clerk atau Emergent

Spesifikasi lengkap (use case, alur, koleksi data) ada di [`memory/SPEC.md`](memory/SPEC.md).
Pola arsitektur (router `/api`, lapisan fetch bertipe, dll.) ada di [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Fitur per peran

| Peran | Fitur |
|---|---|
| Mahasiswa | Kalender & pencarian event, daftar event (tiket digital + QR), simpan event, pengingat, check-in/check-out QR, e-sertifikat & verifikasi publik |
| Panitia Event | Pengajuan event, kelola event & peserta, layar QR absensi, tangani kendala kehadiran, desain & kirim e-sertifikat |
| Admin Sistem | Persetujuan event, permintaan role panitia, kelola pengguna, rekapitulasi (grafik + unduh CSV) |

## Struktur

```
backend/
  server.py            # app FastAPI; semua route di bawah /api
  routers/             # me, events, attendance, panitia, certificates, admin, cron
  models/              # model Pydantic (dipasangkan dengan frontend/src/lib/types.ts)
  lib/                 # db, authz (role), services, dates, pdf_cert
  session_auth.py      # hash password, JWT, cookie sesi
  routers/auth.py      # login, daftar, logout
  emailer.py, storage.py  # email & penyimpanan berkas (lihat "Integrasi")
  seed.py              # data contoh
frontend/
  src/pages/           # halaman mahasiswa, panitia/, admin/
  src/components/      # layout (sidebar desktop + tab bawah mobile), komponen bersama
  src/lib/api.ts       # semua panggilan ke /api lewat sini
docs/cron-pengingat.example.sh  # contoh cron pengingat (self-hosted)
```

## Menjalankan di lokal

Prasyarat: Python 3.11, Node.js 20+ (npm/yarn), **Vercel Postgres** (`POSTGRES_URL` dari dashboard Vercel atau `vercel env pull`).

### 1. Backend

```bash
cd backend
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env      # lalu isi nilainya (lihat di bawah)
python seed.py            # opsional: kategori, event, dan pengajuan contoh
uvicorn server:app --reload --port 8001
```

### 2. Frontend

```bash
cd frontend
yarn install
yarn dev                  # http://localhost:3000, /api diteruskan ke http://localhost:8001
```

Pemeriksaan tipe: `yarn typecheck`. Lint: `yarn lint`.

### 3. Auth & akun demo (per role)

1. Di `backend/.env`, set `AUTH_SECRET` (string acak ≥16 karakter). Password demo default: `MedpartTesting26!` (`TEST_ACCOUNT_PASSWORD`).
2. Buat tiga akun demo di MongoDB (password di-hash bcrypt):

```bash
cd backend
source .venv/bin/activate
python scripts/test_auth.py setup
python seed.py          # data event contoh (opsional: python seed.py --reset)
```

3. Jalankan frontend (`yarn dev`) dan masuk di http://localhost:3000/sign-in.

| Peran | Email | NIM (bisa dipakai sebagai login) |
|--------|-------|----------------------------------|
| **Admin Sistem** | `admin@demo.medpart.test` | — |
| **Panitia Event** | `panitia@demo.medpart.test` | `418250100777` |
| **Mahasiswa** | `mahasiswa@demo.medpart.test` | `418250100123` |

Password untuk ketiganya: **`MedpartTesting26!`** (default; bisa diganti lewat `TEST_ACCOUNT_PASSWORD` saat menjalankan skrip setup).

Pendaftaran mandiri (`/sign-up`) membuat akun **mahasiswa**. Naik ke panitia lewat UC-15 (Profil → ajukan role, disetujui admin). Tidak ada integrasi pihak ketiga untuk login.

## Deploy ke Vercel (`medpart.yisoji.com`)

Frontend + API **satu project Vercel** (lihat [`vercel.json`](vercel.json) dan panduan lengkap [`docs/DEPLOY-VERCEL.md`](docs/DEPLOY-VERCEL.md)).

Ringkas:

1. Di Vercel: **Storage → Postgres** (connect ke project) — `POSTGRES_URL` terisi otomatis.
2. Set `AUTH_SECRET`, `APP_URL=https://medpart.yisoji.com`, `CORS_ORIGINS=https://medpart.yisoji.com`, `CRON_SECRET`.
3. Hubungkan domain **medpart.yisoji.com** (CNAME ke Vercel).
4. Jalankan `test_auth.py setup` + `seed.py` sekali dengan `POSTGRES_URL` production.

Data & upload file ada di **Postgres Vercel** (koleksi JSON + tabel `file_blobs`).

## Hosting mandiri (tanpa Emergent)

Perubahan di repo ini sudah memutus ketergantungan default ke Emergent:

| Fitur | Perilaku self-hosted |
|--------|----------------------|
| **Email** | `EMAIL_MODE=log` (default): isi email dicatat di log backend, tidak error 503. Untuk SMTP sungguhan: `EMAIL_MODE=smtp` + variabel `SMTP_*`. Legacy Emergent hanya jika `EMERGENT_EMAIL_KEY` diisi. |
| **Berkas** | Tanpa `EMERGENT_STORAGE_KEY`, file disimpan di `LOCAL_STORAGE_DIR` (default `backend/data/objects/`). |
| **Frontend** | Plugin Vite Emergent dihapus; tidak perlu `DISABLE_EMERGENT_OVERLAY`. |
| **Pengingat cron** | Gunakan [`docs/cron-pengingat.example.sh`](docs/cron-pengingat.example.sh) atau cron sendiri ke `POST /api/cron/pengingat` dengan header `Authorization: Bearer $WEBHOOK_CRON_SECRET`. |

## Variabel lingkungan (`backend/.env`)

Lihat [`backend/.env.example`](backend/.env.example). Jangan pernah meng-commit file `.env`; file ini sudah ada di `.gitignore`.
