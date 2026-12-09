# Medpart

Sistem media partner & event kampus berbahasa Indonesia. Mahasiswa menemukan dan mendaftar event,
absen dengan QR, lalu menerima e-sertifikat. Panitia mengajukan & mengelola event. Admin menyetujui
event, mengelola role, dan melihat rekapitulasi.

- **Backend:** FastAPI + Pydantic v2 + Motor (MongoDB), Python 3.11
- **Frontend:** React 19 + TypeScript + Vite + Tailwind CSS v4 + shadcn/ui + TanStack Query
- **Login:** Clerk (email + password)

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
  clerk_auth.py        # verifikasi sesi Clerk
  emailer.py, storage.py  # email & penyimpanan berkas (lihat "Integrasi")
  seed.py              # data contoh
frontend/
  src/pages/           # halaman mahasiswa, panitia/, admin/
  src/components/      # layout (sidebar desktop + tab bawah mobile), komponen bersama
  src/lib/api.ts       # semua panggilan ke /api lewat sini
.emergent/crons.yml    # jadwal pengingat (khusus platform Emergent)
```

## Menjalankan di lokal

Prasyarat: Python 3.11, Node.js 20+ dengan yarn, MongoDB (lokal atau Atlas), dan akun [Clerk](https://clerk.com) gratis.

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

### 3. Login

1. Buat aplikasi di dashboard Clerk dan aktifkan **Email + Password**.
2. Salin *Publishable key* (`pk_test_...`) dan *Secret key* (`sk_test_...`) ke `backend/.env`.
   Frontend mengambil publishable key dari `GET /api/clerk/config`, jadi frontend tidak butuh `.env`.
3. Daftar dengan email yang tercantum di `ADMIN_EMAIL` untuk menjadi Admin Sistem. Akun lain otomatis
   menjadi Mahasiswa dan bisa mengajukan role Panitia dari halaman Profil.

## Integrasi (perlu penyesuaian di luar Emergent)

| Fitur | Saat ini | Untuk lokal / hosting sendiri |
|---|---|---|
| Email sertifikat & pengingat | `backend/emailer.py` memakai Emergent managed email (`EMERGENT_EMAIL_KEY`) | Ganti isi fungsi kirim dengan akun Resend/SMTP Anda sendiri. Tanpa kunci, pengiriman email gagal dengan error 503 "Email is not configured yet". |
| Berkas (template, tanda tangan, PDF) | `backend/storage.py` memakai Emergent Object Storage (`EMERGENT_STORAGE_KEY`) | Ganti dengan S3 / Cloudinary / disk lokal dengan fungsi yang sama. |
| Pengingat otomatis | `.emergent/crons.yml` memanggil `POST /api/cron/pengingat` tiap 15 menit | Pasang cron sendiri, misalnya: `curl -X POST -H "Authorization: Bearer $WEBHOOK_CRON_SECRET" http://localhost:8001/api/cron/pengingat` |

## Variabel lingkungan (`backend/.env`)

Lihat [`backend/.env.example`](backend/.env.example). Jangan pernah meng-commit file `.env`; file ini sudah ada di `.gitignore`.
