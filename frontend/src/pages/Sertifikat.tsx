import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Award, Download, Loader2 } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import CertificatePreview from "@/components/CertificatePreview";
import { CardSkeleton, EmptyState, ErrorNote, PageHeader, StatusText } from "@/components/common";
import { apiBlob, apiGet, downloadBlob, errorMessage } from "@/lib/api";
import type { SertifikatOut } from "@/lib/types";
import { fmtJam, fmtTanggal } from "@/lib/format";

function CertItem({ s }: { s: SertifikatOut }) {
  const [busy, setBusy] = useState(false);
  const download = async () => {
    setBusy(true);
    try {
      downloadBlob(await apiBlob(`/sertifikat/${s.id}/pdf`), `e-sertifikat-${s.no_unik.replaceAll("/", "-")}.pdf`);
      toast.success("PDF e-sertifikat diunduh");
    } catch (e) {
      toast.error(errorMessage(e, "PDF belum dapat diunduh"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div data-testid={`certificate-item-${s.id}`} className="space-y-3">
      <CertificatePreview
        judul={s.judul_sertifikat}
        nama={s.nama_peserta}
        isi={s.isi_sertifikat}
        event={s.nama_event}
        noUnik={s.no_unik}
        verifyUrl={`${window.location.origin}/verifikasi/${s.qr_verifikasi}`}
        tandaTangan={s.tanda_tangan}
        jabatan={s.jabatan}
      />
      <div>
        <StatusText tone="green" className="text-sm" testId="certificate-attendance-status">Status kehadiran: Hadir</StatusText>
        <p className="mt-0.5 text-xs text-slate-mp">
          {s.waktu_check_in && `Check-In ${fmtJam(s.waktu_check_in)}`}
          {s.waktu_check_out && `, Check-Out ${fmtJam(s.waktu_check_out)}`} · {fmtTanggal(s.tanggal_event)}
        </p>
      </div>
      <Button data-testid={`certificate-download-${s.id}`} onClick={download} disabled={busy} className="mp-btn w-full">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Unduh PDF
      </Button>
    </div>
  );
}

export default function Sertifikat() {
  const q = useQuery({ queryKey: ["sertifikat-saya"], queryFn: () => apiGet<SertifikatOut[]>("/sertifikat/saya") });
  return (
    <div>
      <PageHeader title="Sertifikat saya" subtitle="Dikirim untuk peserta berstatus Hadir" />
      {q.isLoading && <CardSkeleton rows={2} />}
      {q.isError && <ErrorNote />}
      {q.data && q.data.length === 0 && (
        <EmptyState
          testId="certificates-empty"
          icon={<Award className="h-6 w-6" />}
          title="Belum ada e-sertifikat"
          description="Lakukan check-in dan check-out pada event. Setelah panitia mengirim, e-sertifikat muncul di sini dan di email kamu."
          action={<Link to="/absensi" className={buttonVariants({ variant: "outline" })} data-testid="certificates-empty-attendance-link">Buka absensi</Link>}
        />
      )}
      <div className="grid gap-8 md:grid-cols-2 xl:grid-cols-2" data-testid="certificate-list">
        {q.data?.map((s) => <CertItem key={s.id} s={s} />)}
      </div>
    </div>
  );
}
