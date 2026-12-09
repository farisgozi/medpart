import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BarChart3, Download, Filter } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CardSkeleton, EmptyState, ErrorNote, PageHeader } from "@/components/common";
import { useKategori } from "@/hooks/useMe";
import { apiGet } from "@/lib/api";
import type { RekapOut } from "@/lib/types";
import { fmtTanggal } from "@/lib/format";
import { toast } from "sonner";

interface Filters {
  dari: string;
  sampai: string;
  kategori: string;
}

function toCsv(d: RekapOut): string {
  const esc = (v: string | number) => `"${String(v).replaceAll('"', '""')}"`;
  const head = ["Nama Event", "Kategori", "Penyelenggara", "Tanggal", "Kuota", "Pendaftar", "Check-in", "Hadir", "Tingkat Kehadiran (%)"];
  const rows = d.per_event.map((e) => [e.nama_event, e.kategori, e.nama_organisasi, fmtTanggal(e.tanggal_mulai), e.kuota, e.pendaftar, e.check_in, e.hadir, e.tingkat_kehadiran]);
  const r = d.ringkasan;
  rows.push([]);
  rows.push(["TOTAL", "", "", "", r.total_kuota, r.total_pendaftar, r.total_check_in, r.total_hadir, r.tingkat_kehadiran]);
  return "\uFEFF" + [head, ...rows].map((row) => row.map(esc).join(",")).join("\n");
}

