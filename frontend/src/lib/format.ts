// Campus time formatting (Asia/Jakarta). Backend stores ISO strings with offsets.
export const TZ = "Asia/Jakarta";

const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("id-ID", { timeZone: TZ, ...opts });

const fTanggal = fmt({ day: "numeric", month: "long", year: "numeric" });
const fHariTanggal = fmt({ weekday: "long", day: "numeric", month: "long", year: "numeric" });
const fHariTanggalPendek = fmt({ weekday: "long", day: "numeric", month: "long" });
const fTglBulan = fmt({ day: "numeric", month: "long" });
const fTglBulanPendek = fmt({ day: "numeric", month: "short" });
const fJam = fmt({ hour: "2-digit", minute: "2-digit", hour12: false });
const fKey = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });

export const fmtTanggal = (iso: string) => fTanggal.format(new Date(iso));
export const fmtHariTanggal = (iso: string) => fHariTanggal.format(new Date(iso));
export const fmtHariTanggalPendek = (iso: string) => fHariTanggalPendek.format(new Date(iso));
export const fmtTglBulan = (iso: string) => fTglBulan.format(new Date(iso));
export const fmtJam = (iso: string) => fJam.format(new Date(iso)).replace(":", ".");
export const fmtRentangJam = (a: string, b: string) => `${fmtJam(a)}–${fmtJam(b)}`;
export const fmtTglJam = (iso: string) => `${fTglBulan.format(new Date(iso))}, ${fmtJam(iso)}`;
export const fmtTglPendekJam = (iso: string) => `${fTglBulanPendek.format(new Date(iso))}, ${fmtJam(iso)}`;

/** YYYY-MM-DD of an ISO instant, in campus time. */
export const isoDateKey = (iso: string) => fKey.format(new Date(iso));

/** YYYY-MM-DD from a local calendar Date (react-day-picker gives local midnight). */
export const dateToKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const keyToDate = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
};

export const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
export const HARI_SINGKAT = ["S", "S", "R", "K", "J", "S", "M"]; // Senin..Minggu, as in the design
export const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

export const fmtKeyHari = (key: string) => {
  const d = keyToDate(key);
  return `${HARI[d.getDay()]}, ${d.getDate()} ${BULAN[d.getMonth()]}`;
};

/** "2026-12-09T11:00:00+07:00" -> "2026-12-09T11:00" for <input type="datetime-local"> (values are stored in campus time). */
export const isoToLocalInput = (iso: string) => iso.slice(0, 16);
export const isoToTimeInput = (iso: string) => iso.slice(11, 16);

export function relativeTime(iso: string): string {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return "baru saja";
  if (diff < 3600) return `${Math.floor(diff / 60)} menit lalu`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} jam lalu`;
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)} hari lalu`;
  return fmtTanggal(iso);
}

export function windowState(start: string, end: string, now = Date.now()): "belum" | "dibuka" | "ditutup" {
  if (now < new Date(start).getTime()) return "belum";
  if (now > new Date(end).getTime()) return "ditutup";
  return "dibuka";
}
