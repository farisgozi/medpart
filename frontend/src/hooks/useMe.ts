import { useAuth } from "@clerk/react";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api";
import type { EventMyStatus, Kategori, Me, TodayOut } from "@/lib/types";
import { dateToKey } from "@/lib/format";

export function useMe() {
  const { isSignedIn, isLoaded } = useAuth();
  const q = useQuery({ queryKey: ["me"], queryFn: () => apiGet<Me>("/me"), enabled: !!isSignedIn, staleTime: 30_000 });
  return {
    me: q.data,
    isLoaded,
    isSignedIn: !!isSignedIn,
    isLoading: !isLoaded || (!!isSignedIn && q.isLoading),
    isError: q.isError,
  };
}

export function useKategori() {
  return useQuery({ queryKey: ["kategori"], queryFn: () => apiGet<Kategori[]>("/kategori"), staleTime: 5 * 60_000 });
}

/** Server-anchored "today" in campus time; falls back to the device date when offline. */
export function useToday(): string {
  const q = useQuery({ queryKey: ["today"], queryFn: () => apiGet<TodayOut>("/meta/today"), staleTime: 10 * 60_000, retry: false });
  return q.data?.today ?? dateToKey(new Date());
}

export function useMyEventStatus(eventId: string | undefined) {
  const { isSignedIn } = useAuth();
  return useQuery({
    queryKey: ["event-saya", eventId],
    queryFn: () => apiGet<EventMyStatus>(`/events/${eventId}/saya`),
    enabled: !!isSignedIn && !!eventId,
  });
}
