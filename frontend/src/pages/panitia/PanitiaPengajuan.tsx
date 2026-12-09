import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FileClock } from "lucide-react";
import EventForm from "@/components/EventForm";
import { CardSkeleton, EmptyState, ErrorNote, PageHeader, Pill } from "@/components/common";
import { useMe } from "@/hooks/useMe";
import { apiGet, apiPost, errorMessage } from "@/lib/api";
import type { EventInput, PengajuanOut } from "@/lib/types";
import { fmtTanggal, fmtTglJam } from "@/lib/format";
import { useState } from "react";

export function pengajuanPill(s: PengajuanOut["status"]) {
  if (s === "menunggu") return <Pill tone="amber" testId="pengajuan-status">Menunggu persetujuan</Pill>;
  if (s === "disetujui") return <Pill tone="green" testId="pengajuan-status">Disetujui</Pill>;
  return <Pill tone="red" testId="pengajuan-status">Ditolak</Pill>;
}

export default function PanitiaPengajuan() {
  const qc = useQueryClient();
  const { me } = useMe();
  const [formKey, setFormKey] = useState(0);
  const list = useQuery({ queryKey: ["panitia-pengajuan"], queryFn: () => apiGet<PengajuanOut[]>("/panitia/pengajuan") });
  const ajukan = useMutation({
    mutationFn: (b: EventInput) => apiPost<PengajuanOut>("/panitia/pengajuan", b),
    onSuccess: () => {
      toast.success("Pengajuan terkirim", { description: "Status: menunggu persetujuan Admin Sistem" });
      qc.invalidateQueries({ queryKey: ["panitia-pengajuan"] });
      setFormKey((k) => k + 1);
    },
    onError: (e) => toast.error("Pengajuan gagal", { description: errorMessage(e) }),
  });

  return (
    <div>
      <PageHeader title="Pengajuan event" subtitle={me?.panitia ? `Atas nama ${me.panitia.nama_organisasi}` : "Ajukan event untuk ditinjau Admin Sistem"} />
      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="mp-card p-5 sm:p-6">
          <EventForm key={formKey} submitting={ajukan.isPending} submitLabel="Kirim pengajuan" onSubmit={(b) => ajukan.mutate(b)} testPrefix="pengajuan-form" />
        </div>
        <div>
          <h2 className="mb-3 font-bold text-ink">Riwayat pengajuan</h2>
          {list.isLoading && <CardSkeleton rows={2} />}
          {list.isError && <ErrorNote />}
          {list.data?.length === 0 && <EmptyState testId="pengajuan-history-empty" icon={<FileClock className="h-6 w-6" />} title="Belum ada pengajuan" description="Pengajuan yang kamu kirim akan tampil di sini beserta statusnya." />}
          <div className="space-y-3" data-testid="pengajuan-history-list">
            {list.data?.map((p) => (
              <div key={p.id} className="mp-card p-4" data-testid={`pengajuan-history-${p.id}`}>
                <div className="flex items-start justify-between gap-2">
                  <p className="font-bold text-ink">{p.nama_event_diajukan}</p>
                  {pengajuanPill(p.status)}
                </div>
                <p className="mt-1 text-xs text-slate-mp">{p.kategori} · {fmtTglJam(p.tanggal_mulai)} · Kuota {p.kuota}</p>
                <p className="mt-1 text-[11px] text-[#8E9EB8]">Diajukan {fmtTanggal(p.created_at)}</p>
                {p.status === "ditolak" && p.alasan_penolakan && (
                  <p className="mt-2 rounded-lg bg-[#FEF2F2] px-3 py-2 text-xs text-red-mp" data-testid="pengajuan-reject-reason">Alasan: {p.alasan_penolakan}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
