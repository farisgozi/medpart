import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Inbox } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CardSkeleton, EmptyState, ErrorNote, PageHeader } from "@/components/common";
import { pengajuanPill } from "@/pages/panitia/PanitiaPengajuan";
import { apiGet } from "@/lib/api";
import type { PengajuanOut, ReqStatus } from "@/lib/types";
import { fmtTanggal, fmtTglJam } from "@/lib/format";

const FILTERS: { v: ReqStatus | "semua"; label: string }[] = [
  { v: "menunggu", label: "Menunggu" },
  { v: "disetujui", label: "Disetujui" },
  { v: "ditolak", label: "Ditolak" },
  { v: "semua", label: "Semua" },
];

export default function AdminPengajuan() {
  const [status, setStatus] = useState<ReqStatus | "semua">("menunggu");
  const q = useQuery({
    queryKey: ["admin-pengajuan", status],
    queryFn: () => apiGet<PengajuanOut[]>(`/admin/pengajuan${status === "semua" ? "" : `?status=${status}`}`),
  });
  return (
    <div>
      <PageHeader title="Pengajuan event" subtitle="Tinjau, setujui, atau tolak event yang diajukan panitia" />
      <Tabs value={status} onValueChange={(v) => setStatus(v as ReqStatus | "semua")}>
        <TabsList className="mb-5" data-testid="admin-pengajuan-filter">
          {FILTERS.map((f) => (
            <TabsTrigger key={f.v} value={f.v} data-testid={`admin-pengajuan-filter-${f.v}`}>{f.label}</TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      {q.isLoading && <CardSkeleton rows={3} />}
      {q.isError && <ErrorNote />}
      {q.data?.length === 0 && (
        <EmptyState testId="admin-pengajuan-empty" icon={<Inbox className="h-6 w-6" />} title="Belum terdapat pengajuan event" description={status === "menunggu" ? "Semua pengajuan sudah ditinjau." : "Tidak ada pengajuan dengan status ini."} />
      )}
      <div className="grid gap-3 md:grid-cols-2" data-testid="admin-pengajuan-list">
        {q.data?.map((p) => (
          <Link key={p.id} to={`/admin/pengajuan/${p.id}`} data-testid={`admin-pengajuan-item-${p.id}`} className="mp-card group block p-4 transition-[transform,border-color,box-shadow] hover:-translate-y-0.5 hover:border-[#BED0EB] hover:shadow-md hover:shadow-navy/5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-bold text-ink">{p.nama_event_diajukan}</p>
                <p className="mt-0.5 text-xs text-slate-mp">{p.nama_organisasi} · {p.kategori}</p>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-[#AFC0DA] group-hover:text-navy" />
            </div>
            <p className="mt-2 text-xs text-ink-soft">{fmtTglJam(p.tanggal_mulai)} · {p.lokasi_kampus} · Kuota {p.kuota}</p>
            <div className="mt-3 flex items-center justify-between">
              {pengajuanPill(p.status)}
              <span className="text-[11px] text-[#8E9EB8]">Diajukan {fmtTanggal(p.created_at)}</span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
