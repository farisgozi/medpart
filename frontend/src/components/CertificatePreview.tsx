import { QRCodeSVG } from "qrcode.react";
import { cn } from "@/lib/utils";

export function SignatureMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 50" className={cn("h-10 w-24 text-ink", className)} fill="none" aria-hidden>
      <path d="M6 34 C 22 4, 30 52, 46 26 S 70 8, 78 30 S 100 44, 114 10" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export interface CertificatePreviewProps {
  judul: string;
  nama: string;
  isi: string;
  event: string;
  noUnik: string;
  verifyUrl: string;
  tandaTangan: string;
  jabatan: string;
  backgroundUrl?: string | null;
  signatureUrl?: string | null;
  compact?: boolean;
  testId?: string;
}

/** HTML rendition of the e-certificate (the PDF is rendered server-side with the same layout). */
export default function CertificatePreview(p: CertificatePreviewProps) {
  return (
    <div
      data-testid={p.testId ?? "certificate-preview"}
      className="relative overflow-hidden rounded-2xl border-2 border-navy bg-[#FAFCFF] bg-cover bg-center px-5 pb-5 pt-6 text-center shadow-sm"
      style={p.backgroundUrl ? { backgroundImage: `url(${p.backgroundUrl})` } : undefined}
    >
      {!p.backgroundUrl && <div className="pointer-events-none absolute inset-1.5 rounded-xl border border-navy/25" />}
      <div className="relative">
        <p className={cn("font-extrabold tracking-tight text-navy", p.compact ? "text-xl" : "text-2xl")}>{p.judul}</p>
        <p className="mt-3 text-xs text-slate-mp">Diberikan kepada</p>
        <p data-testid="certificate-recipient" className={cn("mt-1 font-extrabold text-ink", p.compact ? "text-lg" : "text-xl sm:text-2xl")}>{p.nama}</p>
        <p className="mt-2 text-xs text-slate-mp">{p.isi}</p>
        <p className="mt-0.5 text-sm font-bold text-ink">{p.event}</p>
        <div className="mt-5 flex items-end justify-between gap-3">
          <div className="flex flex-col items-start">
            <div className="rounded-md bg-white p-1">
              <QRCodeSVG value={p.verifyUrl} size={p.compact ? 52 : 64} fgColor="#111C34" />
            </div>
            <p className="mt-1 text-[10px] text-slate-mp">QR verifikasi</p>
          </div>
          <div className="flex flex-col items-center">
            {p.signatureUrl ? <img src={p.signatureUrl} alt="Tanda tangan" className="h-10 max-w-24 object-contain" /> : <SignatureMark />}
            <div className="mt-0.5 h-px w-28 bg-slate-mp/50" />
            <p className="mt-1 text-[11px] font-bold text-ink">{p.tandaTangan}</p>
            <p className="text-[10px] text-slate-mp">{p.jabatan}</p>
          </div>
        </div>
        <p data-testid="certificate-number" className="mt-3 font-mono text-[11px] text-slate-mp">No. {p.noUnik}</p>
      </div>
    </div>
  );
}
