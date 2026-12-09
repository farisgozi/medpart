"""Idempotent demo data for Medpart. Run: cd /app/backend && python seed.py [--reset]

Seeded docs carry `seed: True`. --reset removes only seeded docs and re-creates them (dates are relative to now),
keeping anything real users created. Seeded participants use @demo.medpart.test addresses (never emailed)."""

import asyncio
import random
import sys
from datetime import datetime, timedelta

from lib.db import db, ensure_indexes
from lib.util import TZ, acronym, iso_local, iso_utc, now_utc, random_code

SEED_COLLECTIONS = ["kategori", "panitia", "pengajuan", "events", "pendaftaran", "kehadiran", "sertifikat",
                    "draft_sertifikat", "role_requests", "users"]

KATEGORI = [
    ("kat-seminar", "Seminar", "Pemaparan materi oleh narasumber ahli"),
    ("kat-workshop", "Workshop", "Pelatihan praktik langsung"),
    ("kat-lomba", "Lomba", "Kompetisi antar mahasiswa"),
    ("kat-webinar", "Webinar", "Seminar daring"),
    ("kat-talkshow", "Talkshow", "Diskusi interaktif bersama tokoh"),
]

PANITIA = [
    ("pan-bem", "seed-bem", "BEM Universitas", "bem@kampus.ac.id · 0812-3456-7890"),
    ("pan-hima", "seed-hima", "HIMA Informatika", "hima.if@kampus.ac.id · 0813-2222-1111"),
]

FIRST = ["Andi", "Budi", "Citra", "Dewi", "Eka", "Fajar", "Gita", "Hana", "Indra", "Joko", "Kirana", "Lukman", "Maya",
         "Nadia", "Oki", "Putri", "Raka", "Sari", "Tegar", "Umi", "Vina", "Wahyu", "Yoga", "Zahra", "Rani", "Bayu",
         "Dimas", "Laras", "Arif", "Nisa"]
LAST = ["Pratama", "Saputra", "Lestari", "Wijaya", "Kusuma", "Hidayat", "Santoso", "Permata", "Nugroho", "Rahma",
        "Siregar", "Utami", "Gunawan", "Halim", "Purnama"]
PRODI = ["Teknik Informatika", "Sistem Informasi", "Manajemen", "Akuntansi", "Ilmu Komunikasi", "Desain Komunikasi Visual"]

DESKRIPSI = {
    "Seminar Karier Digital": "Berbagi pengalaman menyiapkan karier di bidang digital bersama praktisi industri teknologi.",
    "Workshop Desain UI": "Praktik merancang antarmuka aplikasi dari wireframe hingga prototipe interaktif.",
    "Webinar Keamanan Siber": "Mengenal ancaman siber terkini dan cara melindungi data pribadi di dunia digital.",
    "Lomba Inovasi Mahasiswa": "Kompetisi ide inovatif mahasiswa untuk solusi permasalahan sosial di sekitar kampus.",
    "Talkshow Kewirausahaan Muda": "Diskusi bersama founder startup lokal tentang memulai usaha sejak kuliah.",
    "Pelatihan Public Speaking": "Latihan berbicara di depan umum dengan percaya diri bersama coach profesional.",
    "Seminar Riset AI": "Tren riset kecerdasan buatan dan peluang publikasi bagi mahasiswa.",
    "Workshop Fotografi Dasar": "Belajar teknik dasar fotografi dan komposisi menggunakan kamera ponsel.",
    "Webinar Beasiswa Luar Negeri": "Tips dan strategi mendapatkan beasiswa studi lanjut ke luar negeri.",
    "Hackathon Kampus 2026": "Maraton membangun prototipe aplikasi selama 24 jam dalam tim tiga orang.",
    "Seminar Literasi Keuangan": "Mengelola keuangan pribadi mahasiswa: menabung, investasi, dan menghindari pinjol.",
    "Konser Amal Kampus": "Konser musik mahasiswa untuk penggalangan dana korban bencana.",
}


def _at(day: datetime, hour: int, minute: int = 0) -> datetime:
    return day.replace(hour=hour, minute=minute, second=0, microsecond=0)


def _windows(start: datetime, end: datetime) -> dict:
    return {"checkin_mulai": iso_local(start - timedelta(minutes=15)), "checkin_selesai": iso_local(start + timedelta(minutes=15)),
            "checkout_mulai": iso_local(end), "checkout_selesai": iso_local(end + timedelta(minutes=15))}


