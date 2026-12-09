# Cron pengingat di plan Hobby Vercel

Plan **Hobby** hanya mengizinkan cron **maksimal sekali sehari**. Untuk pengingat tiap 15 menit, pilih salah satu:

1. **Upgrade ke Pro** — lalu tambahkan lagi di `vercel.json`:

```json
"crons": [{ "path": "/api/cron/pengingat", "schedule": "*/15 * * * *" }]
```

2. **Cron harian** (cukup untuk demo): `0 2 * * *` sekali sehari jam 02:00 UTC.

3. **Manual / eksternal**: `curl -H "Authorization: Bearer $CRON_SECRET" -H "x-vercel-cron: 1" https://<domain>/api/cron/pengingat`

Tanpa cron, pengingat di app tetap tersimpan; hanya email/log otomatis yang tidak jalan terjadwal.