export default function AdminRekap() {
  const kategori = useKategori();
  const [draft, setDraft] = useState<Filters>({ dari: "", sampai: "", kategori: "semua" });
  const [applied, setApplied] = useState<Filters>(draft);
  const qs = new URLSearchParams();
  if (applied.dari) qs.set("dari", applied.dari);
  if (applied.sampai) qs.set("sampai", applied.sampai);
  if (applied.kategori !== "semua") qs.set("kategori", applied.kategori);
  const q = useQuery({ queryKey: ["admin-rekap", qs.toString()], queryFn: () => apiGet<RekapOut>(`/admin/rekap${qs.size ? `?${qs}` : ""}`) });
  const d = q.data;

  const download = () => {
    if (!d) return;
    const blob = new Blob([toCsv(d)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `rekap-event-medpart${applied.dari ? `-${applied.dari}` : ""}${applied.sampai ? `-${applied.sampai}` : ""}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast.success("Rekapitulasi diunduh");
  };

  const katLabel = (v: string) => (v === "semua" ? "Semua kategori" : kategori.data?.find((k) => k.id === v)?.nama_kategori ?? "Kategori");
  const chart = (d?.per_event ?? []).slice(0, 10).reverse().map((e) => ({ name: e.nama_event.length > 18 ? `${e.nama_event.slice(0, 17)}…` : e.nama_event, Pendaftar: e.pendaftar, Hadir: e.hadir }));

  return (
    <div>
      <PageHeader
        title="Rekapitulasi event"
        subtitle="Statistik pendaftar dan kehadiran berdasarkan periode atau kategori"
        action={
          <Button className="mp-btn gap-2" onClick={download} disabled={!d || d.per_event.length === 0} data-testid="rekap-download-button">
            <Download className="h-4 w-4" /> Unduh rekapitulasi (CSV)
          </Button>
        }
      />
      <form
        className="mp-card mb-6 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto] lg:items-end"
        data-testid="rekap-filter-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (draft.dari && draft.sampai && draft.dari > draft.sampai) return toast.error("Tanggal awal harus sebelum tanggal akhir");
          setApplied(draft);
        }}
      >
        <div className="space-y-1.5">
          <Label htmlFor="rekap-dari">Dari tanggal</Label>
          <Input id="rekap-dari" type="date" className="mp-input" value={draft.dari} onChange={(e) => setDraft({ ...draft, dari: e.target.value })} data-testid="rekap-from-input" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="rekap-sampai">Sampai tanggal</Label>
          <Input id="rekap-sampai" type="date" className="mp-input" value={draft.sampai} onChange={(e) => setDraft({ ...draft, sampai: e.target.value })} data-testid="rekap-to-input" />
        </div>
        <div className="space-y-1.5">
          <Label>Kategori</Label>
          <Select value={draft.kategori} onValueChange={(v: string) => setDraft({ ...draft, kategori: v })}>
            <SelectTrigger className="mp-input w-full" data-testid="rekap-category-select">
              <SelectValue>{(v: unknown) => katLabel(String(v ?? "semua"))}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="semua">Semua kategori</SelectItem>
              {(kategori.data ?? []).map((k) => (
                <SelectItem key={k.id} value={k.id} data-testid={`rekap-category-${k.id}`}>{k.nama_kategori}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button type="submit" className="mp-btn gap-2" data-testid="rekap-apply-button">
          <Filter className="h-4 w-4" /> Lihat rekap
        </Button>
      </form>

      {q.isLoading && <CardSkeleton rows={3} />}
      {q.isError && <ErrorNote message="Rekapitulasi gagal diolah. Coba lagi beberapa saat." />}
      {d && d.per_event.length === 0 && <EmptyState testId="rekap-empty" icon={<BarChart3 className="h-6 w-6" />} title="Belum ada data" description="Tidak ada event pada periode atau kategori yang dipilih." />}
      {d && d.per_event.length > 0 && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="rekap-summary">
            {[
              { k: "event", l: "Jumlah event", v: d.ringkasan.jumlah_event },
              { k: "pendaftar", l: "Total pendaftar", v: d.ringkasan.total_pendaftar.toLocaleString("id-ID"), s: `${d.ringkasan.keterisian_kuota}% kuota terisi` },
              { k: "hadir", l: "Total hadir", v: d.ringkasan.total_hadir.toLocaleString("id-ID"), s: `${d.ringkasan.total_check_in} check-in` },
              { k: "kehadiran", l: "Tingkat kehadiran", v: `${d.ringkasan.tingkat_kehadiran}%` },
            ].map((c) => (
              <div key={c.k} className="mp-card p-4" data-testid={`rekap-metric-${c.k}`}>
                <p className="text-xs font-medium text-slate-mp">{c.l}</p>
                <p className="mt-1 text-2xl font-extrabold tracking-tight text-navy sm:text-3xl">{c.v}</p>
                {c.s && <p className="mt-0.5 text-[11px] text-slate-mp">{c.s}</p>}
              </div>
            ))}
          </div>

          <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
            <div className="mp-card p-4" data-testid="rekap-chart">
              <p className="mb-3 font-bold text-ink">Pendaftar vs hadir per event</p>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chart} margin={{ left: 16, right: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2EAF5" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: "#5A6A8C" }} interval={0} angle={-20} textAnchor="end" height={56} />
                    <YAxis tick={{ fontSize: 11, fill: "#5A6A8C" }} />
                    <Tooltip contentStyle={{ borderRadius: 12, borderColor: "#D8E2F0", fontSize: 12 }} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="Pendaftar" fill="#1E4A8F" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="Hadir" fill="#0F766E" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="mp-card overflow-hidden" data-testid="rekap-category-table">
              <p className="px-4 pt-4 font-bold text-ink">Per kategori</p>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Kategori</TableHead>
                    <TableHead className="text-right">Event</TableHead>
                    <TableHead className="text-right">Pendaftar</TableHead>
                    <TableHead className="text-right">Hadir</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {d.per_kategori.map((k) => (
                    <TableRow key={k.kategori}>
                      <TableCell className="font-semibold">{k.kategori}</TableCell>
                      <TableCell className="text-right">{k.jumlah_event}</TableCell>
                      <TableCell className="text-right">{k.pendaftar}</TableCell>
                      <TableCell className="text-right">{k.hadir}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>

          <div className="mp-card overflow-hidden" data-testid="rekap-event-table">
            <p className="px-4 pt-4 font-bold text-ink">Detail per event</p>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Event</TableHead>
                  <TableHead className="hidden md:table-cell">Tanggal</TableHead>
                  <TableHead className="text-right">Kuota</TableHead>
                  <TableHead className="text-right">Pendaftar</TableHead>
                  <TableHead className="hidden text-right sm:table-cell">Check-in</TableHead>
                  <TableHead className="text-right">Hadir</TableHead>
                  <TableHead className="text-right">%</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {d.per_event.map((e) => (
                  <TableRow key={e.id} data-testid={`rekap-row-${e.id}`}>
                    <TableCell>
                      <p className="font-semibold text-ink">{e.nama_event}</p>
                      <p className="text-xs text-slate-mp">{e.kategori} · {e.nama_organisasi}</p>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">{fmtTanggal(e.tanggal_mulai)}</TableCell>
                    <TableCell className="text-right">{e.kuota}</TableCell>
                    <TableCell className="text-right">{e.pendaftar}</TableCell>
                    <TableCell className="hidden text-right sm:table-cell">{e.check_in}</TableCell>
                    <TableCell className="text-right">{e.hadir}</TableCell>
                    <TableCell className="text-right font-semibold text-navy">{e.tingkat_kehadiran}%</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}
    </div>
  );
}
