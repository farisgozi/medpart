import { Navigate } from "react-router-dom";
import { LogoMark } from "@/components/common";
import { useMe } from "@/hooks/useMe";

/** Entry: signed-out → login (design 01); signed-in → the role's home screen. */
export default function Home() {
  const { isLoaded, isSignedIn, me, isLoading, isError } = useMe();
  if (!isLoaded || (isSignedIn && isLoading))
    return (
      <div className="flex min-h-svh items-center justify-center bg-page" data-testid="home-splash">
        <LogoMark size="lg" className="animate-pulse" />
      </div>
    );
  if (!isSignedIn) return <Navigate to="/sign-in" replace />;
  if (isError || !me) return <Navigate to="/kalender" replace />;
  const target = me.role === "admin" ? "/admin/pengajuan" : me.role === "panitia" ? "/panitia/event" : "/kalender";
  return <Navigate to={target} replace />;
}
