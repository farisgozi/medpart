import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, BellRing } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { apiGet, apiPost } from "@/lib/api";
import type { Notifikasi } from "@/lib/types";
import { relativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export default function NotificationBell() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["notifikasi"], queryFn: () => apiGet<Notifikasi[]>("/notifikasi"), refetchInterval: 60_000 });
  const markRead = useMutation({
    mutationFn: () => apiPost<Notifikasi[]>("/notifikasi/baca"),
    onSuccess: (data) => qc.setQueryData(["notifikasi"], data),
  });
  const items = q.data ?? [];
  const unread = items.filter((n) => !n.dibaca).length;

  return (
    <Popover
      onOpenChange={(open: boolean) => {
        if (!open && unread > 0) markRead.mutate();
      }}
    >
      <PopoverTrigger
        data-testid="notification-bell"
        aria-label="Notifikasi"
        className="relative flex h-10 w-10 items-center justify-center rounded-xl text-ink-soft transition-colors hover:bg-navy-muted hover:text-navy"
      >
        {unread > 0 ? <BellRing className="h-5 w-5" /> : <Bell className="h-5 w-5" />}
        {unread > 0 && (
          <span data-testid="notification-unread-count" className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-mp px-1 text-[10px] font-bold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(92vw,360px)] p-0">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <p className="text-sm font-bold text-ink">Notifikasi</p>
          {unread > 0 && (
            <button data-testid="notification-mark-read" className="text-xs font-semibold text-navy hover:underline" onClick={() => markRead.mutate()}>
              Tandai dibaca
            </button>
          )}
        </div>
        <div className="max-h-[60vh] overflow-y-auto" data-testid="notification-list">
          {items.length === 0 && <p className="px-4 py-8 text-center text-sm text-slate-mp">Belum ada notifikasi.</p>}
          {items.map((n) => {
            const body = (
              <div className={cn("border-b border-line/70 px-4 py-3 transition-colors hover:bg-page", !n.dibaca && "bg-navy-muted/50")}>
                <div className="flex items-start gap-2">
                  {!n.dibaca && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-navy" />}
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink">{n.judul}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-mp">{n.pesan}</p>
                    <p className="mt-1 text-[11px] text-[#8E9EB8]">{relativeTime(n.created_at)}</p>
                  </div>
                </div>
              </div>
            );
            return n.link ? (
              <Link key={n.id} to={n.link} data-testid={`notification-item-${n.id}`}>
                {body}
              </Link>
            ) : (
              <div key={n.id} data-testid={`notification-item-${n.id}`}>
                {body}
              </div>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
