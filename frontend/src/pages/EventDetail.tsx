import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Bell, BellOff, Bookmark, BookmarkCheck, CalendarClock, Loader2, Ticket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BackLink, CardSkeleton, EmptyState, KeyValue, Pill, StatusText } from "@/components/common";
import { EVENT_IMAGES, quotaStatus } from "@/components/EventCard";
import { useMe, useMyEventStatus } from "@/hooks/useMe";
import { apiDelete, apiGet, apiPost, apiPut, errorMessage } from "@/lib/api";
import type { DaftarIn, EventOut, FlagOut, PendaftaranOut, PengingatOut } from "@/lib/types";
import { fmtHariTanggal, fmtRentangJam, fmtTglJam } from "@/lib/format";
import { cn } from "@/lib/utils";

const REMINDERS = [
  { v: 15, label: "15 menit sebelum mulai" },
  { v: 60, label: "1 jam sebelum mulai" },
  { v: 1440, label: "1 hari sebelum mulai" },
] as const;

function RegisterDialog({ event, open, onOpenChange }: { event: EventOut; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { me } = useMe();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [f, setF] = useState<DaftarIn>({ nama: me?.nama ?? "", nim: me?.nim ?? "", program_studi: me?.program_studi ?? "", no_hp: "" });
  const [errors, setErrors] = useState<Partial<Record<keyof DaftarIn, string>>>({});
  const daftar = useMutation({
    mutationFn: (body: DaftarIn) => apiPost<PendaftaranOut>(`/events/${event.id}/daftar`, body),
    onSuccess: (p) => {
      for (const k of [["event", event.id], ["event-saya", event.id], ["events"], ["pendaftaran-saya"], ["bookmarks"], ["me"]]) qc.invalidateQueries({ queryKey: k });
      toast.success("Pendaftaran berhasil");
      navigate(`/tiket/${p.id}`, { state: { baru: true } });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const err: Partial<Record<keyof DaftarIn, string>> = {};
    if (f.nama.trim().length < 2) err.nama = "Nama wajib diisi";
    if (!/^\d{8,15}$/.test(f.nim)) err.nim = "NIM berupa 8–15 digit angka";
    if (f.program_studi.trim().length < 2) err.program_studi = "Program studi wajib diisi";
    if (!/^(\+62|62|0)8\d{7,12}$/.test(f.no_hp.replace(/[\s-]/g, ""))) err.no_hp = "Nomor HP tidak valid (contoh 081234567890)";
    setErrors(err);
    if (Object.keys(err).length) {
      toast.error("Data formulir belum sesuai");
      return;
    }
    daftar.mutate({ ...f, nama: f.nama.trim(), program_studi: f.program_studi.trim(), no_hp: f.no_hp.replace(/[\s-]/g, "") });
  };
  const field = (k: keyof DaftarIn, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div className="space-y-1.5">
      <Label htmlFor={`register-${k}`}>{label}</Label>
      <Input id={`register-${k}`} data-testid={`register-${k}-input`} className={cn("mp-input", errors[k] && "border-red-mp")} value={f[k]} onChange={(e) => setF((s) => ({ ...s, [k]: e.target.value }))} {...props} />
      {errors[k] && <p className="text-xs text-red-mp" data-testid={`register-${k}-error`}>{errors[k]}</p>}
    </div>
  );
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="register-dialog" className="max-w-md">
        <DialogHeader>
          <DialogTitle>Daftar event</DialogTitle>
          <DialogDescription>{event.nama_event} · {fmtHariTanggal(event.tanggal_mulai)}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3.5" noValidate>
          {field("nama", "Nama lengkap", { placeholder: "Nama sesuai KTM" })}
          {field("nim", "NIM", { placeholder: "418250100XX", inputMode: "numeric", readOnly: !!me?.nim })}
          {field("program_studi", "Program studi", { placeholder: "Teknik Informatika" })}
          {field("no_hp", "Nomor HP", { placeholder: "081234567890", inputMode: "tel" })}
          <p className="text-xs text-slate-mp">Email tiket: <span className="font-semibold text-ink">{me?.email}</span></p>
          <StatusText tone="teal">Satu NIM hanya bisa mendaftar sekali</StatusText>
          <DialogFooter>
            <Button type="submit" disabled={daftar.isPending} className="mp-btn w-full" data-testid="register-submit-button">
              {daftar.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Kirim pendaftaran
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ReminderDialog({ event, current, open, onOpenChange }: { event: EventOut; current: PengingatOut | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient();
  const [pick, setPick] = useState<number>(current?.menit_sebelum ?? 60);
  const done = () => {
    qc.invalidateQueries({ queryKey: ["event-saya", event.id] });
    qc.invalidateQueries({ queryKey: ["bookmarks"] });
    onOpenChange(false);
  };
  const save = useMutation({
    mutationFn: () => apiPut<PengingatOut>(`/events/${event.id}/pengingat`, { menit_sebelum: pick }),
    onSuccess: (r) => {
      toast.success("Pengingat aktif", { description: `Email & notifikasi dikirim ${fmtTglJam(r.waktu_ingat)} WIB` });
      done();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const off = useMutation({
    mutationFn: () => apiDelete<FlagOut>(`/events/${event.id}/pengingat`),
    onSuccess: (r) => {
      toast.success(r.pesan);
      done();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="reminder-dialog" className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Ingatkan saya</DialogTitle>
          <DialogDescription>Pengingat dikirim lewat email dan notifikasi aplikasi.</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          {REMINDERS.map((r) => (
            <button
              key={r.v}
              data-testid={`reminder-option-${r.v}`}
              onClick={() => setPick(r.v)}
              className={cn("flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left text-sm font-medium transition-colors", pick === r.v ? "border-navy bg-navy-muted text-navy" : "border-line bg-white text-ink-soft hover:border-[#BED0EB]")}
            >
              {r.label}
              <span className={cn("h-4 w-4 rounded-full border-2", pick === r.v ? "border-navy bg-navy shadow-[inset_0_0_0_2px_white]" : "border-line")} />
            </button>
          ))}
        </div>
        <DialogFooter className="gap-2 sm:flex-col">
          <Button className="mp-btn w-full" disabled={save.isPending} onClick={() => save.mutate()} data-testid="reminder-save-button">
            {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Simpan pengingat
          </Button>
          {current && (
            <Button variant="ghost" className="mp-btn w-full text-red-mp hover:bg-[#FEF2F2] hover:text-red-mp" disabled={off.isPending} onClick={() => off.mutate()} data-testid="reminder-off-button">
              Matikan pengingat
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function EventDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { isSignedIn } = useMe();
  const ev = useQuery({ queryKey: ["event", id], queryFn: () => apiGet<EventOut>(`/events/${id}`), enabled: !!id });
  const my = useMyEventStatus(id);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [reminderOpen, setReminderOpen] = useState(false);

  const bookmark = useMutation({
    mutationFn: (on: boolean) => (on ? apiPost<FlagOut>(`/events/${id}/bookmark`) : apiDelete<FlagOut>(`/events/${id}/bookmark`)),
    onSuccess: (r) => {
      toast.success(r.pesan);
      qc.invalidateQueries({ queryKey: ["event-saya", id] });
      qc.invalidateQueries({ queryKey: ["bookmarks"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (ev.isLoading) return <CardSkeleton rows={3} />;
  if (ev.isError || !ev.data)
    return (
      <div>
        <BackLink to="/kalender" />
        <EmptyState testId="event-not-found" title="Event tidak ditemukan" description="Event mungkin sudah dihapus atau tautan tidak valid." />
      </div>
    );
  const e = ev.data;
  const st = quotaStatus(e);
  const reg = my.data?.pendaftaran_id;
  const needLogin = (what: string) => {
    toast.info(`Masuk terlebih dahulu untuk ${what}`);
    navigate("/sign-in");
  };
  const onDaftar = () => {
    if (!isSignedIn) return needLogin("mendaftar event");
    if (reg) return navigate(`/tiket/${reg}`);
    if (e.status_pendaftaran === "penuh") return toast.error("Pendaftaran tidak dapat dilakukan: kuota event sudah penuh");
    if (e.status_pendaftaran === "selesai") return toast.error("Pendaftaran tidak dapat dilakukan: event sudah berakhir");
    setRegisterOpen(true);
  };
  const filled = Math.min(100, Math.round((e.terdaftar / Math.max(e.kuota, 1)) * 100));

  return (
    <div>
      <BackLink to="/kalender" />
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0">
          <div data-testid="event-hero" className="relative flex h-36 items-end overflow-hidden rounded-2xl bg-navy p-5 text-white sm:h-48">
            <img src={EVENT_IMAGES[e.kategori] ?? EVENT_IMAGES.default} alt="" className="absolute inset-0 h-full w-full object-cover opacity-25 mix-blend-luminosity" />
            <div className="absolute inset-0 bg-gradient-to-t from-navy via-navy/80 to-navy/30" />
            <div className="relative">
              <p className="text-sm text-[#D6E4FA]" data-testid="event-category">{e.kategori}</p>
              <p className="text-sm font-bold">Gratis</p>
            </div>
          </div>
          <h1 data-testid="event-title" className="mt-5 text-2xl font-bold tracking-tight text-ink sm:text-3xl">{e.nama_event}</h1>
          <p className="mt-1 text-sm text-slate-mp" data-testid="event-organizer">Diselenggarakan oleh {e.nama_organisasi}</p>

          <div className="mp-card mt-5 p-4 sm:p-5">
            <KeyValue label="Tanggal" value={fmtHariTanggal(e.tanggal_mulai)} testId="event-date" />
            <KeyValue label="Waktu" value={`${fmtRentangJam(e.tanggal_mulai, e.tanggal_selesai)} WIB`} testId="event-time" />
            <KeyValue label="Lokasi" value={`${e.lokasi_kampus}, ${e.nama_ruangan}`} testId="event-location" />
            <KeyValue label="Gedung" value={e.gedung === "-" ? "-" : `${e.gedung}, lantai ${e.lantai}`} testId="event-building" />
            <KeyValue label="Kuota" value={e.status_pendaftaran === "penuh" ? `Penuh (${e.kuota} peserta)` : `Sisa ${e.sisa_kuota} dari ${e.kuota}`} testId="event-quota" />
          </div>

          <h2 className="mt-6 font-bold text-ink">Deskripsi</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-soft" data-testid="event-description">{e.deskripsi}</p>

          <div className="mp-card mt-5 flex items-start gap-3 p-4">
            <CalendarClock className="mt-0.5 h-5 w-5 text-navy" />
            <div className="text-sm">
              <p className="font-semibold text-ink">Jadwal absensi QR</p>
              <p className="mt-0.5 text-slate-mp" data-testid="event-attendance-schedule">
                Check-in {fmtRentangJam(e.checkin_mulai, e.checkin_selesai)} · Check-out {fmtRentangJam(e.checkout_mulai, e.checkout_selesai)} WIB
              </p>
            </div>
          </div>
        </div>

        <aside className="h-fit space-y-3 lg:sticky lg:top-24">
          <div className="mp-card space-y-3 p-4">
            <div>
              <div className="flex items-center justify-between text-xs">
                <StatusText tone={st.tone} testId="event-quota-status">{st.text}</StatusText>
                <span className="text-slate-mp">{e.terdaftar} terdaftar</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-navy-muted">
                <div className={cn("h-full rounded-full transition-[width] duration-500", e.status_pendaftaran === "penuh" ? "bg-red-mp" : "bg-navy")} style={{ width: `${filled}%` }} />
              </div>
            </div>
            {reg && (
              <Pill tone="green" testId="event-registered-badge">
                <Ticket className="h-3.5 w-3.5" /> Kamu sudah terdaftar
              </Pill>
            )}
            <Button
              variant="outline"
              data-testid="event-bookmark-button"
              disabled={bookmark.isPending}
              onClick={() => (isSignedIn ? bookmark.mutate(!my.data?.bookmarked) : needLogin("menyimpan event"))}
              className="mp-btn w-full border-navy text-navy hover:bg-[#F1F5FB] hover:text-navy"
            >
              {my.data?.bookmarked ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
              {my.data?.bookmarked ? "Tersimpan" : "Simpan event"}
            </Button>
            <Button
              variant="outline"
              data-testid="event-reminder-button"
              disabled={e.status_pendaftaran === "selesai"}
              onClick={() => (isSignedIn ? setReminderOpen(true) : needLogin("mengatur pengingat"))}
              className="mp-btn w-full border-navy text-navy hover:bg-[#F1F5FB] hover:text-navy"
            >
              {my.data?.pengingat ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
              {my.data?.pengingat ? `Pengingat ${fmtTglJam(my.data.pengingat.waktu_ingat)}` : "Ingatkan saya"}
            </Button>
            <Button data-testid="event-register-button" onClick={onDaftar} disabled={!reg && e.status_pendaftaran === "selesai"} className="mp-btn w-full">
              {reg ? "Lihat tiket digital" : e.status_pendaftaran === "penuh" ? "Kuota penuh" : e.status_pendaftaran === "selesai" ? "Event selesai" : "Daftar event"}
            </Button>
          </div>
        </aside>
      </div>
      {registerOpen && <RegisterDialog event={e} open={registerOpen} onOpenChange={setRegisterOpen} />}
      {reminderOpen && <ReminderDialog event={e} current={my.data?.pengingat ?? null} open={reminderOpen} onOpenChange={setReminderOpen} />}
    </div>
  );
}
