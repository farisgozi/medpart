import { useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useKategori } from "@/hooks/useMe";
import type { EventInput } from "@/lib/types";
import { isoToLocalInput, isoToTimeInput } from "@/lib/format";

interface Initial {
  nama_event: string;
  deskripsi: string;
  id_kategori: string;
  tanggal_mulai: string;
  tanggal_selesai: string;
  lokasi_kampus: string;
  gedung: string;
  lantai: string;
  nama_ruangan: string;
  kuota: number;
  checkin_mulai: string;
  checkin_selesai: string;
  checkout_mulai: string;
  checkout_selesai: string;
}

interface FormState {
  nama_event: string;
  deskripsi: string;
  id_kategori: string;
  mulai: string;
  selesai: string;
  lokasi_kampus: string;
  gedung: string;
  lantai: string;
  nama_ruangan: string;
  kuota: string;
  ci_mulai: string;
  ci_selesai: string;
  co_mulai: string;
  co_selesai: string;
}

const EMPTY: FormState = {
  nama_event: "", deskripsi: "", id_kategori: "", mulai: "", selesai: "", lokasi_kampus: "", gedung: "", lantai: "",
  nama_ruangan: "", kuota: "", ci_mulai: "", ci_selesai: "", co_mulai: "", co_selesai: "",
};

const LABELS: Record<keyof FormState, string> = {
  nama_event: "Nama event", deskripsi: "Deskripsi", id_kategori: "Kategori", mulai: "Mulai", selesai: "Selesai",
  lokasi_kampus: "Lokasi kampus", gedung: "Gedung", lantai: "Lantai", nama_ruangan: "Ruangan", kuota: "Kuota",
  ci_mulai: "Check-in dibuka", ci_selesai: "Check-in ditutup", co_mulai: "Check-out dibuka", co_selesai: "Check-out ditutup",
};

