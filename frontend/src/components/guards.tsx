import type { ReactNode } from "react";
import { Link, Navigate } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { CardSkeleton, EmptyState, ErrorNote } from "@/components/common";
import { useAuth } from "@/components/auth/AuthProvider";
import { useMe } from "@/hooks/useMe";
import type { Role } from "@/lib/types";

export function RequireAuth({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded) return <CardSkeleton rows={2} />;
  if (!isSignedIn) return <Navigate to="/sign-in" replace />;
  return <>{children}</>;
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