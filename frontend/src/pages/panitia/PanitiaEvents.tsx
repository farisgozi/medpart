import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, FilePlus2, Layers } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { CardSkeleton, EmptyState, ErrorNote, PageHeader, StatusText } from "@/components/common";
import { quotaStatus } from "@/components/EventCard";
import { useMe } from "@/hooks/useMe";
import { apiGet } from "@/lib/api";
import type { EventOut } from "@/lib/types";
import { fmtTglJam } from "@/lib/format";
import { cn } from "@/lib/utils";

export default function PanitiaEvents() {
  const { me } = useMe();
  const q = useQuery({ queryKey: ["panitia-events"], queryFn: () => apiGet<EventOut[]>("/panitia/events") });
  const now = Date.now();
  const upcoming = (q.data ?? []).filter((e) => new Date(e.tanggal_selesai).getTime() >= now).reverse();
  const past = (q.data ?? []).filter((e) => new Date(e.tanggal_selesai).getTime() < now);

  const card = (e: EventOut) => {
    const st = quotaStatus(e);
    const pct = Math.round((e.terdaftar / Math.max(1, e.kuota)) * 100);
    return (
      <Link key={e.id} to={`/panitia/event/${e.id}`} data-testid={`panitia-event-${e.id}`} className="mp-card group block p-4 transition-[transform,border-color,box-shadow] hover:-translate-y-0.5 hover:border-[#BED0EB] hover:shadow-md hover:shadow-navy/5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-bold text-ink">{e.nama_event}</p>
            <p className="mt-0.5 text-xs text-slate-mp">{fmtTglJam(e.tanggal_mulai)} · {e.lokasi_kampus}</p>
          </div>
          <ChevronRight className="h-5 w-5 shrink-0 text-[#AFC0DA] group-hover:text-navy" />
        </div>
        <div className="mt-3 flex items-center justify-between text-xs">
          <StatusText tone={st.tone}>{e.kategori} | {st.text}</StatusText>
          <span className="font-semibold text-ink">{e.terdaftar}/{e.kuota}</span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-navy-muted">
          <div className={cn("h-full rounded-full", e.status_pendaftaran === "penuh" ? "bg-red-mp" : "bg-navy")} style={{ width: `${Math.min(100, pct)}%` }} />
        </div>
        {me?.role === "admin" && <p className="mt-2 text-[11px] text-slate-mp">{e.nama_organisasi}</p>}
      </Link>
    );
  };

  return (
    <div>
      <PageHeader
        title={me?.role === "admin" ? "Semua event" : "Kelola event"}
        subtitle={me?.panitia ? me.panitia.nama_organisasi : "Event yang sudah disetujui dan tampil di kalender"}
        action={
          me?.role === "panitia" && (
            <Link to="/panitia/pengajuan" className={cn(buttonVariants(), "mp-btn gap-2")} data-testid="panitia-new-pengajuan-button">
              <FilePlus2 className="h-4 w-4" /> Ajukan event
            </Link>
          )
        }
      />
      {q.isLoading && <CardSkeleton rows={3} />}
      {q.isError && <ErrorNote />}
      {q.data?.length === 0 && (
        <EmptyState testId="panitia-events-empty" icon={<Layers className="h-6 w-6" />} title="Event tidak ditemukan" description="Belum ada event milik organisasi kamu. Ajukan event dan tunggu persetujuan Admin Sistem." />
      )}
      {upcoming.length > 0 && (
        <section className="mb-8">
          <h2 className="mb-3 text-xs font-bold uppercase tracking-[0.14em] text-slate-mp">Berlangsung & mendatang</h2>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" data-testid="panitia-upcoming-list">{upcoming.map(card)}</div>
        </section>
      )}
      {past.length > 0 && (
        <section>
          <h2 className="mb-3 text-xs font-bold uppercase tracking-[0.14em] text-slate-mp">Selesai</h2>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" data-testid="panitia-past-list">{past.map(card)}</div>
        </section>
      )}
    </div>
  );
}
