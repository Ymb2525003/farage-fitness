"use client";

import { useEffect, useState } from "react";

import { apiJson } from "@/lib/clientApi";
import type { AppUser } from "@/lib/types";

export function useUsers() {
  const [users, setUsers] = useState<AppUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    async function loadUsers(showLoading = false) {
      if (showLoading) {
        setLoading(true);
      }

      try {
        const response = await apiJson<{ users: AppUser[] }>("/api/users", { method: "GET" });

        if (mounted) {
          setUsers(response.users);
          setError(null);
          setLoading(false);
        }
      } catch (caughtError) {
        if (mounted) {
          setError(caughtError instanceof Error ? caughtError.message : "Could not load users.");
          setLoading(false);
        }
      }
    }

    void loadUsers(true);
    const refreshVisibleUsers = () => {
      if (document.visibilityState === "visible") {
        void loadUsers(false);
      }
    };
    const timer = window.setInterval(() => {
      void loadUsers(false);
    }, 5000);
    window.addEventListener("focus", refreshVisibleUsers);
    document.addEventListener("visibilitychange", refreshVisibleUsers);

    return () => {
      mounted = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshVisibleUsers);
      document.removeEventListener("visibilitychange", refreshVisibleUsers);
    };
  }, []);

  return { users, loading, error };
}
