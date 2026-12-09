import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FileBadge, FileText, ImageUp, Loader2, Send, Trash2, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import CertificatePreview from "@/components/CertificatePreview";
import { CardSkeleton, EmptyState, ErrorNote, PageHeader, Pill } from "@/components/common";
import { useMe } from "@/hooks/useMe";
import { ApiError, apiBlob, apiDelete, apiGet, apiPost, apiPut, apiUpload, errorMessage } from "@/lib/api";
import type { DistribusiOut, DraftIn, DraftOut, EventOut, KirimOut } from "@/lib/types";
import { fmtJam, fmtTglJam } from "@/lib/format";

const TEMPLATE_EXT = ["png", "jpg", "jpeg", "pdf"];
const IMAGE_EXT = ["png", "jpg", "jpeg"];
const MAX = 5 * 1024 * 1024;

function checkFile(file: File, allowed: string[]): string | null {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!allowed.includes(ext)) return `Format file desain tidak sesuai. Gunakan ${allowed.map((x) => x.toUpperCase()).join(", ")}`;
  if (file.size > MAX) return "Ukuran berkas maksimal 5 MB";
  return null;
}

function useBlobUrl(path: string | null, key: unknown[]) {
  const q = useQuery({
    queryKey: key,
    queryFn: async () => URL.createObjectURL(await apiBlob(path!)),
    enabled: !!path,
    staleTime: Infinity,
    retry: (n, e) => !(e instanceof ApiError && e.status === 404) && n < 2,
  });
  return path ? q.data ?? null : null;
}

