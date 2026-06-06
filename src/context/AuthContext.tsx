"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode
} from "react";

import { apiJson } from "@/lib/clientApi";
import type { AppUser } from "@/lib/types";

interface AuthContextValue {
  profile: AppUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    apiJson<{ user: AppUser | null }>("/api/auth/me", { method: "GET" })
      .then((response) => {
        if (mounted) {
          setProfile(response.user);
        }
      })
      .catch(() => {
        if (mounted) {
          setProfile(null);
        }
      })
      .finally(() => {
        if (mounted) {
          setLoading(false);
        }
      });

    return () => {
      mounted = false;
    };
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const response = await apiJson<{ user: AppUser }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password })
      });

      setProfile(response.user);
    },
    []
  );

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      const response = await apiJson<{ user: AppUser }>("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({ name, email, password })
      });

      setProfile(response.user);
    },
    []
  );

  const logout = useCallback(async () => {
    await apiJson<{ ok: boolean }>("/api/auth/logout", {
      method: "POST"
    });
    setProfile(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      profile,
      loading,
      login,
      register,
      logout
    }),
    [profile, loading, login, register, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider.");
  }

  return context;
}
