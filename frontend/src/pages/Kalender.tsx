import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { id as idLocale } from "date-fns/locale";
import { CalendarX2, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import EventCard from "@/components/EventCard";
import { CardSkeleton, EmptyState, ErrorNote, PageHeader } from "@/components/common";
import { useKategori, useToday } from "@/hooks/useMe";
import { apiGet } from "@/lib/api";
import type { EventOut } from "@/lib/types";
import { BULAN, HARI_SINGKAT, dateToKey, fmtHariTanggal, fmtKeyHari, isoDateKey, keyToDate } from "@/lib/format";
import { cn } from "@/lib/utils";

function weekOf(key: string): string[] {
  const d = keyToDate(key);
  const monday = new Date(d);
  monday.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => {
    const x = new Date(monday);
    x.setDate(monday.getDate() + i);
    return dateToKey(x);
  });
}

function addDays(key: string, n: number): string {
  const d = keyToDate(key);
  d.setDate(d.getDate() + n);
  return dateToKey(d);
}

export default function Kalender() {
  const today = useToday();
  const [selected, setSelected] = useState<string | null>(null);
  const sel = selected ?? today;
  const [month, setMonth] = useState<Date | undefined>(undefined);
  const [q, setQ] = useState("");
  const [kat, setKat] = useState("semua");
  const events = useQuery({ queryKey: ["events"], queryFn: () => apiGet<EventOut[]>("/events") });
  const kategori = useKategori();

  const filtered = useMemo(() => (events.data ?? []).filter((e) => kat === "semua" || e.id_kategori === kat), [events.data, kat]);
  const byDate = useMemo(() => {
    const m: Record<string, EventOut[]> = {};
    for (const e of filtered) (m[isoDateKey(e.tanggal_mulai)] ??= []).push(e);
    return m;
  }, [filtered]);
  const query = q.trim().toLowerCase();
  const results = query
    ? filtered.filter((e) => e.nama_event.toLowerCase().includes(query) || fmtHariTanggal(e.tanggal_mulai).toLowerCase().includes(query) || isoDateKey(e.tanggal_mulai).includes(query))
    : byDate[sel] ?? [];
  const upcoming = filtered.filter((e) => e.status_pendaftaran !== "selesai" && isoDateKey(e.tanggal_mulai) > sel).slice(0, 3);
  const week = weekOf(sel);
  const selDate = keyToDate(sel);
  const eventDays = Object.keys(byDate).map(keyToDate);

  const pick = (key: string) => {
    setSelected(key);
    setMonth(keyToDate(key));
    setQ("");
  };

  return (
    <div>
      <PageHeader title="Kalender event" subtitle={<span data-testid="calendar-month-label">{BULAN[selDate.getMonth()]} {selDate.getFullYear()}</span>} />

      <div className="relative mb-4">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8E9EB8]" />
        <Input data-testid="calendar-search-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nama atau tanggal event" className="mp-input pl-10" />
      </div>

      <div className="mb-5 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]" data-testid="category-filter">
        {[{ id: "semua", nama_kategori: "Semua" }, ...(kategori.data ?? [])].map((k) => (
          <button
            key={k.id}
            data-testid={`category-pill-${k.id}`}
            onClick={() => setKat(k.id)}
            className={cn(
              "whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors",
              kat === k.id ? "border-navy bg-navy text-white" : "border-line bg-white text-ink-soft hover:border-[#BED0EB]",
            )}
          >
            {k.nama_kategori}
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
        {/* Desktop: month calendar */}
        <div className="hidden lg:block">
          <div className="mp-card sticky top-24 p-3" data-testid="month-calendar">
            <Calendar
              mode="single"
              selected={selDate}
              onSelect={(d: Date | undefined) => d && pick(dateToKey(d))}
              month={month ?? selDate}
              onMonthChange={setMonth}
              locale={idLocale}
              weekStartsOn={1}
              modifiers={{ adaEvent: eventDays }}
              modifiersClassNames={{ adaEvent: "mp-has-event" }}
              className="w-full [--cell-size:2.6rem]"
            />
            <p className="mt-2 flex items-center gap-2 px-2 text-xs text-slate-mp">
              <span className="h-1.5 w-1.5 rounded-full bg-teal-mp" /> Tanggal dengan event
            </p>
          </div>
        </div>

        <div className="min-w-0">
          {/* Mobile/tablet: week strip as in the design */}
          <div className="mp-card mb-5 p-3 lg:hidden" data-testid="week-strip">
            <div className="flex items-center gap-1">
              <button data-testid="week-prev-button" aria-label="Minggu sebelumnya" onClick={() => pick(addDays(sel, -7))} className="flex h-9 w-7 items-center justify-center rounded-lg text-slate-mp hover:bg-navy-muted hover:text-navy">
                <ChevronLeft className="h-4 w-4" />
              </button>
              <div className="grid flex-1 grid-cols-7 text-center">
                {week.map((key, i) => {
                  const active = key === sel;
                  const has = !!byDate[key];
                  return (
                    <button key={key} data-testid={`week-day-${key}`} onClick={() => pick(key)} className="flex flex-col items-center gap-1.5 py-1">
                      <span className="text-[11px] font-medium text-slate-mp">{HARI_SINGKAT[i]}</span>
                      <span className={cn("flex h-9 w-9 items-center justify-center rounded-full text-sm font-semibold transition-all", active ? "bg-navy font-bold text-white shadow-md shadow-navy/25" : "text-ink-soft hover:bg-[#E2EAF5]", key === today && !active && "ring-1 ring-navy/40")}>
                        {keyToDate(key).getDate()}
                      </span>
                      <span className={cn("h-1 w-1 rounded-full", has ? (active ? "bg-navy" : "bg-teal-mp") : "bg-transparent")} />
                    </button>
                  );
                })}
              </div>
              <button data-testid="week-next-button" aria-label="Minggu berikutnya" onClick={() => pick(addDays(sel, 7))} className="flex h-9 w-7 items-center justify-center rounded-lg text-slate-mp hover:bg-navy-muted hover:text-navy">
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h2 data-testid="selected-date-heading" className="font-bold text-ink">
              {query ? `Hasil pencarian "${q.trim()}"` : fmtKeyHari(sel)}
            </h2>
            {!query && sel !== today && (
              <button data-testid="calendar-today-button" onClick={() => pick(today)} className="text-xs font-semibold text-navy hover:underline">
                Hari ini
              </button>
            )}
          </div>

          {events.isLoading && <CardSkeleton rows={2} />}
          {events.isError && <ErrorNote message="Kalender event belum dapat dimuat. Coba muat ulang halaman." />}
          {!events.isLoading && !events.isError && (
            <div className="space-y-3" data-testid="event-list">
              {results.map((e) => (
                <EventCard key={e.id} event={e} showDate={!!query} />
              ))}
              {results.length === 0 && (
                <EmptyState
                  testId="calendar-empty"
                  icon={<CalendarX2 className="h-6 w-6" />}
                  title={query ? "Event tidak ditemukan" : "Belum ada event pada tanggal ini"}
                  description={query ? "Coba kata kunci lain, misalnya nama event atau nama hari." : "Pilih tanggal lain untuk melihat jadwal event kampus."}
                />
              )}
              {!query && results.length === 0 && upcoming.length > 0 && (
                <div className="pt-3">
                  <p className="mb-2 text-xs font-bold uppercase tracking-[0.14em] text-slate-mp">Event terdekat</p>
                  <div className="space-y-3">
                    {upcoming.map((e) => (
                      <EventCard key={e.id} event={e} showDate />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