function DraftEditor({ eventId, dist }: { eventId: string; dist: DistribusiOut }) {
  const qc = useQueryClient();
  const { me } = useMe();
  const draft = dist.draft;
  const [f, setF] = useState<DraftIn>({
    judul_sertifikat: draft?.judul_sertifikat ?? "E-Sertifikat",
    isi_sertifikat: draft?.isi_sertifikat ?? "atas kehadirannya sebagai peserta",
    tanda_tangan: draft?.tanda_tangan ?? me?.nama ?? "",
    jabatan: draft?.jabatan ?? (me?.panitia ? `Ketua ${me.panitia.nama_organisasi}` : "Ketua Panitia"),
  });
  const [template, setTemplate] = useState<File | null>(null);
  const [ttd, setTtd] = useState<File | null>(null);
  const [localBg, setLocalBg] = useState<string | null>(null);
  const [localSig, setLocalSig] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState(false);

  const serverBg = useBlobUrl(draft?.desain_template && draft.template_tipe === "image" ? `/panitia/events/${eventId}/sertifikat/berkas/template` : null, ["cert-file", eventId, draft?.desain_template]);
  const serverSig = useBlobUrl(draft?.ttd_gambar ? `/panitia/events/${eventId}/sertifikat/berkas/ttd` : null, ["cert-file", eventId, draft?.ttd_gambar]);

  useEffect(() => () => { if (localBg) URL.revokeObjectURL(localBg); }, [localBg]);
  useEffect(() => () => { if (localSig) URL.revokeObjectURL(localSig); }, [localSig]);

  const refresh = () => qc.invalidateQueries({ queryKey: ["panitia-distribusi", eventId] });

  const save = useMutation({
    mutationFn: async () => {
      let d = await apiPut<DraftOut>(`/panitia/events/${eventId}/sertifikat/draft`, f);
      if (template) d = await apiUpload<DraftOut>(`/panitia/events/${eventId}/sertifikat/template`, template);
      if (ttd) d = await apiUpload<DraftOut>(`/panitia/events/${eventId}/sertifikat/ttd`, ttd);
      return d;
    },
    onSuccess: () => {
      toast.success("Draf e-sertifikat berhasil disimpan");
      setTemplate(null);
      setTtd(null);
      refresh();
    },
    onError: (e) => {
      toast.error(errorMessage(e));
      refresh();
    },
  });
  const removeFile = useMutation({
    mutationFn: (kind: "template" | "ttd") => apiDelete<DraftOut>(`/panitia/events/${eventId}/sertifikat/${kind}`),
    onSuccess: () => {
      toast.success("Berkas dihapus dari draf");
      refresh();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const pickFile = (kind: "template" | "ttd") => (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const err = checkFile(file, kind === "template" ? TEMPLATE_EXT : IMAGE_EXT);
    if (err) return toast.error(err);
    const isImg = IMAGE_EXT.includes(file.name.split(".").pop()?.toLowerCase() ?? "");
    if (kind === "template") {
      setTemplate(file);
      setLocalBg(isImg ? URL.createObjectURL(file) : null);
    } else {
      setTtd(file);
      setLocalSig(URL.createObjectURL(file));
    }
  };

  const openPreview = async () => {
    const win = window.open("", "_blank");
    setPreviewing(true);
    try {
      const url = URL.createObjectURL(await apiBlob(`/panitia/events/${eventId}/sertifikat/preview`));
      if (win) win.location.href = url;
      else window.location.assign(url);
    } catch (e) {
      win?.close();
      toast.error(errorMessage(e, "Pratinjau belum tersedia"));
    } finally {
      setPreviewing(false);
    }
  };

  const valid = f.judul_sertifikat.trim().length >= 3 && f.isi_sertifikat.trim().length >= 5 && f.tanda_tangan.trim().length >= 2 && f.jabatan.trim().length >= 2;
  const templateName = template?.name ?? draft?.template_nama;
  const bg = localBg ?? (template ? null : serverBg);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
      <form
        className="mp-card space-y-4 p-5"
        data-testid="certificate-draft-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid) return toast.error("Lengkapi data e-sertifikat", { description: "Judul, isi, nama penanda tangan, dan jabatan wajib diisi" });
          save.mutate();
        }}
      >
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-ink">Draf e-sertifikat</h2>
          {draft ? <Pill tone="green" testId="draft-status">Draf tersimpan</Pill> : <Pill tone="amber" testId="draft-status">Belum ada draf</Pill>}
        </div>
        {([
          ["judul_sertifikat", "Judul sertifikat"],
          ["isi_sertifikat", "Isi (sebelum nama event)"],
          ["tanda_tangan", "Nama penanda tangan"],
          ["jabatan", "Jabatan"],
        ] as const).map(([k, label]) => (
          <div key={k} className="space-y-1.5">
            <Label htmlFor={`draft-${k}`}>{label}</Label>
            <Input id={`draft-${k}`} data-testid={`draft-${k}-input`} className="mp-input" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
          </div>
        ))}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Template desain (PNG/JPG/PDF)</Label>
            <label className="flex h-11 cursor-pointer items-center gap-2 rounded-xl border border-dashed border-[#BED0EB] bg-page px-3 text-sm text-ink-soft transition-colors hover:border-navy" data-testid="draft-template-picker">
              <FileText className="h-4 w-4 text-navy" />
              <span className="truncate">{templateName ?? "Pilih berkas"}</span>
              <input type="file" accept=".png,.jpg,.jpeg,.pdf" className="hidden" onChange={pickFile("template")} data-testid="draft-template-input" />
            </label>
            {draft?.desain_template && !template && (
              <button type="button" className="flex items-center gap-1 text-xs text-red-mp hover:underline" onClick={() => removeFile.mutate("template")} data-testid="draft-template-remove">
                <Trash2 className="h-3 w-3" /> Hapus template
              </button>
            )}
          </div>
          <div className="space-y-1.5">
            <Label>Gambar tanda tangan (PNG/JPG)</Label>
            <label className="flex h-11 cursor-pointer items-center gap-2 rounded-xl border border-dashed border-[#BED0EB] bg-page px-3 text-sm text-ink-soft transition-colors hover:border-navy" data-testid="draft-ttd-picker">
              <ImageUp className="h-4 w-4 text-navy" />
              <span className="truncate">{ttd?.name ?? (draft?.ttd_gambar ? "Tanda tangan tersimpan" : "Pilih gambar")}</span>
              <input type="file" accept=".png,.jpg,.jpeg" className="hidden" onChange={pickFile("ttd")} data-testid="draft-ttd-input" />
            </label>
            {draft?.ttd_gambar && !ttd && (
              <button type="button" className="flex items-center gap-1 text-xs text-red-mp hover:underline" onClick={() => removeFile.mutate("ttd")} data-testid="draft-ttd-remove">
                <Trash2 className="h-3 w-3" /> Hapus tanda tangan
              </button>
            )}
          </div>
        </div>
        <p className="text-xs text-slate-mp">Nama peserta, nomor unik, dan QR verifikasi diisi otomatis untuk setiap peserta berstatus Hadir. Tanpa template, desain standar Medpart digunakan.</p>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" className="mp-btn" disabled={save.isPending} data-testid="draft-save-button">
            {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Simpan draf
          </Button>
          <Button type="button" variant="outline" className="mp-btn" disabled={!draft || previewing} onClick={openPreview} data-testid="draft-preview-pdf-button">
            {previewing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />} Pratinjau PDF
          </Button>
        </div>
      </form>
      <div>
        <p className="mb-2 text-xs font-bold uppercase tracking-[0.14em] text-slate-mp">Pratinjau</p>
        <CertificatePreview
          testId="draft-certificate-preview"
          judul={f.judul_sertifikat || "E-Sertifikat"}
          nama="Nama Peserta"
          isi={f.isi_sertifikat}
          event={dist.nama_event}
          noUnik="MP/2026/XXX/0000"
          verifyUrl={`${window.location.origin}/verifikasi/CONTOH`}
          tandaTangan={f.tanda_tangan || "Penanda tangan"}
          jabatan={f.jabatan}
          backgroundUrl={bg}
          signatureUrl={localSig ?? (ttd ? null : serverSig)}
        />
        {(template?.name.toLowerCase().endsWith(".pdf") || (!template && draft?.template_tipe === "pdf")) && (
          <p className="mt-2 text-xs text-slate-mp">Template PDF digunakan sebagai latar — lihat hasil akhirnya lewat “Pratinjau PDF”.</p>
        )}
      </div>
    </div>
  );
}

function Distribusi({ eventId, dist }: { eventId: string; dist: DistribusiOut }) {
  const qc = useQueryClient();
  const kirim = useMutation({
    mutationFn: () => apiPost<KirimOut>(`/panitia/events/${eventId}/sertifikat/kirim`),
    onSuccess: (r) => {
      (r.email_gagal ? toast.warning : toast.success)(r.email_gagal ? "Sebagian email gagal dikirim" : "E-sertifikat berhasil dikirim", { description: r.pesan });
      qc.invalidateQueries({ queryKey: ["panitia-distribusi", eventId] });
    },
    onError: (e) => toast.error("Pengiriman sertifikat gagal", { description: errorMessage(e) }),
  });
  const pending = dist.peserta.filter((p) => !p.sertifikat || p.sertifikat.status_pengiriman === "gagal").length;
  return (
    <div className="mt-8">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-bold text-ink">Distribusi sertifikat</h2>
          <p className="text-sm text-slate-mp" data-testid="distribution-summary">
            {dist.jumlah_hadir} peserta Hadir · {dist.jumlah_terbit} sertifikat terbit
          </p>
        </div>
        <Button className="mp-btn gap-2" disabled={kirim.isPending || !dist.draft || pending === 0} onClick={() => kirim.mutate()} data-testid="certificate-send-button">
          {kirim.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          {pending > 0 ? `Kirim sertifikat (${pending})` : "Semua sudah terkirim"}
        </Button>
      </div>
      {!dist.draft && <p className="mb-3 rounded-xl bg-[#FEF3C7] px-4 py-2.5 text-sm text-amber-mp" data-testid="distribution-no-draft">Draf sertifikat belum tersedia. Simpan draf terlebih dahulu sebelum mengirim.</p>}
      {dist.peserta.length === 0 ? (
        <EmptyState testId="distribution-empty" icon={<FileBadge className="h-6 w-6" />} title="Belum ada peserta berstatus Hadir" description="Sertifikat hanya dikirim untuk peserta yang sudah check-in dan check-out." />
      ) : (
        <div className="mp-card overflow-hidden">
          <Table data-testid="distribution-table">
            <TableHeader>
              <TableRow className="bg-page/60">
                <TableHead>Peserta</TableHead>
                <TableHead className="hidden sm:table-cell">Kehadiran</TableHead>
                <TableHead className="hidden md:table-cell">No. sertifikat</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {dist.peserta.map((p) => (
                <TableRow key={p.pendaftaran_id} data-testid={`distribution-row-${p.pendaftaran_id}`}>
                  <TableCell>
                    <p className="font-semibold text-ink">{p.nama}</p>
                    <p className="text-xs text-slate-mp">{p.nim}</p>
                  </TableCell>
                  <TableCell className="hidden text-xs sm:table-cell">
                    {p.waktu_check_in && fmtJam(p.waktu_check_in)} – {p.waktu_check_out && fmtJam(p.waktu_check_out)}
                  </TableCell>
                  <TableCell className="hidden font-mono text-xs md:table-cell">{p.sertifikat?.no_unik ?? "-"}</TableCell>
                  <TableCell>
                    {!p.sertifikat ? <Pill tone="slate">Belum dikirim</Pill> : p.sertifikat.status_pengiriman === "gagal" ? <Pill tone="red">Email gagal</Pill> : <Pill tone="green">Terkirim</Pill>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

export default function PanitiaSertifikat() {
  const [params, setParams] = useSearchParams();
  const events = useQuery({ queryKey: ["panitia-events"], queryFn: () => apiGet<EventOut[]>("/panitia/events") });
  const list = useMemo(() => events.data ?? [], [events.data]);
  const started = list.filter((e) => new Date(e.tanggal_mulai).getTime() <= Date.now());
  const wanted = params.get("event");
  const eventId = (wanted && list.some((e) => e.id === wanted) ? wanted : (started[0] ?? list[0])?.id) ?? null;
  const dist = useQuery({
    queryKey: ["panitia-distribusi", eventId],
    queryFn: () => apiGet<DistribusiOut>(`/panitia/events/${eventId}/sertifikat`),
    enabled: !!eventId,
  });

  return (
    <div>
      <PageHeader title="Penerbitan e-sertifikat" subtitle="Buat draf, lalu kirim ke peserta berstatus Hadir" />
      {events.isLoading && <CardSkeleton rows={2} />}
      {events.isError && <ErrorNote />}
      {events.data && list.length === 0 && <EmptyState testId="certificate-events-empty" title="Belum ada event" description="Sertifikat dapat dibuat setelah event kamu disetujui." />}
      {eventId && (
        <>
          <div className="mb-5 max-w-md">
            <Label className="mb-1.5 block">Pilih event</Label>
            <Select value={eventId} onValueChange={(v: string) => setParams({ event: v }, { replace: true })}>
              <SelectTrigger data-testid="certificate-event-select" className="mp-input w-full">
                <SelectValue>{(v: unknown) => list.find((e) => e.id === v)?.nama_event ?? "Pilih event"}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {list.map((e) => (
                  <SelectItem key={e.id} value={e.id} data-testid={`certificate-event-option-${e.id}`}>
                    {e.nama_event} · {fmtTglJam(e.tanggal_mulai)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {dist.isLoading && <CardSkeleton rows={2} />}
          {dist.isError && <ErrorNote />}
          {dist.data && (
            <div key={eventId}>
              <DraftEditor key={`${eventId}-${dist.data.draft?.id ?? "new"}`} eventId={eventId} dist={dist.data} />
              <Distribusi eventId={eventId} dist={dist.data} />
            </div>
          )}
        </>
      )}
    </div>
  );
}