function shift(hhmm: string, minutes: number): string {
  const [h, m] = hhmm.split(":").map(Number);
  const t = Math.min(Math.max(h * 60 + m + minutes, 0), 23 * 60 + 59);
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

function fromInitial(i?: Initial): FormState {
  if (!i) return EMPTY;
  return {
    nama_event: i.nama_event, deskripsi: i.deskripsi, id_kategori: i.id_kategori, mulai: isoToLocalInput(i.tanggal_mulai),
    selesai: isoToLocalInput(i.tanggal_selesai), lokasi_kampus: i.lokasi_kampus, gedung: i.gedung, lantai: i.lantai,
    nama_ruangan: i.nama_ruangan, kuota: String(i.kuota), ci_mulai: isoToTimeInput(i.checkin_mulai),
    ci_selesai: isoToTimeInput(i.checkin_selesai), co_mulai: isoToTimeInput(i.checkout_mulai), co_selesai: isoToTimeInput(i.checkout_selesai),
  };
}

export default function EventForm({
  initial, submitting, submitLabel, onSubmit, testPrefix = "event-form",
}: {
  initial?: Initial;
  submitting: boolean;
  submitLabel: string;
  onSubmit: (input: EventInput) => void;
  testPrefix?: string;
}) {
  const [f, setF] = useState<FormState>(() => fromInitial(initial));
  const kategori = useKategori();
  const set = (k: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((s) => ({ ...s, [k]: e.target.value }));

  const setMulai = (v: string) =>
    setF((s) => {
      const t = v.slice(11, 16);
      const next = { ...s, mulai: v };
      if (t && !s.ci_mulai) next.ci_mulai = shift(t, -15);
      if (t && !s.ci_selesai) next.ci_selesai = shift(t, 15);
      return next;
    });
  const setSelesai = (v: string) =>
    setF((s) => {
      const t = v.slice(11, 16);
      const next = { ...s, selesai: v };
      if (t && !s.co_mulai) next.co_mulai = t;
      if (t && !s.co_selesai) next.co_selesai = shift(t, 15);
      return next;
    });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const missing = (Object.keys(LABELS) as (keyof FormState)[]).filter((k) => !String(f[k]).trim());
    if (missing.length) {
      toast.error("Data belum lengkap", { description: `Lengkapi: ${missing.map((k) => LABELS[k]).join(", ")}` });
      return;
    }
    const kuota = Number(f.kuota);
    if (!Number.isInteger(kuota) || kuota < 1) {
      toast.error("Kuota harus berupa angka minimal 1");
      return;
    }
    const d1 = f.mulai.slice(0, 10);
    const d2 = f.selesai.slice(0, 10);
    onSubmit({
      nama_event: f.nama_event.trim(), deskripsi: f.deskripsi.trim(), id_kategori: f.id_kategori,
      tanggal_mulai: f.mulai, tanggal_selesai: f.selesai, lokasi_kampus: f.lokasi_kampus.trim(), gedung: f.gedung.trim(),
      lantai: f.lantai.trim(), nama_ruangan: f.nama_ruangan.trim(), kuota,
      checkin_mulai: `${d1}T${f.ci_mulai}`, checkin_selesai: `${d1}T${f.ci_selesai}`,
      checkout_mulai: `${d2}T${f.co_mulai}`, checkout_selesai: `${d2}T${f.co_selesai}`,
    });
  };

  const katLabel = (v: string) => kategori.data?.find((k) => k.id === v)?.nama_kategori ?? "Pilih kategori";

  return (
    <form onSubmit={submit} className="space-y-6" data-testid={testPrefix} noValidate>
      <section className="space-y-4">
        <h3 className="text-sm font-bold uppercase tracking-[0.12em] text-navy">Informasi event</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor={`${testPrefix}-nama`}>Nama event</Label>
            <Input id={`${testPrefix}-nama`} data-testid={`${testPrefix}-nama`} className="mp-input" value={f.nama_event} onChange={set("nama_event")} placeholder="Contoh: Seminar Karier Digital" />
          </div>
          <div className="space-y-1.5">
            <Label>Kategori</Label>
            <Select value={f.id_kategori} onValueChange={(v: string) => setF((s) => ({ ...s, id_kategori: v }))}>
              <SelectTrigger data-testid={`${testPrefix}-kategori`} className="mp-input w-full">
                <SelectValue>{(v: unknown) => katLabel(String(v ?? ""))}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {(kategori.data ?? []).map((k) => (
                  <SelectItem key={k.id} value={k.id} data-testid={`${testPrefix}-kategori-${k.id}`}>
                    {k.nama_kategori}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`${testPrefix}-kuota`}>Kuota peserta</Label>
            <Input id={`${testPrefix}-kuota`} data-testid={`${testPrefix}-kuota`} className="mp-input" type="number" min={1} value={f.kuota} onChange={set("kuota")} placeholder="100" />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor={`${testPrefix}-deskripsi`}>Deskripsi</Label>
            <Textarea id={`${testPrefix}-deskripsi`} data-testid={`${testPrefix}-deskripsi`} className="min-h-24 rounded-xl border-line bg-white" value={f.deskripsi} onChange={set("deskripsi")} placeholder="Ceritakan tujuan dan isi event (minimal 10 karakter)" />
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <h3 className="text-sm font-bold uppercase tracking-[0.12em] text-navy">Tanggal & waktu</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor={`${testPrefix}-mulai`}>Mulai</Label>
            <Input id={`${testPrefix}-mulai`} data-testid={`${testPrefix}-mulai`} className="mp-input" type="datetime-local" value={f.mulai} onChange={(e) => setMulai(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`${testPrefix}-selesai`}>Selesai</Label>
            <Input id={`${testPrefix}-selesai`} data-testid={`${testPrefix}-selesai`} className="mp-input" type="datetime-local" value={f.selesai} onChange={(e) => setSelesai(e.target.value)} />
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <h3 className="text-sm font-bold uppercase tracking-[0.12em] text-navy">Lokasi</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          {([
            ["lokasi_kampus", "Lokasi kampus", "Kampus Meruya"],
            ["gedung", "Gedung", "Gedung A"],
            ["lantai", "Lantai", "3"],
            ["nama_ruangan", "Ruangan", "Ruang 301"],
          ] as const).map(([k, label, ph]) => (
            <div key={k} className="space-y-1.5">
              <Label htmlFor={`${testPrefix}-${k}`}>{label}</Label>
              <Input id={`${testPrefix}-${k}`} data-testid={`${testPrefix}-${k}`} className="mp-input" value={f[k]} onChange={set(k)} placeholder={ph} />
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <div>
          <h3 className="text-sm font-bold uppercase tracking-[0.12em] text-navy">Jadwal absensi QR</h3>
          <p className="mt-1 text-xs text-slate-mp">Check-in pada tanggal mulai, check-out pada tanggal selesai (WIB). Terisi otomatis dari jam event.</p>
        </div>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {([
            ["ci_mulai", "Check-in dibuka"],
            ["ci_selesai", "Check-in ditutup"],
            ["co_mulai", "Check-out dibuka"],
            ["co_selesai", "Check-out ditutup"],
          ] as const).map(([k, label]) => (
            <div key={k} className="space-y-1.5">
              <Label htmlFor={`${testPrefix}-${k}`}>{label}</Label>
              <Input id={`${testPrefix}-${k}`} data-testid={`${testPrefix}-${k}`} className="mp-input" type="time" value={f[k]} onChange={set(k)} />
            </div>
          ))}
        </div>
      </section>

      <Button type="submit" disabled={submitting} data-testid={`${testPrefix}-submit`} className="mp-btn w-full sm:w-auto sm:min-w-56">
        {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
        {submitLabel}
      </Button>
    </form>
  );
}