def _event_fields(name, kat, start, end, lokasi, gedung, lantai, ruang, kuota, windows=None):
    return {"nama_event": name, "id_kategori": kat, "deskripsi": DESKRIPSI[name], "tanggal_mulai": iso_local(start),
            "tanggal_selesai": iso_local(end), "lokasi_kampus": lokasi, "gedung": gedung, "lantai": lantai,
            "nama_ruangan": ruang, "kuota": kuota, **(windows or _windows(start, end))}


def _students(n: int, rng: random.Random) -> list[dict]:
    out, used = [], set()
    while len(out) < n:
        nama = f"{rng.choice(FIRST)} {rng.choice(LAST)}"
        nim = f"41825{rng.randint(10000, 99999)}"
        if nim in used:
            continue
        used.add(nim)
        slug = nama.lower().replace(" ", ".") + nim[-3:]
        out.append({"nama": nama, "nim": nim, "email": f"{slug}@demo.medpart.test", "program_studi": rng.choice(PRODI),
                    "no_hp": f"08{rng.randint(1100000000, 9899999999)}"})
    return out


async def seed(reset: bool) -> None:
    if reset:
        for c in SEED_COLLECTIONS:
            await db[c].delete_many({"seed": True})
    elif await db.events.find_one({"seed": True}):
        print("Seed data already present (use --reset to regenerate).")
        return
    await ensure_indexes()
    rng = random.Random(2026)
    now = now_utc().astimezone(TZ)
    today = now.replace(hour=0, minute=0, second=0, microsecond=0)

    for kid, nama, desk in KATEGORI:
        await db.kategori.update_one(
            {"id": kid},
            {"$set": {"id": kid, "nama_kategori": nama, "deskripsi": desk, "seed": True}},
            upsert=True,
        )
    for pid, uid, org, kontak in PANITIA:
        await db.panitia.update_one(
            {"id": pid},
            {
                "$set": {"id": pid, "nama_organisasi": org, "kontak": kontak, "seed": True},
                "$setOnInsert": {"user_id": uid, "created_at": iso_utc()},
            },
            upsert=True,
        )
    panitia = {p["id"]: p async for p in db.panitia.find({}, {"_id": 0})}

    # Live event: started an hour ago, check-in and check-out windows are open right now (demo of UC-04..06).
    live_start = (now - timedelta(minutes=60)).replace(second=0, microsecond=0)
    live_start = live_start.replace(minute=(live_start.minute // 15) * 15)
    live_end = live_start + timedelta(hours=4)
    live_windows = {"checkin_mulai": iso_local(live_start - timedelta(minutes=15)), "checkin_selesai": iso_local(live_end - timedelta(minutes=30)),
                    "checkout_mulai": iso_local(live_start + timedelta(minutes=30)), "checkout_selesai": iso_local(live_end + timedelta(minutes=30))}
    d = lambda days: today + timedelta(days=days)  # noqa: E731
    events = [
        # id, panitia, fields, registrations, (check_in_only, hadir)
        ("seed-evt-skd", "pan-bem", _event_fields("Seminar Karier Digital", "kat-seminar", live_start, live_end, "Kampus Meruya", "Gedung A", "3", "Ruang 301", 100, live_windows), 62, (0, 0)),
        ("seed-evt-wdu", "pan-hima", _event_fields("Workshop Desain UI", "kat-workshop", _at(d(1), 13), _at(d(1), 16), "Kampus Meruya", "Gedung B", "2", "Lab Komputer 2", 30), 30, (0, 0)),
        ("seed-evt-wks", "pan-hima", _event_fields("Webinar Keamanan Siber", "kat-webinar", _at(d(3), 19), _at(d(3), 21), "Daring (Zoom)", "-", "-", "Ruang Virtual", 300), 120, (0, 0)),
        ("seed-evt-lim", "pan-bem", _event_fields("Lomba Inovasi Mahasiswa", "kat-lomba", _at(d(10), 8), _at(d(10), 15), "Kampus Kranggan", "Gedung Serbaguna", "1", "Aula Utama", 200), 45, (0, 0)),
        ("seed-evt-tkm", "pan-bem", _event_fields("Talkshow Kewirausahaan Muda", "kat-talkshow", _at(d(14), 9), _at(d(14), 12), "Kampus Meruya", "Gedung A", "5", "Auditorium", 150), 12, (0, 0)),
        ("seed-evt-pps", "pan-bem", _event_fields("Pelatihan Public Speaking", "kat-workshop", _at(d(-20), 9), _at(d(-20), 12), "Kampus Meruya", "Gedung C", "4", "Ruang 402", 80), 70, (6, 58)),
        ("seed-evt-wbl", "pan-bem", _event_fields("Webinar Beasiswa Luar Negeri", "kat-webinar", _at(d(-30), 19), _at(d(-30), 21), "Daring (Zoom)", "-", "-", "Ruang Virtual", 500), 260, (22, 190)),
        ("seed-evt-sra", "pan-hima", _event_fields("Seminar Riset AI", "kat-seminar", _at(d(-45), 9), _at(d(-45), 12), "Kampus Meruya", "Gedung A", "3", "Ruang 301", 120), 104, (10, 81)),
        ("seed-evt-wfd", "pan-hima", _event_fields("Workshop Fotografi Dasar", "kat-workshop", _at(d(-70), 13), _at(d(-70), 16), "Kampus Kranggan", "Gedung D", "1", "Studio Kreatif", 40), 38, (3, 30)),
    ]
    for eid, pid, fields, n_reg, (n_ci, n_hadir) in events:
        p = panitia[pid]
        start = datetime.fromisoformat(fields["tanggal_mulai"])
        await db.pengajuan.update_one({"id": f"peng-{eid}"}, {"$set": {
            "id_panitia": pid, "nama_organisasi": p["nama_organisasi"], "kontak_panitia": p["kontak"],
            "nama_event_diajukan": fields["nama_event"], **{k: v for k, v in fields.items() if k != "nama_event"},
            "status": "disetujui", "ditinjau": True, "status_persetujuan": iso_utc(start - timedelta(days=14)),
            "status_penolakan": None, "alasan_penolakan": None, "id_event": eid,
            "created_at": iso_utc(start - timedelta(days=16)), "seed": True}}, upsert=True)
        existing = await db.events.find_one({"id": eid}, {"_id": 0, "checkin_kode": 1, "checkout_kode": 1})
        await db.events.update_one({"id": eid}, {"$set": {
            "id_pengajuan": f"peng-{eid}", "id_panitia": pid, "nama_organisasi": p["nama_organisasi"], **fields,
            "checkin_kode": (existing or {}).get("checkin_kode") or random_code(6),
            "checkout_kode": (existing or {}).get("checkout_kode") or random_code(6),
            "created_at": iso_utc(start - timedelta(days=14)), "seed": True}}, upsert=True)
        acr = acronym(fields["nama_event"])
        real = await db.pendaftaran.count_documents({"id_event": eid, "seed": {"$ne": True}})
        students = _students(n_reg, rng)
        order = list(range(n_reg))
        rng.shuffle(order)
        hadir_idx, ci_idx = set(order[:n_hadir]), set(order[n_hadir:n_hadir + n_ci])
        for i, s in enumerate(students):
            rid = f"seed-reg-{eid}-{i:04d}"
            daftar = start - timedelta(days=rng.randint(2, 12), minutes=rng.randint(0, 600))
            await db.pendaftaran.insert_one({"id": rid, "id_event": eid, "id_mahasiswa": f"seed-mhs-{s['nim']}", **s,
                                             "kode_tiket": f"MP-{acr}-{real + i + 1:04d}", "tanggal_daftar": iso_utc(daftar), "seed": True})
            ci = co = None
            status = "belum"
            if i in hadir_idx or i in ci_idx:
                ci = iso_utc(start - timedelta(minutes=rng.randint(-10, 14)))
                status = "check_in"
            if i in hadir_idx:
                co = iso_utc(datetime.fromisoformat(fields["tanggal_selesai"]) + timedelta(minutes=rng.randint(0, 14)))
                status = "hadir"
            await db.kehadiran.insert_one({"id": f"seed-hdr-{eid}-{i:04d}", "id_pendaftaran": rid, "id_event": eid,
                                           "id_mahasiswa": f"seed-mhs-{s['nim']}", "waktu_check_in": ci, "waktu_check_out": co,
                                           "status_hadir": status, "penanganan": [], "seed": True})
            if status == "hadir" and eid in ("seed-evt-pps", "seed-evt-sra"):
                await db.sertifikat.insert_one({
                    "id": f"seed-crt-{eid}-{i:04d}", "id_pendaftaran": rid, "id_draft": f"seed-drf-{eid}", "id_event": eid,
                    "id_mahasiswa": f"seed-mhs-{s['nim']}", "nama_peserta": s["nama"], "email": s["email"],
                    "no_unik": f"MP/{start.year}/{acr}/{real + i + 1:04d}", "qr_verifikasi": random_code(10),
                    "tanggal_terbit": iso_utc(start + timedelta(days=2)), "status_pengiriman": "terkirim",
                    "email_terkirim": True, "seed": True})
        await db.events.update_one({"id": eid}, {"$set": {"terdaftar": real + n_reg}})
        if eid in ("seed-evt-pps", "seed-evt-sra"):
            await db.draft_sertifikat.update_one({"id_event": eid}, {"$set": {
                "id": f"seed-drf-{eid}", "judul_sertifikat": "E-Sertifikat", "isi_sertifikat": "atas kehadirannya sebagai peserta",
                "tanda_tangan": "Rina Kartika", "jabatan": f"Ketua {p['nama_organisasi']}", "desain_template": None,
                "template_nama": None, "template_tipe": None, "ttd_gambar": None, "updated_at": iso_utc(start + timedelta(days=1)),
                "created_at": iso_utc(start + timedelta(days=1)), "seed": True}}, upsert=True)

    # Proposals waiting for the admin (UC-11..13) and one rejected example.
    proposals = [
        ("seed-peng-hack", "pan-hima", _event_fields("Hackathon Kampus 2026", "kat-lomba", _at(d(25), 8), _at(d(26), 8), "Kampus Meruya", "Gedung B", "2", "Lab Komputer 1-3", 90), "menunggu", None),
        ("seed-peng-slk", "pan-bem", _event_fields("Seminar Literasi Keuangan", "kat-seminar", _at(d(18), 9), _at(d(18), 12), "Kampus Kranggan", "Gedung Serbaguna", "1", "Aula Utama", 250), "menunggu", None),
        ("seed-peng-kak", "pan-bem", _event_fields("Konser Amal Kampus", "kat-talkshow", _at(d(30), 18), _at(d(30), 22), "Kampus Meruya", "Lapangan", "-", "Lapangan Utama", 1000), "ditolak", "Lokasi belum mendapat izin penggunaan dari pihak kampus."),
    ]
    for pid_, pan, fields, status, alasan in proposals:
        p = panitia[pan]
        await db.pengajuan.update_one({"id": pid_}, {"$set": {
            "id_panitia": pan, "nama_organisasi": p["nama_organisasi"], "kontak_panitia": p["kontak"],
            "nama_event_diajukan": fields["nama_event"], **{k: v for k, v in fields.items() if k != "nama_event"},
            "status": status, "ditinjau": status != "menunggu", "status_persetujuan": None,
            "status_penolakan": iso_utc(now - timedelta(days=1)) if status == "ditolak" else None,
            "alasan_penolakan": alasan, "id_event": None, "created_at": iso_utc(now - timedelta(days=2, hours=rng.randint(0, 20))),
            "seed": True}}, upsert=True)

    # A student asking to become panitia (UC-15).
    await db.users.update_one({"user_id": "seed-user-rizky"}, {"$set": {
        "role": "mahasiswa", "env": "preview", "email": "rizky.pratama@demo.medpart.test", "nama": "Rizky Pratama",
        "nim": "418250199001", "program_studi": "Ilmu Komunikasi", "created_at": iso_utc(now - timedelta(days=40)), "seed": True}},
        upsert=True)
    await db.role_requests.update_one({"id": "seed-role-rizky"}, {"$set": {
        "user_id": "seed-user-rizky", "nama": "Rizky Pratama", "email": "rizky.pratama@demo.medpart.test", "nim": "418250199001",
        "requested_role": "panitia", "nama_organisasi": "UKM Fotografi", "kontak": "ukm.foto@kampus.ac.id · 0857-1234-5678",
        "alasan": "Sebagai ketua UKM Fotografi, saya ingin mengajukan event pameran foto mahasiswa.", "status": "menunggu",
        "catatan_admin": None, "created_at": iso_utc(now - timedelta(hours=5)), "reviewed_at": None, "seed": True}}, upsert=True)
    print("Seed complete.")


if __name__ == "__main__":
    asyncio.run(seed("--reset" in sys.argv))
