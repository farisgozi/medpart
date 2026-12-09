// Hand-written mirrors of the backend Pydantic models (backend/models/*.py). Keep in sync.

// ---- models/user.py ----
export type Role = "admin" | "panitia" | "mahasiswa";
export type ReqStatus = "menunggu" | "disetujui" | "ditolak";

export interface PanitiaInfo {
  id: string;
  nama_organisasi: string;
  kontak: string;
}

export interface RoleRequest {
  id: string;
  user_id: string;
  nama: string | null;
  email: string | null;
  nim: string | null;
  requested_role: string;
  nama_organisasi: string;
  kontak: string;
  alasan: string | null;
  status: ReqStatus;
  catatan_admin: string | null;
  created_at: string;
  reviewed_at: string | null;
}

export interface Me {
  user_id: string;
  email: string | null;
  nama: string | null;
  nim: string | null;
  program_studi: string | null;
  role: Role;
  profil_lengkap: boolean;
  panitia: PanitiaInfo | null;
  role_request: RoleRequest | null;
}

export interface ProfileUpdate {
  nama: string;
  nim: string;
  program_studi: string | null;
}

export interface RoleRequestCreate {
  nama_organisasi: string;
  kontak: string;
  alasan: string | null;
}

export interface Notifikasi {
  id: string;
  judul: string;
  pesan: string;
  link: string | null;
  dibaca: boolean;
  created_at: string;
}

export interface TodayOut {
  today: string;
  now: string;
  timezone: string;
}

export interface UserRow {
  user_id: string;
  email: string | null;
  nama: string | null;
  nim: string | null;
  role: string;
  created_at: string | null;
}

export interface UsersPage {
  roles: string[];
  users: UserRow[];
}

export interface RoleOut {
  user_id: string;
  role: string;
}

// ---- models/event.py ----
export interface Kategori {
  id: string;
  nama_kategori: string;
  deskripsi: string | null;
}

export interface EventInput {
  nama_event: string;
  deskripsi: string;
  id_kategori: string;
  tanggal_mulai: string;
  tanggal_selesai: string;
  lokasi_kampus: string;
  gedung: string;
  lantai: string;
  nama_ruangan: string;
  kuota: number;
  checkin_mulai: string;
  checkin_selesai: string;
  checkout_mulai: string;
  checkout_selesai: string;
}

export interface EventOut {
  id: string;
  id_pengajuan: string | null;
  id_panitia: string;
  nama_organisasi: string;
  id_kategori: string;
  kategori: string;
  nama_event: string;
  deskripsi: string;
  tanggal_mulai: string;
  tanggal_selesai: string;
  lokasi_kampus: string;
  gedung: string;
  lantai: string;
  nama_ruangan: string;
  kuota: number;
  terdaftar: number;
  sisa_kuota: number;
  status_pendaftaran: "dibuka" | "penuh" | "selesai";
  checkin_mulai: string;
  checkin_selesai: string;
  checkout_mulai: string;
  checkout_selesai: string;
}

export interface PengingatOut {
  id: string;
  id_event: string;
  waktu_ingat: string;
  menit_sebelum: number;
  terkirim: boolean;
}

export interface EventMyStatus {
  bookmarked: boolean;
  pengingat: PengingatOut | null;
  pendaftaran_id: string | null;
}

export interface BookmarkItem {
  id_event: string;
  created_at: string;
  event: EventOut;
  pendaftaran_id: string | null;
  pengingat_aktif: boolean;
}

export interface FlagOut {
  ok: boolean;
  pesan: string;
}

export interface PengajuanOut {
  id: string;
  id_panitia: string;
  nama_organisasi: string;
  kontak_panitia: string | null;
  id_kategori: string;
  kategori: string;
  nama_event_diajukan: string;
  deskripsi: string;
  tanggal_mulai: string;
  tanggal_selesai: string;
  lokasi_kampus: string;
  gedung: string;
  lantai: string;
  nama_ruangan: string;
  kuota: number;
  checkin_mulai: string;
  checkin_selesai: string;
  checkout_mulai: string;
  checkout_selesai: string;
  status: ReqStatus;
  ditinjau: boolean;
  status_persetujuan: string | null;
  status_penolakan: string | null;
  alasan_penolakan: string | null;
  id_event: string | null;
  created_at: string;
}

