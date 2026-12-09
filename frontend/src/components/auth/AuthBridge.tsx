import { useEffect, useRef } from "react";
import { useAuth } from "@clerk/react";
import { setTokenGetter } from "@/lib/api";
import { beginSession } from "@/lib/session";

/** Registers Clerk's getToken with the fetch layer and wipes cached data when the account changes. */
export default function AuthBridge() {
  const { getToken, userId, isLoaded } = useAuth();
  // Assigned during render so the very first queries already carry the token.
  setTokenGetter(() => getToken());

  const prev = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (!isLoaded) return;
    if (prev.current !== undefined && prev.current !== (userId ?? null)) beginSession();
    prev.current = userId ?? null;
  }, [userId, isLoaded]);
  return null;
}
