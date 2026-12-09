import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import type { EventOut } from "@/lib/types";
import { fmtRentangJam, fmtTglBulan } from "@/lib/format";
import { StatusText } from "@/components/common";
import { cn } from "@/lib/utils";

export function quotaStatus(e: EventOut): { tone: "teal" | "red" | "slate"; text: string } {
  if (e.status_pendaftaran === "selesai") return { tone: "slate", text: "Event selesai" };
  if (e.status_pendaftaran === "penuh") return { tone: "red", text: "Kuota penuh" };
  return { tone: "teal", text: `Sisa kuota ${e.sisa_kuota} dari ${e.kuota}` };
}

export const EVENT_IMAGES: Record<string, string> = {
  Seminar: "https://images.unsplash.com/photo-1758270704286-83476deb3bd1?crop=entropy&cs=srgb&fm=jpg&q=70&w=1400",
  Workshop: "https://images.unsplash.com/photo-1576085898323-218337e3e43c?crop=entropy&cs=srgb&fm=jpg&q=70&w=1400",
  default: "https://images.unsplash.com/photo-1758270704025-0e1a1793e1ca?crop=entropy&cs=srgb&fm=jpg&q=70&w=1400",
};

export default function EventCard({ event, showDate = false, extra }: { event: EventOut; showDate?: boolean; extra?: React.ReactNode }) {
  const st = quotaStatus(event);
  return (
    <Link
      to={`/event/${event.id}`}
      data-testid={`event-card-${event.id}`}
      className="mp-card group flex items-center gap-4 p-4 transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-[#BED0EB] hover:shadow-md hover:shadow-navy/5"
    >
      <div className="min-w-0 flex-1">
        <p className="font-bold text-ink" data-testid="event-card-title">{event.nama_event}</p>
        <p className="mt-1 text-xs text-slate-mp">
          {showDate && `${fmtTglBulan(event.tanggal_mulai)} · `}
          {fmtRentangJam(event.tanggal_mulai, event.tanggal_selesai)}, {event.lokasi_kampus}
        </p>
        <StatusText tone={st.tone} className="mt-1.5" testId="event-card-status">
          <span className={cn(st.tone === "teal" && "text-teal-mp")}>{event.kategori}</span> <span className="opacity-60">|</span> {st.text}
        </StatusText>
        {extra}
      </div>
      <ChevronRight className="h-5 w-5 shrink-0 text-[#AFC0DA] transition-transform group-hover:translate-x-0.5 group-hover:text-navy" />
    </Link>
  );
}