export interface EventQr {
  id_event: string;
  nama_event: string;
  checkin_kode: string;
  checkout_kode: string;
  checkin_payload: string;
  checkout_payload: string;
  checkin_mulai: string;
  checkin_selesai: string;
  checkout_mulai: string;
  checkout_selesai: string;
}

// ---- models/registration.py ----
export interface DaftarIn {
  nama: string;
  nim: string;
  program_studi: string;
  no_hp: string;
}

export interface Penanganan {
  waktu: string;
  oleh: string;
  tindakan: string;
  catatan: string;
}

export interface KehadiranOut {
  id: string;
  waktu_check_in: string | null;
  waktu_check_out: string | null;
  status_hadir: "belum" | "check_in" | "hadir";
  penanganan: Penanganan[];
}

export interface PendaftaranOut {
  id: string;
  id_event: string;
  id_mahasiswa: string;
  nama: string;
  nim: string;
  email: string | null;
  program_studi: string;
  no_hp: string;
  kode_tiket: string;
  tanggal_daftar: string;
  kehadiran: KehadiranOut;
  event: EventOut | null;
  sertifikat_id: string | null;
}

export type ScanMode = "checkin" | "checkout";

export interface ScanIn {
  mode: ScanMode;
  qr: string;
}

export interface ScanOut {
  pesan: string;
  kehadiran: KehadiranOut;
  nama_event: string;
}

export interface PenangananIn {
  tindakan: "check_in" | "check_out" | "catatan";
  catatan: string;
}

// ---- models/certificate.py ----
export interface DraftIn {
  judul_sertifikat: string;
  isi_sertifikat: string;
  tanda_tangan: string;
  jabatan: string;
}

export interface DraftOut extends DraftIn {
  id: string;
  id_event: string;
  desain_template: string | null;
  template_nama: string | null;
  template_tipe: "image" | "pdf" | null;
  ttd_gambar: string | null;
  updated_at: string;
}

export interface SertifikatRingkas {
  id: string;
  no_unik: string;
  status_pengiriman: "terkirim" | "gagal";
  email_terkirim: boolean;
  tanggal_terbit: string;
}

export interface DistribusiRow {
  pendaftaran_id: string;
  nama: string;
  nim: string;
  email: string | null;
  status_hadir: string;
  waktu_check_in: string | null;
  waktu_check_out: string | null;
  sertifikat: SertifikatRingkas | null;
}

export interface DistribusiOut {
  id_event: string;
  nama_event: string;
  draft: DraftOut | null;
  peserta: DistribusiRow[];
  jumlah_hadir: number;
  jumlah_terbit: number;
}

export interface KirimOut {
  diterbitkan: number;
  email_terkirim: number;
  email_gagal: number;
  pesan: string;
}

export interface SertifikatOut {
  id: string;
  id_event: string;
  id_pendaftaran: string;
  nama_event: string;
  nama_organisasi: string;
  nama_peserta: string;
  no_unik: string;
  qr_verifikasi: string;
  tanggal_terbit: string;
  status_pengiriman: "terkirim" | "gagal";
  judul_sertifikat: string;
  isi_sertifikat: string;
  tanda_tangan: string;
  jabatan: string;
  tanggal_event: string;
  waktu_check_in: string | null;
  waktu_check_out: string | null;
}

export interface VerifikasiOut {
  valid: boolean;
  nama_peserta: string | null;
  nama_event: string | null;
  nama_organisasi: string | null;
  no_unik: string | null;
  tanggal_terbit: string | null;
  tanggal_event: string | null;
}

export interface RekapRingkasan {
  jumlah_event: number;
  total_kuota: number;
  total_pendaftar: number;
  total_check_in: number;
  total_hadir: number;
  tingkat_kehadiran: number;
  keterisian_kuota: number;
}

export interface RekapEvent {
  id: string;
  nama_event: string;
  kategori: string;
  nama_organisasi: string;
  tanggal_mulai: string;
  kuota: number;
  pendaftar: number;
  check_in: number;
  hadir: number;
  tingkat_kehadiran: number;
}

export interface RekapKategori {
  kategori: string;
  jumlah_event: number;
  pendaftar: number;
  hadir: number;
}

export interface RekapOut {
  dari: string | null;
  sampai: string | null;
  id_kategori: string | null;
  ringkasan: RekapRingkasan;
  per_event: RekapEvent[];
  per_kategori: RekapKategori[];
}
