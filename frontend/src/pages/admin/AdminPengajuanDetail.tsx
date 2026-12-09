import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { BackLink, CardSkeleton, EmptyState, KeyValue, PageHeader } from "@/components/common";
import { pengajuanPill } from "@/pages/panitia/PanitiaPengajuan";
import { apiGet, apiPost, errorMessage } from "@/lib/api";
import type { PengajuanOut } from "@/lib/types";
import { fmtHariTanggal, fmtRentangJam, fmtTanggal, fmtTglJam } from "@/lib/format";
import { cn } from "@/lib/utils";

export default function AdminPengajuanDetail() {
  const { id } = useParams();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["admin-pengajuan-detail", id], queryFn: () => apiGet<PengajuanOut>(`/admin/pengajuan/${id}`), enabled: !!id });
  const [approveOpen, setApproveOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [alasan, setAlasan] = useState("");
  const [alasanError, setAlasanError] = useState("");

  const done = (d: PengajuanOut) => {
    qc.setQueryData(["admin-pengajuan-detail", id], d);
    qc.invalidateQueries({ queryKey: ["admin-pengajuan"] });
    qc.invalidateQueries({ queryKey: ["events"] });
  };
  const approve = useMutation({
    mutationFn: () => apiPost<PengajuanOut>(`/admin/pengajuan/${id}/setujui`),
    onSuccess: (d) => {
      done(d);
      setApproveOpen(false);
      toast.success("Pengajuan disetujui", { description: "Event dipublikasikan ke kalender" });
    },
    onError: (e) => toast.error("Persetujuan gagal, status tidak berubah", { description: errorMessage(e) }),
  });
  const reject = useMutation({
    mutationFn: () => apiPost<PengajuanOut>(`/admin/pengajuan/${id}/tolak`, { alasan: alasan.trim() }),
    onSuccess: (d) => {
      done(d);
      setRejectOpen(false);
      toast.success("Pengajuan ditolak", { description: "Alasan penolakan dikirim ke panitia" });
    },
    onError: (e) => toast.error("Penolakan gagal, status tidak berubah", { description: errorMessage(e) }),
  });

  if (q.isLoading) return <CardSkeleton rows={3} />;
  if (q.isError || !q.data)
    return (
      <div>
        <BackLink to="/admin/pengajuan" />
        <EmptyState testId="admin-pengajuan-not-found" title="Detail pengajuan tidak dapat ditampilkan" description="Pengajuan tidak ditemukan atau terjadi kesalahan." />
      </div>
    );
  const p = q.data;
  return (
    <div className="max-w-4xl">
      <BackLink to="/admin/pengajuan" label="Daftar pengajuan" />
      <PageHeader title={p.nama_event_diajukan} subtitle={`${p.nama_organisasi} · diajukan ${fmtTanggal(p.created_at)}`} testId="admin-pengajuan-title" action={pengajuanPill(p.status)} />
      <div className="grid gap-5 md:grid-cols-[1fr_300px]">
        <div className="space-y-5">
          <div className="mp-card p-5">
            <h2 className="mb-2 text-sm font-bold uppercase tracking-[0.12em] text-navy">Informasi event</h2>
            <KeyValue label="Kategori" value={p.kategori} testId="pengajuan-detail-category" />
            <KeyValue label="Tanggal" value={fmtHariTanggal(p.tanggal_mulai)} />
            <KeyValue label="Waktu" value={`${fmtRentangJam(p.tanggal_mulai, p.tanggal_selesai)} WIB`} />
            <KeyValue label="Selesai" value={fmtTglJam(p.tanggal_selesai)} />
            <KeyValue label="Lokasi" value={`${p.lokasi_kampus}, ${p.nama_ruangan}`} />
            <KeyValue label="Gedung" value={`${p.gedung}, lantai ${p.lantai}`} />
            <KeyValue label="Kuota" value={`${p.kuota} peserta`} testId="pengajuan-detail-quota" />
            <KeyValue label="Check-in" value={fmtRentangJam(p.checkin_mulai, p.checkin_selesai)} />
            <KeyValue label="Check-out" value={fmtRentangJam(p.checkout_mulai, p.checkout_selesai)} />
          </div>
          <div className="mp-card p-5">
            <h2 className="mb-2 text-sm font-bold uppercase tracking-[0.12em] text-navy">Deskripsi</h2>
            <p className="text-sm leading-relaxed text-ink-soft">{p.deskripsi}</p>
          </div>
        </div>
        <aside className="h-fit space-y-3 md:sticky md:top-24">
          <div className="mp-card p-4 text-sm">
            <p className="font-semibold text-ink">Panitia pengaju</p>
            <p className="mt-1 text-ink-soft">{p.nama_organisasi}</p>
            {p.kontak_panitia && <p className="text-xs text-slate-mp">{p.kontak_panitia}</p>}
          </div>
          {p.status === "menunggu" ? (
            <div className="mp-card space-y-2 p-4">
              <p className="text-xs text-slate-mp">Periksa kelengkapan data, lalu tentukan tindakan.</p>
              <Button className="mp-btn w-full bg-green-mp hover:bg-[#166534]" onClick={() => setApproveOpen(true)} data-testid="pengajuan-approve-button">
                <CheckCircle2 className="h-4 w-4" /> Setujui
              </Button>
              <Button variant="outline" className="mp-btn w-full border-red-mp/40 text-red-mp hover:bg-[#FEF2F2] hover:text-red-mp" onClick={() => setRejectOpen(true)} data-testid="pengajuan-reject-button">
                <XCircle className="h-4 w-4" /> Tolak
              </Button>
            </div>
          ) : (
            <div className="mp-card space-y-2 p-4 text-sm" data-testid="pengajuan-decision">
              {p.status === "disetujui" ? (
                <>
                  <p className="font-semibold text-green-mp">Disetujui {p.status_persetujuan && fmtTanggal(p.status_persetujuan)}</p>
                  {p.id_event && (
                    <Link to={`/event/${p.id_event}`} className={cn(buttonVariants({ variant: "outline" }), "w-full")} data-testid="pengajuan-open-event">
                      Lihat event di kalender
                    </Link>
                  )}
                </>
              ) : (
                <>
                  <p className="font-semibold text-red-mp">Ditolak {p.status_penolakan && fmtTanggal(p.status_penolakan)}</p>
                  <p className="text-ink-soft" data-testid="pengajuan-detail-reject-reason">Alasan: {p.alasan_penolakan}</p>
                </>
              )}
            </div>
          )}
        </aside>
      </div>

      <Dialog open={approveOpen} onOpenChange={setApproveOpen}>
        <DialogContent data-testid="approve-dialog" className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Setujui pengajuan?</DialogTitle>
            <DialogDescription>Event “{p.nama_event_diajukan}” akan dipublikasikan dan langsung tampil di kalender mahasiswa.</DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setApproveOpen(false)} data-testid="approve-cancel-button">Batal</Button>
            <Button className="bg-green-mp hover:bg-[#166534]" disabled={approve.isPending} onClick={() => approve.mutate()} data-testid="approve-confirm-button">
              {approve.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Ya, setujui
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent data-testid="reject-dialog" className="max-w-md">
          <DialogHeader>
            <DialogTitle>Tolak pengajuan</DialogTitle>
            <DialogDescription>Alasan penolakan wajib diisi dan akan dikirim ke panitia.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="reject-reason">Alasan penolakan</Label>
            <Textarea id="reject-reason" data-testid="reject-reason-input" value={alasan} onChange={(e) => { setAlasan(e.target.value); setAlasanError(""); }} className={cn("min-h-24 rounded-xl border-line", alasanError && "border-red-mp")} placeholder="Contoh: jadwal bentrok dengan ujian tengah semester" />
            {alasanError && <p className="text-xs text-red-mp" data-testid="reject-reason-error">{alasanError}</p>}
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setRejectOpen(false)} data-testid="reject-cancel-button">Batal</Button>
            <Button
              variant="destructive"
              disabled={reject.isPending}
              data-testid="reject-confirm-button"
              onClick={() => {
                if (alasan.trim().length < 5) return setAlasanError("Lengkapi alasan penolakan (minimal 5 karakter)");
                reject.mutate();
              }}
            >
              {reject.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Konfirmasi penolakan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
