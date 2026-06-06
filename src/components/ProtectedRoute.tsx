"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";

import { useAuth } from "@/context/AuthContext";
import { DisabledAccount } from "@/components/DisabledAccount";
import { InactiveAccount } from "@/components/InactiveAccount";
import { LoadingScreen } from "@/components/LoadingScreen";
import { PendingActivation } from "@/components/PendingActivation";
import type { UserRole } from "@/lib/types";

interface ProtectedRouteProps {
  role: UserRole;
  children: ReactNode;
}

export function ProtectedRoute({ role, children }: ProtectedRouteProps) {
  const router = useRouter();
  const { loading, profile } = useAuth();

  useEffect(() => {
    if (loading) {
      return;
    }

    if (!profile) {
      router.replace("/");
      return;
    }

    if (profile.status === "active" && profile.role !== role) {
      router.replace(profile.role === "admin" ? "/admin" : "/dashboard");
    }
  }, [loading, profile, role, router]);

  if (loading) {
    return <LoadingScreen />;
  }

  if (!profile) {
    return <LoadingScreen label="Opening sign in" />;
  }

  if (profile.status === "disabled") {
    return <DisabledAccount />;
  }

  if (profile.status === "inactive") {
    return <InactiveAccount />;
  }

  if (profile.status === "pending" && role !== "client") {
    return <PendingActivation />;
  }

  if (profile.role !== role) {
    return <LoadingScreen label="Redirecting" />;
  }

  return <>{children}</>;
}
