import { Link, useLocation, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { buttonVariants } from "@/components/ui/button";
import { BackLink, CardSkeleton, EmptyState, KeyValue, Pill, StatusText } from "@/components/common";
import { apiGet } from "@/lib/api";
import type { PendaftaranOut } from "@/lib/types";
import { fmtJam, fmtRentangJam, fmtTanggal } from "@/lib/format";
import { cn } from "@/lib/utils";

export function attendancePill(p: PendaftaranOut) {
  const k = p.kehadiran;
  if (k.status_hadir === "hadir") return <Pill tone="green" testId="attendance-status">Hadir</Pill>;
  if (k.status_hadir === "check_in") return <Pill tone="amber" testId="attendance-status">Sudah check-in</Pill>;
  if (p.event?.status_pendaftaran === "selesai") return <Pill tone="red" testId="attendance-status">Tidak hadir</Pill>;
  return <Pill tone="slate" testId="attendance-status">Belum absen</Pill>;
}

export default function Tiket() {
  const { id } = useParams();
  const location = useLocation();
  const baru = (location.state as { baru?: boolean } | null)?.baru;
  const q = useQuery({ queryKey: ["pendaftaran", id], queryFn: () => apiGet<PendaftaranOut>(`/pendaftaran/${id}`), enabled: !!id });

  if (q.isLoading) return <CardSkeleton rows={2} />;
  if (q.isError || !q.data || !q.data.event)
    return (
      <div>
        <BackLink to="/absensi" />
        <EmptyState testId="ticket-not-found" title="Tiket tidak ditemukan" description="Tiket hanya dapat dibuka oleh pemiliknya." />
      </div>
    );
  const p = q.data;
  const e = p.event!;
  return (
    <div>
      {!baru && <BackLink to="/absensi" label="Tiket & Absensi" />}
      <div className="mb-5 animate-fade-up">
        <h1 data-testid="ticket-heading" className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          {baru ? "Pendaftaran berhasil" : "Tiket digital"}
        </h1>
        <p className="mt-1 text-sm text-slate-mp">Tiket digital kamu sudah tersedia</p>
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,420px)_1fr] lg:items-start">
        <div data-testid="ticket-card" className="mp-card relative overflow-hidden p-6 text-center animate-pop">
          <div className="absolute inset-x-0 top-0 h-1.5 bg-navy" />
          <p className="text-lg font-bold text-ink" data-testid="ticket-event-name">{e.nama_event}</p>
          <p className="mt-1 text-xs text-slate-mp">
            {fmtTanggal(e.tanggal_mulai)}, {fmtRentangJam(e.tanggal_mulai, e.tanggal_selesai)}
          </p>
          <div className="mx-auto mt-5 w-fit rounded-xl border border-line bg-white p-3">
            <QRCodeSVG value={p.kode_tiket} size={164} fgColor="#111C34" data-testid="ticket-qr" />
          </div>
          <p className="mt-3 font-mono text-sm font-semibold text-ink" data-testid="ticket-code">Tiket {p.kode_tiket}</p>
          <div className="relative my-5 border-t border-dashed border-line">
            <span className="absolute -left-9 -top-3 h-6 w-6 rounded-full bg-page" />
            <span className="absolute -right-9 -top-3 h-6 w-6 rounded-full bg-page" />
          </div>
          <div className="text-left">
            <KeyValue label="Nama" value={p.nama} testId="ticket-name" />
            <KeyValue label="NIM" value={p.nim} testId="ticket-nim" />
            <KeyValue label="Lokasi" value={`${e.lokasi_kampus}, ${e.nama_ruangan}`} testId="ticket-location" />
          </div>
          <StatusText tone="teal" className="mt-4">Satu NIM hanya bisa mendaftar sekali</StatusText>
        </div>

        <div className="space-y-3">
          <div className="mp-card p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="font-bold text-ink">Jadwal absensi</p>
              {attendancePill(p)}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-xl bg-page p-3">
                <p className="text-xs text-slate-mp">Check-in</p>
                <p className="font-semibold text-ink">{fmtRentangJam(e.checkin_mulai, e.checkin_selesai)}</p>
                {p.kehadiran.waktu_check_in && <StatusText tone="green">Tercatat {fmtJam(p.kehadiran.waktu_check_in)}</StatusText>}
              </div>
              <div className="rounded-xl bg-page p-3">
                <p className="text-xs text-slate-mp">Check-out</p>
                <p className="font-semibold text-ink">{fmtRentangJam(e.checkout_mulai, e.checkout_selesai)}</p>
                {p.kehadiran.waktu_check_out && <StatusText tone="green">Tercatat {fmtJam(p.kehadiran.waktu_check_out)}</StatusText>}
              </div>
            </div>
            <p className="mt-3 text-xs text-slate-mp">Tunjukkan tiket ini ke panitia bila mengalami kendala pemindaian QR.</p>
          </div>
          <Link to={`/absensi?event=${e.id}`} data-testid="ticket-attendance-button" className={cn(buttonVariants(), "mp-btn w-full")}>
            Lihat jadwal absensi
          </Link>
          <Link to="/kalender" data-testid="ticket-back-calendar-button" className={cn(buttonVariants({ variant: "outline" }), "mp-btn w-full border-navy text-navy hover:bg-[#F1F5FB] hover:text-navy")}>
            Kembali ke kalender
          </Link>
        </div>
      </div>
    </div>
  );
}
