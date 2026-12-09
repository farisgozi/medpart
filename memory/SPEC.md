# Medpart — living spec

Indonesian-language (id-ID, Asia/Jakarta) campus event & media-partner platform, built from the user's
activity / sequence / class diagrams (`project-medpart.7z`) and a mobile UI reference. Mobile: bottom tabs;
desktop: left sidebar (`components/layout/AppShell.tsx`).

## Roles & auth
- Emergent-managed Clerk, **email + password** (`/sign-in`, `/sign-up`). Backend verifies the Clerk session
  (`clerk_auth.py`), `lib/authz.py` maps it to an app user in `db.users` with a role.
- Roles: `mahasiswa` (default on sign-up), `panitia` (Panitia Event, granted by admin via role request),
  `admin` (Admin Sistem). Emails listed in `ADMIN_EMAIL` (backend/.env, = admin@medpart.com) become admin on first sign-in.
- Server-side guards: `require_role(...)`, `require_organizer` (panitia+admin, panitia scoped to own `panitia` org),
  `require_panitia_only`. Last admin cannot be demoted (409).
- Test accounts: see `memory/test_credentials.md`.

## Use cases (UC) → screens
| UC | Actor | Flow | Frontend | API |
|---|---|---|---|---|
| 01 Lihat kalender & cari event | all (guest too) | month calendar + search/category | `/kalender`, `/event/:id` | GET /events, /events/{id}, /kategori |
| 02 Daftar event | mahasiswa | register (quota check) → e-ticket with QR | `/event/:id`, `/tiket/:id` | POST /events/{id}/daftar, GET /pendaftaran/{id} |
| 03 Simpan event (bookmark) | mahasiswa | toggle save | `/tersimpan` | POST/DELETE /events/{id}/bookmark, GET /bookmarks |
| 04 Atur pengingat | mahasiswa | set minutes-before; cron emails + in-app notif | `/event/:id` | PUT/DELETE /events/{id}/pengingat, POST /cron/pengingat |
| 05 Check-in / 06 Check-out (absensi) | mahasiswa | scan panitia QR (camera or code) inside time window | `/absensi` | POST /kehadiran/scan |
| 07 Ajukan event | panitia | proposal form → pending admin approval | `/panitia/pengajuan` | POST/GET /panitia/pengajuan |
| 08 Kelola event + QR | panitia/admin | edit info, participants, check-in/out QR (fullscreen) | `/panitia/event`, `/panitia/event/:id` | GET/PUT /panitia/events/{id}, /qr, /peserta |
| 09 Tangani kendala kehadiran | panitia | manual mark hadir / tidak hadir with reason | `/panitia/event/:id` (Peserta tab) | POST /panitia/events/{id}/peserta/{pid}/penanganan |
| 10 Siapkan e-sertifikat | panitia | draft text, template (PNG/JPG/PDF), signature upload, PDF preview | `/panitia/sertifikat` | PUT draft, POST template/ttd, GET preview |
| 14 Kirim e-sertifikat | panitia | generate PDF per attendee (hadir), email + store | `/panitia/sertifikat` | POST /panitia/events/{id}/sertifikat/kirim |
| — Lihat sertifikat saya / verifikasi | mahasiswa / public | download PDF; public verify by code | `/sertifikat`, `/verifikasi/:kode` | GET /sertifikat/saya, /sertifikat/{id}/pdf, /verifikasi/{kode} |
| 11–13 Review / setujui / tolak pengajuan | admin | approve → event published; reject with reason | `/admin/pengajuan`, `/admin/pengajuan/:id` | GET/POST /admin/pengajuan… |
| 15 Kelola role | admin | approve/reject panitia role requests; change any user's role | `/admin/role`, `/admin/users` | /admin/role-requests…, GET /users, PATCH /users/{id}/role |
| 16 Rekapitulasi | admin | stats by period/category, chart, CSV download | `/admin/rekap` | GET /admin/rekap |
| Profil / minta role panitia / notifikasi | all | edit profile, request panitia role, bell | `/profil`, header bell | /me, /me/profil, /me/role-request, /notifikasi |

## Data (MongoDB collections)
users, panitia (organizer orgs), kategori, events, pengajuan (proposals), pendaftaran (registrations, ticket code),
kehadiran (check-in/out + penanganan), bookmarks, pengingat (reminders), notifikasi, role_requests,
draft_sertifikat, sertifikat (issued, verify code), files (object-storage metadata), cron_runs.
Seed: `python backend/seed.py` (idempotent; `--reset` only removes docs flagged `seed: true`).

## Integrations
- Email: Emergent managed (Resend) — certificate emails (PDF attached/linked) and event reminders. `emailer.py`, `email_guard.py`.
- Object storage: Emergent Object Storage — certificate templates, signatures, generated PDFs. `storage.py`.
- Cron: `.emergent/crons.yml` → POST /api/cron/pengingat every 15 min (bearer `WEBHOOK_CRON_SECRET`).
