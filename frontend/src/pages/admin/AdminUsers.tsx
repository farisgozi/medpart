import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CardSkeleton, EmptyState, ErrorNote, PageHeader } from "@/components/common";
import { useMe } from "@/hooks/useMe";
import { apiGet, apiPatch, errorMessage } from "@/lib/api";
import type { RoleOut, UsersPage } from "@/lib/types";
import { fmtTanggal } from "@/lib/format";

const LABEL: Record<string, string> = { admin: "Admin Sistem", panitia: "Panitia Event", mahasiswa: "Mahasiswa" };

export default function AdminUsers() {
  const qc = useQueryClient();
  const { me } = useMe();
  const [q, setQ] = useState("");
  const users = useQuery({ queryKey: ["admin-users"], queryFn: () => apiGet<UsersPage>("/users") });
  const setRole = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: string }) => apiPatch<RoleOut>(`/users/${userId}/role`, { role }),
    onSuccess: (r) => {
      toast.success(`Role diperbarui menjadi ${LABEL[r.role] ?? r.role}`);
      qc.invalidateQueries({ queryKey: ["admin-users"] });
      if (r.user_id === me?.user_id) qc.invalidateQueries({ queryKey: ["me"] });
    },
    onError: (e) => toast.error(errorMessage(e) === "Keep at least one admin" ? "Sistem harus memiliki minimal satu admin" : errorMessage(e)),
  });
  const term = q.trim().toLowerCase();
  const rows = (users.data?.users ?? []).filter((u) => !term || [u.nama, u.email, u.nim].some((x) => x?.toLowerCase().includes(term)));

  return (
    <div>
      <PageHeader title="Kelola pengguna" subtitle="Atur role mahasiswa, panitia, dan admin" />
      <div className="relative mb-4 max-w-md">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8E9EB8]" />
        <Input data-testid="users-search-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nama, email, atau NIM" className="mp-input pl-10" />
      </div>
      {users.isLoading && <CardSkeleton rows={3} />}
      {users.isError && <ErrorNote />}
      {users.data && rows.length === 0 && <EmptyState testId="users-empty" title="Pengguna tidak ditemukan" />}
      {rows.length > 0 && (
        <div className="mp-card overflow-hidden">
          <Table data-testid="users-table">
            <TableHeader>
              <TableRow className="bg-page/60">
                <TableHead>Pengguna</TableHead>
                <TableHead className="hidden md:table-cell">NIM</TableHead>
                <TableHead className="hidden md:table-cell">Bergabung</TableHead>
                <TableHead className="w-48">Role</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((u) => (
                <TableRow key={u.user_id} data-testid={`users-row-${u.user_id}`}>
                  <TableCell>
                    <p className="font-semibold text-ink">{u.nama ?? "-"}</p>
                    <p className="text-xs text-slate-mp">{u.email}</p>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">{u.nim ?? "-"}</TableCell>
                  <TableCell className="hidden md:table-cell">{u.created_at ? fmtTanggal(u.created_at) : "-"}</TableCell>
                  <TableCell>
                    <Select value={u.role} onValueChange={(v: string) => v !== u.role && setRole.mutate({ userId: u.user_id, role: v })}>
                      <SelectTrigger className="h-9 w-full rounded-lg" data-testid={`users-role-select-${u.user_id}`}>
                        <SelectValue>{(v: unknown) => LABEL[String(v)] ?? String(v)}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {(users.data?.roles ?? []).map((r) => (
                          <SelectItem key={r} value={r} data-testid={`users-role-option-${r}`}>{LABEL[r] ?? r}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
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
