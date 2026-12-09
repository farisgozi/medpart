import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, UserCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CardSkeleton, EmptyState, ErrorNote, KeyValue, PageHeader, Pill } from "@/components/common";
import { apiGet, apiPost, errorMessage } from "@/lib/api";
import type { ReqStatus, RoleRequest } from "@/lib/types";
import { relativeTime } from "@/lib/format";

function statusPill(s: ReqStatus) {
  if (s === "menunggu") return <Pill tone="amber">Menunggu</Pill>;
  if (s === "disetujui") return <Pill tone="green">Disetujui</Pill>;
  return <Pill tone="red">Ditolak</Pill>;
}

export default function AdminRoleRequests() {
  const qc = useQueryClient();
  const [status, setStatus] = useState<ReqStatus | "semua">("menunggu");
  const [decide, setDecide] = useState<{ req: RoleRequest; action: "setujui" | "tolak" } | null>(null);
  const [catatan, setCatatan] = useState("");
  const q = useQuery({
    queryKey: ["admin-role", status],
    queryFn: () => apiGet<RoleRequest[]>(`/admin/role-requests${status === "semua" ? "" : `?status=${status}`}`),
  });
  const act = useMutation({
    mutationFn: ({ req, action }: { req: RoleRequest; action: "setujui" | "tolak" }) => apiPost<RoleRequest>(`/admin/role-requests/${req.id}/${action}`, { catatan: catatan.trim() || null }),
    onSuccess: (r) => {
      toast.success(r.status === "disetujui" ? "Role berhasil disetujui" : "Permintaan role ditolak", {
        description: r.status === "disetujui" ? `${r.nama} kini memiliki hak akses Panitia Event` : undefined,
      });
      qc.invalidateQueries({ queryKey: ["admin-role"] });
      qc.invalidateQueries({ queryKey: ["admin-users"] });
      setDecide(null);
      setCatatan("");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <div>
      <PageHeader title="Permintaan role" subtitle="Periksa data pengguna dan role yang diajukan" />
      <Tabs value={status} onValueChange={(v) => setStatus(v as ReqStatus | "semua")}>
        <TabsList className="mb-5" data-testid="admin-role-filter">
          <TabsTrigger value="menunggu" data-testid="admin-role-filter-menunggu">Menunggu</TabsTrigger>
          <TabsTrigger value="semua" data-testid="admin-role-filter-semua">Semua</TabsTrigger>
        </TabsList>
      </Tabs>
      {q.isLoading && <CardSkeleton rows={2} />}
      {q.isError && <ErrorNote />}
      {q.data?.length === 0 && <EmptyState testId="admin-role-empty" icon={<UserCheck className="h-6 w-6" />} title="Tidak ada pengajuan role" description="Permintaan role panitia dari mahasiswa akan tampil di sini." />}
      <div className="grid gap-4 md:grid-cols-2" data-testid="admin-role-list">
        {q.data?.map((r) => (
          <div key={r.id} className="mp-card p-5" data-testid={`admin-role-item-${r.id}`}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-bold text-ink">{r.nama ?? "Tanpa nama"}</p>
                <p className="text-xs text-slate-mp">{r.email}</p>
              </div>
              {statusPill(r.status)}
            </div>
            <div className="mt-3 rounded-xl bg-page p-3">
              <KeyValue label="NIM" value={r.nim ?? "-"} />
              <KeyValue label="Role diajukan" value="Panitia Event" />
              <KeyValue label="Organisasi" value={r.nama_organisasi} testId="role-request-org" />
              <KeyValue label="Kontak" value={r.kontak} />
            </div>
            {r.alasan && <p className="mt-3 text-sm italic text-ink-soft">“{r.alasan}”</p>}
            {r.catatan_admin && <p className="mt-2 text-xs text-slate-mp">Catatan admin: {r.catatan_admin}</p>}
            <p className="mt-2 text-[11px] text-[#8E9EB8]">Diajukan {relativeTime(r.created_at)}</p>
            {r.status === "menunggu" && (
              <div className="mt-4 grid grid-cols-2 gap-2">
                <Button variant="outline" className="mp-btn border-red-mp/40 text-red-mp hover:bg-[#FEF2F2] hover:text-red-mp" onClick={() => setDecide({ req: r, action: "tolak" })} data-testid={`role-reject-${r.id}`}>
                  Tolak
                </Button>
                <Button className="mp-btn bg-green-mp hover:bg-[#166534]" onClick={() => setDecide({ req: r, action: "setujui" })} data-testid={`role-approve-${r.id}`}>
                  Setujui
                </Button>
              </div>
            )}
          </div>
        ))}
      </div>

      <Dialog open={!!decide} onOpenChange={(o: boolean) => !o && setDecide(null)}>
        <DialogContent data-testid="role-decision-dialog" className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{decide?.action === "setujui" ? "Setujui role Panitia?" : "Tolak permintaan role?"}</DialogTitle>
            <DialogDescription>
              {decide?.action === "setujui"
                ? `${decide.req.nama} akan mendapat hak akses Panitia Event untuk ${decide.req.nama_organisasi}.`
                : "Pengguna akan menerima notifikasi penolakan."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="role-note">Catatan (opsional)</Label>
            <Textarea id="role-note" data-testid="role-decision-note" value={catatan} onChange={(e) => setCatatan(e.target.value)} className="rounded-xl border-line" />
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDecide(null)} data-testid="role-decision-cancel">Batal</Button>
            <Button
              variant={decide?.action === "tolak" ? "destructive" : "default"}
              disabled={act.isPending}
              onClick={() => decide && act.mutate(decide)}
              data-testid="role-decision-confirm"
            >
              {act.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Konfirmasi
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
