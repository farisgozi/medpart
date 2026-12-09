import type { ReactNode } from "react";
import { Link, Navigate } from "react-router-dom";
import { Show } from "@clerk/react";
import { ShieldAlert } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { CardSkeleton, EmptyState, ErrorNote } from "@/components/common";
import { useMe } from "@/hooks/useMe";
import type { Role } from "@/lib/types";

export function RequireAuth({ children }: { children: ReactNode }) {
  return (
    <>
      <Show when="signed-in">{children}</Show>
      <Show when="signed-out">
        <Navigate to="/sign-in" replace />
      </Show>
    </>
  );
}

/** UI-side gate only; the server re-checks the role on every request. */
export function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  return (
    <RequireAuth>
      <RoleGate roles={roles}>{children}</RoleGate>
    </RequireAuth>
  );
}

function RoleGate({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { me, isLoading, isError } = useMe();
  if (isLoading) return <CardSkeleton rows={3} />;
  if (isError || !me) return <ErrorNote />;
  if (!roles.includes(me.role))
    return (
      <EmptyState
        testId="access-denied"
        icon={<ShieldAlert className="h-6 w-6" />}
        title="Halaman ini khusus untuk role tertentu"
        description={roles.includes("panitia") ? "Ajukan role Panitia dari halaman Profil, lalu tunggu persetujuan Admin Sistem." : "Halaman ini hanya untuk Admin Sistem."}
        action={
          <Link to="/profil" className={buttonVariants({ variant: "outline" })} data-testid="access-denied-profile-link">
            Buka Profil
          </Link>
        }
      />
    );
  return <>{children}</>;
}
