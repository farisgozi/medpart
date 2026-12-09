import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BookmarkX, ChevronRight, Bookmark } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { CardSkeleton, EmptyState, ErrorNote, PageHeader, StatusText } from "@/components/common";
import { apiDelete, apiGet, errorMessage } from "@/lib/api";
import type { BookmarkItem, FlagOut } from "@/lib/types";
import { fmtTglJam } from "@/lib/format";

function statusLine(b: BookmarkItem) {
  const e = b.event;
  if (b.pendaftaran_id) return { tone: "green" as const, text: `Terdaftar${b.pengingat_aktif ? " | Pengingat aktif" : ""}` };
  if (e.status_pendaftaran === "selesai") return { tone: "slate" as const, text: "Event selesai" };
  if (e.status_pendaftaran === "penuh") return { tone: "red" as const, text: "Kuota penuh" };
  return { tone: "teal" as const, text: `Pendaftaran dibuka${b.pengingat_aktif ? " | Pengingat aktif" : ""}` };
}

export default function Tersimpan() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["bookmarks"], queryFn: () => apiGet<BookmarkItem[]>("/bookmarks") });
  const remove = useMutation({
    mutationFn: (eventId: string) => apiDelete<FlagOut>(`/events/${eventId}/bookmark`),
    onSuccess: (r, eventId) => {
      toast.success(r.pesan);
      qc.invalidateQueries({ queryKey: ["bookmarks"] });
      qc.invalidateQueries({ queryKey: ["event-saya", eventId] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <div>
      <PageHeader title="Event tersimpan" subtitle="Event yang kamu bookmark" />
      {q.isLoading && <CardSkeleton rows={3} />}
      {q.isError && <ErrorNote />}
      {q.data && q.data.length === 0 && (
        <EmptyState
          testId="bookmarks-empty"
          icon={<Bookmark className="h-6 w-6" />}
          title="Belum ada event tersimpan"
          description="Buka detail event lalu pilih “Simpan event” agar mudah ditemukan kembali."
          action={<Link to="/kalender" className={buttonVariants()} data-testid="bookmarks-empty-calendar-link">Jelajahi kalender</Link>}
        />
      )}
      <div className="grid gap-3 md:grid-cols-2" data-testid="bookmark-list">
        {q.data?.map((b) => {
          const st = statusLine(b);
          return (
            <div key={b.id_event} data-testid={`bookmark-item-${b.id_event}`} className="mp-card group flex items-center gap-2 p-4 transition-[border-color,box-shadow] hover:border-[#BED0EB] hover:shadow-md hover:shadow-navy/5">
              <Link to={`/event/${b.id_event}`} className="min-w-0 flex-1" data-testid={`bookmark-open-${b.id_event}`}>
                <p className="font-bold text-ink">{b.event.nama_event}</p>
                <p className="mt-1 text-xs text-slate-mp">{fmtTglJam(b.event.tanggal_mulai)}</p>
                <StatusText tone={st.tone} className="mt-1.5" testId="bookmark-status">{st.text}</StatusText>
              </Link>
              <button
                aria-label="Hapus dari tersimpan"
                data-testid={`bookmark-remove-${b.id_event}`}
                onClick={() => remove.mutate(b.id_event)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#AFC0DA] transition-colors hover:bg-[#FEF2F2] hover:text-red-mp"
              >
                <BookmarkX className="h-4.5 w-4.5" />
              </button>
              <ChevronRight className="h-5 w-5 text-[#AFC0DA]" />
            </div>
          );
        })}
      </div>
    </div>
  );
}
