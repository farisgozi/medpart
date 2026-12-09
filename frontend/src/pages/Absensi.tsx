import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, Keyboard, Loader2, QrCode, ScanLine, XCircle } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import QrScanner from "@/components/QrScanner";
import { CardSkeleton, EmptyState, ErrorNote, PageHeader, StatusText } from "@/components/common";
import { attendancePill } from "@/pages/Tiket";
import { apiGet, apiPost, errorMessage } from "@/lib/api";
import type { PendaftaranOut, ScanMode, ScanOut } from "@/lib/types";
import { fmtJam, fmtRentangJam, fmtTglJam, windowState } from "@/lib/format";
import { cn } from "@/lib/utils";

const TAG: Record<ScanMode, string> = { checkin: "IN", checkout: "OUT" };
const LABEL: Record<ScanMode, string> = { checkin: "Check-In", checkout: "Check-Out" };

function pickDefault(list: PendaftaranOut[], wanted: string | null): string | null {
  if (wanted && list.some((p) => p.id_event === wanted)) return wanted;
  const now = Date.now();
  const active = list.filter((p) => p.event && new Date(p.event.checkout_selesai).getTime() >= now);
  const open = active.find((p) => p.event && (windowState(p.event.checkin_mulai, p.event.checkin_selesai) === "dibuka" || windowState(p.event.checkout_mulai, p.event.checkout_selesai) === "dibuka"));
  return (open ?? active[0] ?? list[0])?.id_event ?? null;
}

