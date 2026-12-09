import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { BadgeCheck, ShieldX } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { CardSkeleton, ErrorNote, KeyValue } from "@/components/common";
import { apiGet } from "@/lib/api";
import type { VerifikasiOut } from "@/lib/types";
import { fmtTanggal } from "@/lib/format";

export default function Verifikasi() {
  const { kode } = useParams();
  const q = useQuery({ queryKey: ["verifikasi", kode], queryFn: () => apiGet<VerifikasiOut>(`/verifikasi/${kode}`), enabled: !!kode });
  return (
    <div className="mx-auto max-w-lg">
      <h1 className="mb-5 text-2xl font-bold tracking-tight text-ink" data-testid="verify-title">Verifikasi e-sertifikat</h1>
      {q.isLoading && <CardSkeleton rows={1} />}
      {q.isError && <ErrorNote />}
      {q.data && (
        <div className="mp-card p-6 animate-pop" data-testid={q.data.valid ? "verify-valid" : "verify-invalid"}>
          {q.data.valid ? (
            <>
              <div className="flex items-center gap-2 text-green-mp">
                <BadgeCheck className="h-6 w-6" />
                <p className="font-bold">Sertifikat asli dan terdaftar di Medpart</p>
              </div>
              <div className="mt-4">
                <KeyValue label="Penerima" value={q.data.nama_peserta} testId="verify-recipient" />
                <KeyValue label="Event" value={q.data.nama_event} testId="verify-event" />
                <KeyValue label="Penyelenggara" value={q.data.nama_organisasi} />
                <KeyValue label="Tanggal event" value={q.data.tanggal_event ? fmtTanggal(q.data.tanggal_event) : "-"} />
                <KeyValue label="Nomor" value={<span className="font-mono">{q.data.no_unik}</span>} testId="verify-number" />
                <KeyValue label="Terbit" value={q.data.tanggal_terbit ? fmtTanggal(q.data.tanggal_terbit) : "-"} />
              </div>
            </>
          ) : (
            <div className="flex items-start gap-2 text-red-mp">
              <ShieldX className="h-6 w-6 shrink-0" />
              <div>
                <p className="font-bold">Sertifikat tidak ditemukan</p>
                <p className="mt-1 text-sm text-slate-mp">Kode verifikasi tidak terdaftar. Pastikan QR dipindai dari sertifikat resmi Medpart.</p>
              </div>
            </div>
          )}
        </div>
      )}
      <Link to="/kalender" className={`${buttonVariants({ variant: "outline" })} mt-5`} data-testid="verify-calendar-link">
        Lihat kalender event
      </Link>
    </div>
  );
}
