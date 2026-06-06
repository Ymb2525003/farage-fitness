"use client";

import { CalendarClock, LogOut } from "lucide-react";

import { useAuth } from "@/context/AuthContext";

export function InactiveAccount() {
  const { logout, profile } = useAuth();

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-6 py-10 text-slate-100">
      <section className="w-full max-w-xl rounded-lg border border-amber-400/30 bg-slate-900/80 p-8 shadow-glow">
        <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-lg border border-amber-400/30 bg-amber-400/10 text-amber-300">
          <CalendarClock className="h-7 w-7" aria-hidden />
        </div>
        <p className="text-sm font-semibold uppercase tracking-[0.24em] text-amber-300">
          Coaching period ended
        </p>
        <h1 className="mt-3 text-3xl font-black text-white sm:text-4xl">
          Your meal-plan access is paused.
        </h1>
        <p className="mt-4 text-base leading-7 text-slate-300">
          {profile?.name ?? "Athlete"}, ask your coach to renew your active dates. Your account and
          plan history remain stored safely.
        </p>
        <button
          type="button"
          onClick={() => logout()}
          className="mt-8 inline-flex items-center gap-2 rounded-md border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-200 transition hover:border-slate-500 hover:bg-slate-800"
        >
          <LogOut className="h-4 w-4" aria-hidden />
          Sign out
        </button>
      </section>
    </main>
  );
}
