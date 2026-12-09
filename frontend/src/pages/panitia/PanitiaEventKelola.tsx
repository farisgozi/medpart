import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { FileBadge, Loader2, Maximize2, Search, UserSearch } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import EventForm from "@/components/EventForm";
import { BackLink, CardSkeleton, EmptyState, ErrorNote, KeyValue, PageHeader, Pill } from "@/components/common";
import { apiGet, apiPost, apiPut, errorMessage } from "@/lib/api";
import type { EventInput, EventOut, EventQr, PenangananIn, PendaftaranOut } from "@/lib/types";
import { fmtHariTanggal, fmtJam, fmtRentangJam, fmtTglJam, windowState } from "@/lib/format";
import { cn } from "@/lib/utils";

function hadirPill(p: PendaftaranOut) {
  if (p.kehadiran.status_hadir === "hadir") return <Pill tone="green">Hadir</Pill>;
  if (p.kehadiran.status_hadir === "check_in") return <Pill tone="amber">Check-in</Pill>;
  return <Pill tone="slate">Belum</Pill>;
}

const TINDAKAN: Record<string, string> = { check_in: "Check-in manual", check_out: "Check-out manual", catatan: "Catatan kendala" };

function HandleDialog({ eventId, p, onClose }: { eventId: string; p: PendaftaranOut; onClose: () => void }) {
  const qc = useQueryClient();
  const [catatan, setCatatan] = useState("");
  const act = useMutation({
    mutationFn: (b: PenangananIn) => apiPost<PendaftaranOut>(`/panitia/events/${eventId}/peserta/${p.id}/penanganan`, b),
    onSuccess: (r, b) => {
      toast.success("Kendala tertangani", { description: `${TINDAKAN[b.tindakan]} untuk ${r.nama} tercatat` });
      qc.invalidateQueries({ queryKey: ["panitia-peserta", eventId] });
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const run = (tindakan: PenangananIn["tindakan"]) => {
    if (catatan.trim().length < 3) return toast.error("Tuliskan catatan penanganan (minimal 3 karakter)");
    act.mutate({ tindakan, catatan: catatan.trim() });
  };
  const k = p.kehadiran;
  return (
    <Dialog open onOpenChange={(o: boolean) => !o && onClose()}>
      <DialogContent data-testid="handle-dialog" className="max-w-md">
        <DialogHeader>
          <DialogTitle>Tangani kendala kehadiran</DialogTitle>
          <DialogDescription>Periksa identitas peserta sebelum mencatat kehadiran manual.</DialogDescription>
        </DialogHeader>
        <div className="rounded-xl bg-page p-3">
          <KeyValue label="Nama" value={p.nama} testId="handle-name" />
          <KeyValue label="NIM" value={p.nim} />
          <KeyValue label="Tiket" value={<span className="font-mono">{p.kode_tiket}</span>} />
          <KeyValue label="Check-in" value={k.waktu_check_in ? fmtJam(k.waktu_check_in) : "-"} />
          <KeyValue label="Check-out" value={k.waktu_check_out ? fmtJam(k.waktu_check_out) : "-"} />
        </div>
        {k.penanganan.length > 0 && (
          <div className="max-h-28 space-y-1 overflow-y-auto text-xs" data-testid="handle-history">
            {k.penanganan.map((h, i) => (
              <p key={i} className="text-slate-mp">
                <span className="font-semibold text-ink">{fmtTglJam(h.waktu)}</span> · {TINDAKAN[h.tindakan] ?? h.tindakan} oleh {h.oleh}: {h.catatan}
              </p>
            ))}
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="handle-note">Catatan penanganan</Label>
          <Textarea id="handle-note" data-testid="handle-note-input" value={catatan} onChange={(e) => setCatatan(e.target.value)} className="rounded-xl border-line" placeholder="Contoh: kamera HP peserta rusak, identitas dicek dengan KTM" />
        </div>
        <DialogFooter className="flex-col gap-2 sm:flex-col">
          {!k.waktu_check_in && (
            <Button className="mp-btn w-full" disabled={act.isPending} onClick={() => run("check_in")} data-testid="handle-checkin-button">
              {act.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Catat check-in manual
            </Button>
          )}
          {k.waktu_check_in && !k.waktu_check_out && (
            <Button className="mp-btn w-full" disabled={act.isPending} onClick={() => run("check_out")} data-testid="handle-checkout-button">
              {act.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Catat check-out manual
            </Button>
          )}
          <Button variant="outline" className="mp-btn w-full" disabled={act.isPending} onClick={() => run("catatan")} data-testid="handle-note-button">
            Simpan catatan saja
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PesertaTab({ event }: { event: EventOut }) {
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [handling, setHandling] = useState<PendaftaranOut | null>(null);
  const list = useQuery({
    queryKey: ["panitia-peserta", event.id, term],
    queryFn: () => apiGet<PendaftaranOut[]>(`/panitia/events/${event.id}/peserta${term ? `?q=${encodeURIComponent(term)}` : ""}`),
  });
  const rows = list.data ?? [];
  const ci = rows.filter((r) => r.kehadiran.waktu_check_in).length;
  const hadir = rows.filter((r) => r.kehadiran.status_hadir === "hadir").length;
  return (
    <div className="space-y-4">
      {!term && (
        <div className="grid grid-cols-3 gap-3">
          {[["Terdaftar", rows.length], ["Check-in", ci], ["Hadir", hadir]].map(([l, v]) => (
            <div key={l} className="mp-card p-3 text-center" data-testid={`peserta-stat-${String(l).toLowerCase()}`}>
              <p className="text-2xl font-extrabold text-navy">{v}</p>
              <p className="text-xs text-slate-mp">{l}</p>
            </div>
          ))}
        </div>
      )}
      <form onSubmit={(e) => { e.preventDefault(); setTerm(q.trim()); }} className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8E9EB8]" />
          <Input data-testid="peserta-search-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nama, NIM, atau kode tiket" className="mp-input pl-10" />
        </div>
        <Button type="submit" className="mp-btn" data-testid="peserta-search-button">Periksa</Button>
      </form>
      {list.isLoading && <CardSkeleton rows={2} />}
      {list.isError && <ErrorNote />}
      {list.data && rows.length === 0 && (
        <EmptyState testId="peserta-empty" icon={<UserSearch className="h-6 w-6" />} title={term ? "Peserta tidak ditemukan" : "Belum ada pendaftar"} description={term ? "Pastikan NIM atau kode tiket sesuai dengan data pendaftaran." : "Peserta yang mendaftar akan tampil di sini."} />
      )}
      {rows.length > 0 && (
        <div className="mp-card overflow-hidden">
          <Table data-testid="peserta-table">
            <TableHeader>
              <TableRow className="bg-page/60">
                <TableHead>Peserta</TableHead>
                <TableHead className="hidden sm:table-cell">Tiket</TableHead>
                <TableHead className="hidden md:table-cell">Check-in</TableHead>
                <TableHead className="hidden md:table-cell">Check-out</TableHead>
                <TableHead>Status</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((p) => (
                <TableRow key={p.id} data-testid={`peserta-row-${p.id}`}>
                  <TableCell>
                    <p className="font-semibold text-ink">{p.nama}</p>
                    <p className="text-xs text-slate-mp">{p.nim}</p>
                  </TableCell>
                  <TableCell className="hidden font-mono text-xs sm:table-cell">{p.kode_tiket}</TableCell>
                  <TableCell className="hidden md:table-cell">{p.kehadiran.waktu_check_in ? fmtJam(p.kehadiran.waktu_check_in) : "-"}</TableCell>
                  <TableCell className="hidden md:table-cell">{p.kehadiran.waktu_check_out ? fmtJam(p.kehadiran.waktu_check_out) : "-"}</TableCell>
                  <TableCell>{hadirPill(p)}</TableCell>
                  <TableCell className="text-right">
                    <Button size="sm" variant="outline" className="rounded-lg" onClick={() => setHandling(p)} data-testid={`peserta-handle-${p.id}`}>
                      Tangani
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {handling && <HandleDialog eventId={event.id} p={handling} onClose={() => setHandling(null)} />}
    </div>
  );
}

function QrCard({ title, payload, kode, start, end, testId, onFull }: { title: string; payload: string; kode: string; start: string; end: string; testId: string; onFull: () => void }) {
  const st = windowState(start, end);
  return (
    <div className="mp-card flex flex-col items-center p-5 text-center" data-testid={testId}>
      <p className="font-bold text-ink">{title}</p>
      <p className="text-xs text-slate-mp">{fmtRentangJam(start, end)} WIB</p>
      <div className="my-4 rounded-xl border border-line bg-white p-3">
        <QRCodeSVG value={payload} size={176} fgColor="#111C34" />
      </div>
      <p className="text-xs text-slate-mp">Kode manual</p>
      <p className="font-mono text-2xl font-bold tracking-[0.3em] text-navy" data-testid={`${testId}-code`}>{kode}</p>
      <div className="mt-2">{st === "dibuka" ? <Pill tone="green">Sedang dibuka</Pill> : st === "belum" ? <Pill tone="amber">Belum dibuka</Pill> : <Pill tone="slate">Ditutup</Pill>}</div>
      <Button variant="outline" size="sm" className="mt-4 rounded-lg" onClick={onFull} data-testid={`${testId}-fullscreen`}>
        <Maximize2 className="h-3.5 w-3.5" /> Tampilkan layar penuh
      </Button>
    </div>
  );
}

function QrTab({ event }: { event: EventOut }) {
  const q = useQuery({ queryKey: ["panitia-qr", event.id], queryFn: () => apiGet<EventQr>(`/panitia/events/${event.id}/qr`) });
  const [full, setFull] = useState<"in" | "out" | null>(null);
  if (q.isLoading) return <CardSkeleton rows={1} />;
  if (q.isError || !q.data) return <ErrorNote />;
  const d = q.data;
  const isIn = full === "in";
  return (
    <div>
      <p className="mb-4 text-sm text-slate-mp">Tampilkan QR di layar/proyektor lokasi. Peserta memindai dari menu Absensi; kode manual untuk peserta yang kameranya bermasalah.</p>
      <div className="grid gap-4 md:grid-cols-2">
        <QrCard title="QR Check-In" payload={d.checkin_payload} kode={d.checkin_kode} start={d.checkin_mulai} end={d.checkin_selesai} testId="qr-checkin-card" onFull={() => setFull("in")} />
        <QrCard title="QR Check-Out" payload={d.checkout_payload} kode={d.checkout_kode} start={d.checkout_mulai} end={d.checkout_selesai} testId="qr-checkout-card" onFull={() => setFull("out")} />
      </div>
      <Dialog open={!!full} onOpenChange={(o: boolean) => !o && setFull(null)}>
        <DialogContent data-testid="qr-fullscreen-dialog" className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{isIn ? "Check-In" : "Check-Out"} · {d.nama_event}</DialogTitle>
            <DialogDescription>{isIn ? fmtRentangJam(d.checkin_mulai, d.checkin_selesai) : fmtRentangJam(d.checkout_mulai, d.checkout_selesai)} WIB · Buka Medpart → Absensi → Pindai QR</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col items-center py-2">
            <QRCodeSVG value={isIn ? d.checkin_payload : d.checkout_payload} size={340} fgColor="#111C34" className="h-auto w-full max-w-[340px]" />
            <p className="mt-4 font-mono text-4xl font-bold tracking-[0.35em] text-navy">{isIn ? d.checkin_kode : d.checkout_kode}</p>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function PanitiaEventKelola() {
  const { id } = useParams();
  const qc = useQueryClient();
  const [tab, setTab] = useState("peserta");
  const ev = useQuery({ queryKey: ["panitia-event", id], queryFn: () => apiGet<EventOut>(`/panitia/events/${id}`), enabled: !!id });
  const save = useMutation({
    mutationFn: (b: EventInput) => apiPut<EventOut>(`/panitia/events/${id}`, b),
    onSuccess: (d) => {
      qc.setQueryData(["panitia-event", id], d);
      for (const k of [["panitia-events"], ["events"], ["event", id], ["panitia-qr", id]]) qc.invalidateQueries({ queryKey: k });
      toast.success("Perubahan event berhasil disimpan");
    },
    onError: (e) => toast.error("Perubahan gagal disimpan", { description: errorMessage(e) }),
  });

  if (ev.isLoading) return <CardSkeleton rows={3} />;
  if (ev.isError || !ev.data)
    return (
      <div>
        <BackLink to="/panitia/event" />
        <EmptyState testId="panitia-event-not-found" title="Event tidak ditemukan" description="Event ini bukan milik organisasi kamu atau sudah tidak tersedia." />
      </div>
    );
  const e = ev.data;
  return (
    <div>
      <BackLink to="/panitia/event" label="Kelola event" />
      <PageHeader
        title={e.nama_event}
        subtitle={`${fmtHariTanggal(e.tanggal_mulai)} · ${fmtRentangJam(e.tanggal_mulai, e.tanggal_selesai)} · ${e.terdaftar}/${e.kuota} peserta`}
        testId="panitia-event-title"
        action={
          <Link to={`/panitia/sertifikat?event=${e.id}`} className={cn(buttonVariants({ variant: "outline" }), "mp-btn gap-2")} data-testid="panitia-event-certificate-link">
            <FileBadge className="h-4 w-4" /> E-sertifikat
          </Link>
        }
      />
      <Tabs value={tab} onValueChange={(v) => setTab(String(v))}>
        <TabsList className="mb-5" data-testid="panitia-event-tabs">
          <TabsTrigger value="peserta" data-testid="tab-peserta">Peserta & kehadiran</TabsTrigger>
          <TabsTrigger value="qr" data-testid="tab-qr">QR absensi</TabsTrigger>
          <TabsTrigger value="info" data-testid="tab-info">Ubah event</TabsTrigger>
        </TabsList>
        <TabsContent value="peserta"><PesertaTab event={e} /></TabsContent>
        <TabsContent value="qr"><QrTab event={e} /></TabsContent>
        <TabsContent value="info">
          <div className="mp-card p-5 sm:p-6">
            <EventForm initial={e} submitting={save.isPending} submitLabel="Simpan perubahan" onSubmit={(b) => save.mutate(b)} testPrefix="edit-event-form" />
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
