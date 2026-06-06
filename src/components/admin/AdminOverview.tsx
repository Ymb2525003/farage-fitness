"use client";

import Link from "next/link";
import { CalendarClock, ClipboardList, MessageSquare, Send, Utensils } from "lucide-react";
import { useEffect, useMemo } from "react";

import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { useMealChangeFeedbackForCoach, useMealPlanRequestsForCoach } from "@/hooks/useCoachInbox";
import { useMealPlansForCoach } from "@/hooks/useMeals";
import { runSubscriptionExpirySweep } from "@/lib/clientData";
import { daysUntil, todayKey } from "@/lib/date";

function OverviewCard({
  label,
  value,
  detail,
  icon: Icon,
  href
}: {
  label: string;
  value: string | number;
  detail: string;
  icon: typeof ClipboardList;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="rounded-lg border border-slate-800 bg-slate-900/70 p-5 shadow-glow transition hover:-translate-y-0.5 hover:border-emerald-400/50"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.18em] text-emerald-300">
            {label}
          </p>
          <p className="mt-3 text-3xl font-black text-white">{value}</p>
        </div>
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-emerald-400/10 text-emerald-300">
          <Icon className="h-5 w-5" aria-hidden />
        </div>
      </div>
      <p className="mt-4 text-sm leading-6 text-slate-400">{detail}</p>
    </Link>
  );
}

export function AdminOverview() {
  const { profile } = useAuth();
  const { requests, loading: requestsLoading } = useMealPlanRequestsForCoach(profile?.email);
  const { feedback, loading: feedbackLoading } = useMealChangeFeedbackForCoach(profile?.email);
  const { plans, loading: plansLoading } = useMealPlansForCoach(profile?.email);

  useEffect(() => {
    void runSubscriptionExpirySweep(todayKey());
  }, []);

  const openIntakes = requests.filter((request) => request.status !== "closed");
  const openFeedback = feedback.filter(
    (item) => item.status !== "closed" && item.status !== "done" && item.status !== "rejected"
  );
  const expiringPlans = useMemo(
    () =>
      plans.filter((plan) => {
        const remaining = daysUntil(plan.deadline);
        return remaining !== null && remaining >= 0 && remaining <= 7;
      }),
    [plans]
  );

  return (
    <AppShell eyebrow="Admin Dashboard" title="Coach overview">
      <section className="grid gap-4 lg:grid-cols-2 xl:grid-cols-4">
        <OverviewCard
          label="Open Intakes"
          value={requestsLoading ? "..." : openIntakes.length}
          detail="Client forms ready to review before plan creation."
          icon={ClipboardList}
          href="/admin/clients"
        />
        <OverviewCard
          label="Meal Feedback"
          value={feedbackLoading ? "..." : openFeedback.length}
          detail="Client meal-change requests waiting for a coach response."
          icon={MessageSquare}
          href="/admin/feedback"
        />
        <OverviewCard
          label="Assigned Plans"
          value={plansLoading ? "..." : plans.length}
          detail="Meal plans currently saved by this admin account."
          icon={Utensils}
          href="/admin/clients"
        />
        <OverviewCard
          label="Expiring Soon"
          value={plansLoading ? "..." : expiringPlans.length}
          detail="Plans with deadlines inside the next seven days."
          icon={CalendarClock}
          href="/admin/clients"
        />
      </section>

      <section className="mt-6 rounded-lg border border-slate-800 bg-slate-900/70 p-5 shadow-glow">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.18em] text-emerald-300">
              Next Action
            </p>
            <h2 className="mt-2 text-2xl font-black text-white">Start with a client request</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
              Send an intake form, review the client data from the Clients page, then build the meal
              plan from that client profile.
            </p>
          </div>
          <Link
            href="/admin/intake"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-emerald-500 px-4 py-2 text-sm font-black text-slate-950 transition hover:bg-emerald-400"
          >
            <Send className="h-4 w-4" aria-hidden />
            Send Intake Form Request
          </Link>
        </div>
      </section>
    </AppShell>
  );
}