export default function Absensi() {
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const regs = useQuery({ queryKey: ["pendaftaran-saya"], queryFn: () => apiGet<PendaftaranOut[]>("/pendaftaran/saya") });
  const list = useMemo(() => regs.data ?? [], [regs.data]);
  const [eventId, setEventId] = useState<string | null>(null);
  const current = eventId ?? pickDefault(list, params.get("event"));
  const reg = list.find((p) => p.id_event === current);
  const [mode, setMode] = useState<ScanMode | null>(null);
  const activeMode: ScanMode = mode ?? (reg?.kehadiran.waktu_check_in ? "checkout" : "checkin");
  const [scanning, setScanning] = useState(false);
  const [manual, setManual] = useState(false);
  const [code, setCode] = useState("");
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [, setTick] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 30_000); // keep window status fresh
    return () => clearInterval(t);
  }, []);

  const scan = useMutation({
    mutationFn: (qr: string) => apiPost<ScanOut>("/kehadiran/scan", { mode: activeMode, qr }),
    onSuccess: (r) => {
      setResult({ ok: true, text: r.pesan });
      toast.success(r.pesan);
      setCode("");
      qc.invalidateQueries({ queryKey: ["pendaftaran-saya"] });
    },
    onError: (e) => {
      const msg = errorMessage(e);
      setResult({ ok: false, text: msg });
      toast.error(msg);
    },
  });

  const selectEvent = (id: string) => {
    setEventId(id);
    setMode(null);
    setResult(null);
    setScanning(false);
    setParams({ event: id }, { replace: true });
  };

  if (regs.isLoading) return <CardSkeleton rows={3} />;
  if (regs.isError) return <ErrorNote />;
  if (!reg || !reg.event)
    return (
      <div>
        <PageHeader title="Absensi" subtitle="Check-in dan check-out dengan QR di lokasi" />
        <EmptyState
          testId="attendance-empty"
          icon={<QrCode className="h-6 w-6" />}
          title="Belum ada event yang kamu daftar"
          description="Daftar event dari kalender untuk mendapatkan tiket digital dan melakukan absensi."
          action={<Link to="/kalender" className={buttonVariants()} data-testid="attendance-empty-calendar-link">Buka kalender</Link>}
        />
      </div>
    );

  const e = reg.event;
  const [ws, we] = activeMode === "checkin" ? [e.checkin_mulai, e.checkin_selesai] : [e.checkout_mulai, e.checkout_selesai];
  const recorded = activeMode === "checkin" ? reg.kehadiran.waktu_check_in : reg.kehadiran.waktu_check_out;
  const state = windowState(ws, we);
  const statusLine = recorded
    ? { tone: "green" as const, text: `${LABEL[activeMode]} tercatat ${fmtJam(recorded)}` }
    : activeMode === "checkout" && !reg.kehadiran.waktu_check_in
      ? { tone: "amber" as const, text: "Lakukan check-in terlebih dahulu" }
      : state === "dibuka"
        ? { tone: "green" as const, text: "Pemindaian sedang dibuka" }
        : state === "belum"
          ? { tone: "amber" as const, text: `Pemindaian dibuka ${fmtTglJam(ws)}` }
          : { tone: "red" as const, text: "Waktu pemindaian sudah ditutup" };

  const submitCode = (ev: React.FormEvent) => {
    ev.preventDefault();
    const c = code.trim().toUpperCase();
    if (c.length < 4) return toast.error("Masukkan kode absensi dari panitia");
    scan.mutate(`MEDPART|${e.id}|${TAG[activeMode]}|${c}`);
  };

  return (
    <div>
      <PageHeader title={LABEL[activeMode]} subtitle={<span data-testid="attendance-event-name">{e.nama_event}</span>} testId="attendance-title" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,460px)_1fr]">
        <div className="space-y-4">
          {list.length > 1 && (
            <Select value={current ?? ""} onValueChange={(v: string) => selectEvent(v)}>
              <SelectTrigger data-testid="attendance-event-select" className="mp-input w-full">
                <SelectValue>{(v: unknown) => list.find((p) => p.id_event === v)?.event?.nama_event ?? "Pilih event"}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {list.map((p) => (
                  <SelectItem key={p.id} value={p.id_event} data-testid={`attendance-event-option-${p.id_event}`}>
                    {p.event?.nama_event} · {p.event && fmtTglJam(p.event.tanggal_mulai)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          <div className="grid grid-cols-2 rounded-xl border border-line bg-white p-1" data-testid="attendance-mode-switch">
            {(["checkin", "checkout"] as ScanMode[]).map((m) => (
              <button
                key={m}
                data-testid={`attendance-mode-${m}`}
                onClick={() => {
                  setMode(m);
                  setResult(null);
                  setScanning(false);
                }}
                className={cn("rounded-lg py-2 text-sm font-semibold transition-colors", activeMode === m ? "bg-navy text-white shadow-sm" : "text-ink-soft hover:bg-page")}
              >
                {LABEL[m]}
              </button>
            ))}
          </div>

          <div data-testid="scanner-panel" className="relative aspect-[4/4.2] overflow-hidden rounded-2xl bg-scanner p-6 sm:aspect-[4/3.6]">
            {scanning ? (
              <QrScanner
                onResult={(text) => {
                  setScanning(false);
                  scan.mutate(text);
                }}
                onError={(msg) => {
                  setScanning(false);
                  setManual(true);
                  toast.error(msg);
                }}
              />
            ) : (
              <div className="flex h-full flex-col items-center justify-center">
                <div className="relative h-[62%] aspect-square rounded-2xl border border-white/60">
                  <span className="absolute -left-px -top-px h-6 w-6 rounded-tl-2xl border-l-4 border-t-4 border-[#38BDF8]" />
                  <span className="absolute -right-px -top-px h-6 w-6 rounded-tr-2xl border-r-4 border-t-4 border-[#38BDF8]" />
                  <span className="absolute -bottom-px -left-px h-6 w-6 rounded-bl-2xl border-b-4 border-l-4 border-[#38BDF8]" />
                  <span className="absolute -bottom-px -right-px h-6 w-6 rounded-br-2xl border-b-4 border-r-4 border-[#38BDF8]" />
                  <span className="absolute inset-x-4 top-3 h-0.5 rounded-full bg-[#38BDF8] shadow-[0_0_12px_#38BDF8] animate-scanline" />
                </div>
              </div>
            )}
            <p className="pointer-events-none absolute inset-x-0 bottom-5 text-center text-sm text-white/90">Arahkan kamera ke QR di lokasi</p>
          </div>

          <div className="mp-card p-4" data-testid="attendance-window-card">
            <p className="font-bold text-ink">Waktu {LABEL[activeMode]}</p>
            <p className="mt-0.5 text-xs text-slate-mp" data-testid="attendance-window-range">{fmtRentangJam(ws, we)} WIB</p>
            <StatusText tone={statusLine.tone} className="mt-1.5" testId="attendance-window-status">{statusLine.text}</StatusText>
          </div>

          {result && (
            <div data-testid="attendance-result" className={cn("flex items-start gap-2 rounded-2xl border px-4 py-3 text-sm animate-pop", result.ok ? "border-[#BBF7D0] bg-[#F0FDF4] text-green-mp" : "border-[#FECACA] bg-[#FEF2F2] text-red-mp")}>
              {result.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0" />}
              <span>{result.text}</span>
            </div>
          )}

          <Button data-testid="attendance-scan-button" className="mp-btn w-full" disabled={scan.isPending || !!recorded} onClick={() => setScanning((s) => !s)}>
            {scan.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanLine className="h-4 w-4" />}
            {recorded ? `${LABEL[activeMode]} sudah tercatat` : scanning ? "Hentikan pemindaian" : `Pindai QR ${LABEL[activeMode]}`}
          </Button>

          {!recorded && (
            <div>
              <button data-testid="attendance-manual-toggle" onClick={() => setManual((m) => !m)} className="mx-auto flex items-center gap-1.5 text-xs font-semibold text-navy hover:underline">
                <Keyboard className="h-3.5 w-3.5" /> {manual ? "Sembunyikan kode manual" : "Kamera bermasalah? Masukkan kode manual"}
              </button>
              {manual && (
                <form onSubmit={submitCode} className="mt-3 flex gap-2 animate-fade-up">
                  <Input data-testid="attendance-manual-code-input" value={code} onChange={(ev) => setCode(ev.target.value.toUpperCase())} maxLength={8} placeholder="Kode 6 karakter dari layar panitia" className="mp-input font-mono uppercase tracking-widest" />
                  <Button type="submit" data-testid="attendance-manual-submit" disabled={scan.isPending} className="mp-btn">
                    Kirim
                  </Button>
                </form>
              )}
            </div>
          )}
          <p className="text-center text-xs text-slate-mp">Kendala pindai? Hubungi panitia di lokasi</p>
        </div>

        <div>
          <h2 className="mb-3 font-bold text-ink">Tiket saya</h2>
          <div className="space-y-3" data-testid="my-tickets-list">
            {list.map((p) => (
              <div key={p.id} data-testid={`my-ticket-${p.id}`} className={cn("mp-card flex items-center gap-3 p-4 transition-colors", p.id_event === current && "border-navy/50 ring-1 ring-navy/20")}>
                <button className="min-w-0 flex-1 text-left" onClick={() => selectEvent(p.id_event)} data-testid={`my-ticket-select-${p.id}`}>
                  <p className="font-bold text-ink">{p.event?.nama_event}</p>
                  <p className="mt-0.5 text-xs text-slate-mp">{p.event && fmtTglJam(p.event.tanggal_mulai)} · {p.kode_tiket}</p>
                </button>
                {attendancePill(p)}
                <Link to={`/tiket/${p.id}`} data-testid={`my-ticket-open-${p.id}`} className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "text-navy")}>
                  Tiket
                </Link>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
