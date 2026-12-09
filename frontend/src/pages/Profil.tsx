import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useClerk } from "@clerk/react";
import { toast } from "sonner";
import { Building2, Loader2, LogOut, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CardSkeleton, ErrorNote, PageHeader, Pill } from "@/components/common";
import { useMe } from "@/hooks/useMe";
import { apiPost, apiPut, errorMessage } from "@/lib/api";
import type { Me, ProfileUpdate, RoleRequest, RoleRequestCreate } from "@/lib/types";
import { fmtTanggal } from "@/lib/format";
import { endSession } from "@/lib/session";

const ROLE_LABEL = { admin: "Admin Sistem", panitia: "Panitia Event", mahasiswa: "Mahasiswa" } as const;

function ProfileForm({ me }: { me: Me }) {
  const qc = useQueryClient();
  const [f, setF] = useState<ProfileUpdate>({ nama: me.nama ?? "", nim: me.nim ?? "", program_studi: me.program_studi ?? "" });
  const save = useMutation({
    mutationFn: (b: ProfileUpdate) => apiPut<Me>("/me/profil", b),
    onSuccess: (d) => {
      qc.setQueryData(["me"], d);
      toast.success("Profil disimpan");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (f.nama.trim().length < 2) return toast.error("Nama wajib diisi");
    if (!/^\d{8,15}$/.test(f.nim)) return toast.error("NIM berupa 8–15 digit angka");
    save.mutate({ ...f, nama: f.nama.trim(), program_studi: f.program_studi?.trim() || null });
  };
  return (
    <form onSubmit={submit} className="mp-card space-y-4 p-5" data-testid="profile-form" noValidate>
      <div className="flex items-center justify-between">
        <h2 className="font-bold text-ink">Data mahasiswa</h2>
        {!me.profil_lengkap && <Pill tone="amber" testId="profile-incomplete-badge">Lengkapi NIM</Pill>}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="profile-nama">Nama lengkap</Label>
        <Input id="profile-nama" data-testid="profile-nama-input" className="mp-input" value={f.nama} onChange={(e) => setF({ ...f, nama: e.target.value })} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="profile-nim">NIM</Label>
          <Input id="profile-nim" data-testid="profile-nim-input" className="mp-input" inputMode="numeric" value={f.nim} onChange={(e) => setF({ ...f, nim: e.target.value.replace(/\D/g, "") })} placeholder="418250100XX" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="profile-prodi">Program studi</Label>
          <Input id="profile-prodi" data-testid="profile-prodi-input" className="mp-input" value={f.program_studi ?? ""} onChange={(e) => setF({ ...f, program_studi: e.target.value })} />
        </div>
      </div>
      <p className="text-xs text-slate-mp">Email akun: <span className="font-semibold text-ink" data-testid="profile-email">{me.email}</span></p>
      <Button type="submit" disabled={save.isPending} className="mp-btn" data-testid="profile-save-button">
        {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Simpan profil
      </Button>
    </form>
  );
}

function RoleRequestCard({ me }: { me: Me }) {
  const qc = useQueryClient();
  const [f, setF] = useState<RoleRequestCreate>({ nama_organisasi: "", kontak: "", alasan: "" });
  const req = me.role_request;
  const send = useMutation({
    mutationFn: (b: RoleRequestCreate) => apiPost<RoleRequest>("/me/role-request", b),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["me"] });
      toast.success("Permintaan role terkirim", { description: "Admin Sistem akan memeriksa data kamu." });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  if (me.role !== "mahasiswa") {
    return (
      <div className="mp-card p-5" data-testid="panitia-info-card">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-green-mp" />
          <h2 className="font-bold text-ink">Akses {ROLE_LABEL[me.role]}</h2>
        </div>
        {me.panitia ? (
          <p className="mt-2 text-sm text-ink-soft">
            Organisasi: <span className="font-semibold">{me.panitia.nama_organisasi}</span> · {me.panitia.kontak}
          </p>
        ) : (
          <p className="mt-2 text-sm text-slate-mp">Kamu memiliki akses penuh pengelolaan sistem.</p>
        )}
      </div>
    );
  }
  const pending = req?.status === "menunggu";
  return (
    <div className="mp-card space-y-4 p-5" data-testid="role-request-card">
      <div className="flex items-center gap-2">
        <Building2 className="h-5 w-5 text-navy" />
        <h2 className="font-bold text-ink">Ajukan role Panitia Event</h2>
      </div>
      <p className="text-sm text-slate-mp">Panitia dapat mengajukan event, mengelola absensi, dan menerbitkan e-sertifikat atas nama organisasi.</p>
      {req && (
        <div className="rounded-xl bg-page p-3 text-sm" data-testid="role-request-status">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-ink">{req.nama_organisasi}</span>
            <Pill tone={req.status === "menunggu" ? "amber" : req.status === "disetujui" ? "green" : "red"}>
              {req.status === "menunggu" ? "Menunggu persetujuan" : req.status === "disetujui" ? "Disetujui" : "Ditolak"}
            </Pill>
          </div>
          <p className="mt-1 text-xs text-slate-mp">Diajukan {fmtTanggal(req.created_at)}</p>
          {req.catatan_admin && <p className="mt-1 text-xs text-ink-soft">Catatan admin: {req.catatan_admin}</p>}
        </div>
      )}
      {!pending && (
        <form
          className="space-y-3"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (!me.profil_lengkap) return toast.error("Lengkapi nama dan NIM terlebih dahulu");
            if (f.nama_organisasi.trim().length < 3 || f.kontak.trim().length < 5) return toast.error("Isi nama organisasi dan kontak dengan benar");
            send.mutate({ nama_organisasi: f.nama_organisasi.trim(), kontak: f.kontak.trim(), alasan: f.alasan?.trim() || null });
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="role-org">Nama organisasi</Label>
              <Input id="role-org" data-testid="role-request-org-input" className="mp-input" value={f.nama_organisasi} onChange={(e) => setF({ ...f, nama_organisasi: e.target.value })} placeholder="BEM / HIMA / UKM" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="role-kontak">Kontak organisasi</Label>
              <Input id="role-kontak" data-testid="role-request-contact-input" className="mp-input" value={f.kontak} onChange={(e) => setF({ ...f, kontak: e.target.value })} placeholder="Email atau nomor HP" />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="role-alasan">Alasan (opsional)</Label>
            <Textarea id="role-alasan" data-testid="role-request-reason-input" className="rounded-xl border-line bg-white" value={f.alasan ?? ""} onChange={(e) => setF({ ...f, alasan: e.target.value })} placeholder="Jabatan kamu di organisasi, rencana event, dsb." />
          </div>
          <Button type="submit" disabled={send.isPending} className="mp-btn" data-testid="role-request-submit-button">
            {send.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Kirim permintaan
          </Button>
        </form>
      )}
    </div>
  );
}

export default function Profil() {
  const { me, isLoading, isError } = useMe();
  const { signOut } = useClerk();
  if (isLoading) return <CardSkeleton rows={2} />;
  if (isError || !me) return <ErrorNote />;
  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Profil"
        subtitle={<span data-testid="profile-role">{ROLE_LABEL[me.role]}</span>}
        action={
          <Button variant="outline" data-testid="profile-logout-button" onClick={() => endSession(signOut)} className="mp-btn border-line text-red-mp hover:bg-[#FEF2F2] hover:text-red-mp">
            <LogOut className="h-4 w-4" /> Keluar
          </Button>
        }
      />
      <div className="space-y-5">
        <ProfileForm me={me} />
        <RoleRequestCard me={me} />
      </div>
    </div>
  );
}
