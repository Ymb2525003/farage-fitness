"use client";

import { Mail, ShieldCheck, UserRound, UsersRound } from "lucide-react";
import { useMemo } from "react";

import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { useCoachClientRequestsForCoach } from "@/hooks/useCoachInbox";
import { useMealPlansForCoach } from "@/hooks/useMeals";
import { useUsers } from "@/hooks/useUsers";
import { isPastDateKey } from "@/lib/date";

export function AdminProfile() {
  const { profile } = useAuth();
  const { users } = useUsers();
  const { plans } = useMealPlansForCoach(profile?.email);
  const { connections } = useCoachClientRequestsForCoach(profile?.email);

  const activeManagedClients = useMemo(() => {
    const plannedUserIds = new Set(plans.map((plan) => plan.userId));
    const connectedEmails = new Set(
      connections
        .filter((connection) => connection.status === "accepted")
        .map((connection) => connection.clientEmail.toLowerCase())
    );

    return users.filter(
      (user) =>
        user.role === "client" &&
        user.status === "active" &&
        !isPastDateKey(user.subscriptionEndsAt) &&
        (plannedUserIds.has(user.uid) || connectedEmails.has(user.email.toLowerCase()))
    ).length;
  }, [connections, plans, users]);

  return (
    <AppShell eyebrow="Admin Profile" title="Coach profile">
      <section className="grid gap-4 lg:grid-cols-3">
        <article className="rounded-lg border border-slate-800 bg-slate-900/70 p-5 shadow-glow">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-emerald-400/10 text-emerald-300">
              <UserRound className="h-5 w-5" aria-hidden />
            </div>
            <div>
              <p className="text-xs font-black uppercase tracking-[0.18em] text-slate-500">
                Admin Name
              </p>
              <h2 className="mt-1 text-xl font-black text-white">{profile?.name ?? "Admin"}</h2>
            </div>
          </div>
        </article>

        <article className="rounded-lg border border-slate-800 bg-slate-900/70 p-5 shadow-glow">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-cyan-400/10 text-cyan-200">
              <Mail className="h-5 w-5" aria-hidden />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-black uppercase tracking-[0.18em] text-slate-500">
                Admin Email
              </p>
              <h2 className="mt-1 truncate text-xl font-black text-white">
                {profile?.email ?? "No email"}
              </h2>
            </div>
          </div>
        </article>

        <article className="rounded-lg border border-slate-800 bg-slate-900/70 p-5 shadow-glow">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-emerald-400/10 text-emerald-300">
              <UsersRound className="h-5 w-5" aria-hidden />
            </div>
            <div>
              <p className="text-xs font-black uppercase tracking-[0.18em] text-slate-500">
                Active Clients Managed
              </p>
              <h2 className="mt-1 text-xl font-black text-white">{activeManagedClients}</h2>
            </div>
          </div>
        </article>
      </section>

      <section className="mt-6 rounded-lg border border-slate-800 bg-slate-900/70 p-5 shadow-glow">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-emerald-400/10 text-emerald-300">
            <ShieldCheck className="h-5 w-5" aria-hidden />
          </div>
          <div>
            <p className="text-xs font-black uppercase tracking-[0.18em] text-emerald-300">
              Role
            </p>
            <h2 className="mt-1 text-xl font-black text-white">Administrator</h2>
            <p className="mt-2 text-sm leading-6 text-slate-400">
              This role can send intake requests, activate coaching periods, build meal plans, and
              manage client status.
            </p>
          </div>
        </div>
      </section>
    </AppShell>
  );
}
