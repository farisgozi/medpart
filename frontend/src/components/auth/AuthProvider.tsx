import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { apiGet, apiPost } from "@/lib/api";
import { beginSession } from "@/lib/session";
import type { Me } from "@/lib/types";

type AuthStatus = "loading" | "signed-in" | "signed-out";

interface AuthContextValue {
  status: AuthStatus;
  isLoaded: boolean;
  isSignedIn: boolean;
  refreshSession: () => Promise<void>;
  login: (login: string, password: string) => Promise<void>;
  register: (body: { email: string; password: string; nama: string; nim: string }) => Promise<void>;
  logout: (redirectTo?: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const qc = useQueryClient();
  const navigate = useNavigate();

  const refreshSession = useCallback(async () => {
    try {
      const me = await apiGet<Me>("/auth/session");
      qc.setQueryData(["me"], me);
      setStatus("signed-in");
    } catch {
      qc.removeQueries({ queryKey: ["me"] });
      setStatus("signed-out");
    }
  }, [qc]);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const login = useCallback(
    async (loginId: string, password: string) => {
      const res = await apiPost<{ me: Me }>("/auth/login", { login: loginId, password });
      beginSession();
      qc.setQueryData(["me"], res.me);
      setStatus("signed-in");
    },
    [qc],
  );

  const register = useCallback(
    async (body: { email: string; password: string; nama: string; nim: string }) => {
      const res = await apiPost<{ me: Me }>("/auth/register", body);
      beginSession();
      qc.setQueryData(["me"], res.me);
      setStatus("signed-in");
    },
    [qc],
  );

  const logout = useCallback(
    async (redirectTo = "/") => {
      try {
        await apiPost("/auth/logout");
      } catch {
        /* cookie may already be gone */
      }
      qc.clear();
      setStatus("signed-out");
      navigate(redirectTo, { replace: true });
    },
    [qc, navigate],
  );

  const value = useMemo(
    () => ({
      status,
      isLoaded: status !== "loading",
      isSignedIn: status === "signed-in",
      refreshSession,
      login,
      register,
      logout,
    }),
    [status, refreshSession, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth harus di dalam AuthProvider");
  return ctx;
}