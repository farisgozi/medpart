# Deploy Medpart ke Vercel (`medpart.yisoji.com`)

Semua yang kamu bayar/kelola lewat **satu dashboard Vercel**: UI, API Python, **Postgres**, cron, dan domain. Tidak ada MongoDB Atlas atau Clerk.

## Arsitektur

| Komponen | Di Vercel |
|----------|-----------|
| React (Vite) | Static + SPA |
| FastAPI | `api/index.py` (serverless) |
| Data aplikasi | **Vercel Postgres** — dokumen JSON per koleksi (users, events, …) |
| Upload (template/TTD/PDF) | Tabel `file_blobs` di Postgres yang sama |
| Login | JWT + cookie (tanpa pihak ketiga) |
| Pengingat event | Cron di `vercel.json` |

## 1. Buat Postgres (Neon) di project Vercel

1. Buka [Storage project medpart](https://vercel.com/dashboard) → project **medpart-upstream** → **Storage** → **Create** → **Neon (Postgres)** → **Connect**.
2. CLI `vercel install neon` di akun ini meminta provisioning lewat **Web UI** — selesaikan langkah di dashboard, lalu **Redeploy** (`vercel deploy --prod`).

Vercel mengisi env otomatis (`POSTGRES_URL` / `DATABASE_URL`). Tanpa ini, UI sudah tampil tetapi login/API data gagal.

## 2. Environment variables (Production)

| Variabel | Nilai |
|----------|--------|
| `AUTH_SECRET` | String acak ≥32 karakter |
| `APP_URL` | `https://medpart.yisoji.com` |
| `CORS_ORIGINS` | `https://medpart.yisoji.com` |
| `MEDPART_ENV` | `production` |
| `CRON_SECRET` | String acak panjang |
| `WEBHOOK_CRON_SECRET` | Sama dengan `CRON_SECRET` |
| `EMAIL_MODE` | `log` (default, tanpa SMTP luar) |

`POSTGRES_URL` dari storage — jangan dihapus.

## 3. Domain

Di Vercel: **medpart.yisoji.com**

DNS di yisoji.com:

```
CNAME  medpart  →  cname.vercel-dns.com
```

## 4. Deploy & cek

- `https://medpart.yisoji.com/api/` → JSON welcome  
- `https://medpart.yisoji.com/sign-in` → login  

Tabel `documents` dan `file_blobs` dibuat otomatis saat cold start (fungsi `ensure_indexes`).

## 5. Akun demo (sekali, dari laptop)

Pakai `POSTGRES_URL` yang sama dengan production (copy dari Vercel → Settings → Environment Variables):

```bash
cd backend
pip install -r requirements.txt
export POSTGRES_URL='postgres://...'
export TEST_ACCOUNT_PASSWORD='MedpartTesting26!'
python scripts/test_auth.py setup
python seed.py
```

Password semua akun demo: **`MedpartTesting26!`**

| Peran | Email |
|--------|--------|
| Admin | `admin@demo.medpart.test` |
| Panitia | `panitia@demo.medpart.test` |
| Mahasiswa | `mahasiswa@demo.medpart.test` |

## 6. Pengembangan lokal

Opsi A — sama seperti production:

```bash
vercel link
vercel env pull .env.local
# salin ke backend/.env + jalankan uvicorn + npm run dev
```

Opsi B — Postgres dev di Vercel Storage (branch preview).

Tanpa `POSTGRES_URL`, backend menolak start dengan pesan jelas.

## Email & SMTP

Default **`EMAIL_MODE=log`** — tidak perlu layanan email. Kalau nanti pakai SMTP sendiri, itu satu-satunya integrasi opsional di luar Vercel.