"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  MessageSquare,
  Pencil,
  Plus,
  Trash2,
  UserRound,
  UserX,
  Utensils
} from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";

import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import {
  useCoachClientRequestsForCoach,
  useMealChangeFeedbackForCoach,
  useMealPlanRequestsForCoach
} from "@/hooks/useCoachInbox";
import { useMealPlansForCoach } from "@/hooks/useMeals";
import { useUsers } from "@/hooks/useUsers";
import {
  activateClientSubscription,
  deleteMealPlanForClient,
  runSubscriptionExpirySweep,
  setUserStatus
} from "@/lib/clientData";
import { addDaysKey, daysUntil, isPastDateKey, todayKey } from "@/lib/date";
import type { AppUser } from "@/lib/types";

function clientCounts(clients: AppUser[]) {
  return {
    total: clients.length,
    active: clients.filter((client) => client.status === "active" && !isPastDateKey(client.subscriptionEndsAt)).length,
    pending: clients.filter((client) => client.status === "pending").length,
    inactive: clients.filter(
      (client) =>
        client.status === "inactive" || client.status === "disabled" || isPastDateKey(client.subscriptionEndsAt)
    ).length
  };
}

function statusTone(status?: AppUser["status"]) {
  if (status === "active") {
    return "border-emerald-400/30 bg-emerald-400/10 text-emerald-200";
  }

  if (status === "inactive" || status === "disabled") {
    return "border-rose-400/30 bg-rose-400/10 text-rose-200";
  }

  return "border-amber-400/30 bg-amber-400/10 text-amber-200";
}

function deadlineLabel(deadline?: string) {
  const remaining = daysUntil(deadline);

  if (remaining === null) {
    return "No end date";
  }

  if (remaining < 0) {
    return `${Math.abs(remaining)} days expired`;
  }

  if (remaining === 0) {
    return "Expires today";
  }

  return `${remaining} days left`;
}

export function AdminClientDetails({ clientId }: { clientId: string }) {
  const router = useRouter();
  const { profile } = useAuth();
  const { users, loading, error } = useUsers();
  const { plans } = useMealPlansForCoach(profile?.email);
  const { requests } = useMealPlanRequestsForCoach(profile?.email);
  const { feedback } = useMealChangeFeedbackForCoach(profile?.email);
  const { connections } = useCoachClientRequestsForCoach(profile?.email);
  const [startDate, setStartDate] = useState(todayKey());
  const [endDate, setEndDate] = useState(addDaysKey(30));
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [removingPlanId, setRemovingPlanId] = useState<string | null>(null);

  const clients = useMemo(() => users.filter((user) => user.role === "client"), [users]);
  const counts = useMemo(() => clientCounts(clients), [clients]);
  const client = useMemo(
    () => clients.find((entry) => entry.uid === clientId) ?? null,
    [clientId, clients]
  );
  const clientPlans = useMemo(
    () => plans.filter((plan) => plan.userId === clientId),
    [clientId, plans]
  );
  const clientRequests = useMemo(
    () => requests.filter((request) => request.userId === clientId),
    [clientId, requests]
  );
  const clientFeedback = useMemo(
    () =>
      feedback.filter(
        (item) =>
          item.userId === clientId ||
          (client ? item.userEmail.toLowerCase() === client.email.toLowerCase() : false)
      ),
    [client, clientId, feedback]
  );
  const connection = useMemo(
    () =>
      client
        ? connections.find(
            (item) => item.clientEmail.toLowerCase() === client.email.toLowerCase()
          )
        : undefined,
    [client, connections]
  );

  useEffect(() => {
    void runSubscriptionExpirySweep(todayKey());
  }, []);

  useEffect(() => {
    if (!client) {
      return;
    }

    setStartDate(client.subscriptionStartsAt || todayKey());
    setEndDate(client.subscriptionEndsAt || addDaysKey(30));
  }, [client]);

  const activity = useMemo(() => {
    const items = [
      ...clientRequests.map((request) => ({
        id: `request-${request.id}`,
        title: `Intake ${request.status}`,
        detail: request.answers.goal || "Intake form submitted",
        time: request.createdAtMs ?? 0
      })),
      ...clientPlans.map((plan) => ({
        id: `plan-${plan.id}`,
        title: `Plan assigned: ${plan.title}`,
        detail: `${plan.meals.length} meals, ${Math.round(plan.totals.calories)} kcal`,
        time: plan.updatedAtMs ?? plan.createdAtMs ?? 0
      })),
      ...clientFeedback.map((item) => ({
        id: `feedback-${item.id}`,
        title: `Feedback ${item.status}`,
        detail: `${item.mealTitle}: ${item.message}`,
        time: item.createdAtMs ?? 0
      }))
    ];

    return items.sort((first, second) => second.time - first.time);
  }, [clientFeedback, clientPlans, clientRequests]);

  function openBuilder(planId?: string) {
    if (!client) {
      return;
    }

    window.localStorage.setItem(
      "faraga-admin-open-client",
      JSON.stringify({ uid: client.uid, openBuilder: true, planId })
    );
    router.push("/admin/builder");
  }

  async function removePlan(planId: string, planTitle: string) {
    setMessage(null);

    if (!window.confirm(`Remove "${planTitle}" from ${client?.name ?? "this client"}?`)) {
      return;
    }

    setRemovingPlanId(planId);

    try {
      await deleteMealPlanForClient(planId);
      setMessage(`${planTitle} removed from ${client?.name ?? "client"}.`);
    } catch (caughtError) {
      setMessage(caughtError instanceof Error ? caughtError.message : "Could not remove meal plan.");
    } finally {
      setRemovingPlanId(null);
    }
  }

  async function activate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);

    if (!client) {
      return;
    }

    if (!startDate || !endDate) {
      setMessage("Choose both start and end dates.");
      return;
    }

    if (endDate < startDate) {
      setMessage("End date must be after the start date.");
      return;
    }

    setSubmitting(true);

    try {
      await activateClientSubscription(client.uid, startDate, endDate);
      setMessage(`${client.name} is active from ${startDate} to ${endDate}.`);
    } catch (caughtError) {
      setMessage(caughtError instanceof Error ? caughtError.message : "Could not activate client.");
    } finally {
      setSubmitting(false);
    }
  }

  async function deactivate() {
    if (!client) {
      return;
    }

    setSubmitting(true);
    setMessage(null);

    try {
      await setUserStatus(client.uid, "inactive");
      setMessage(`${client.name} moved to deactivated clients.`);
    } catch (caughtError) {
      setMessage(caughtError instanceof Error ? caughtError.message : "Could not deactivate client.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell
      eyebrow="Client Details"
      title={client ? client.name : "Client details"}
      actions={
        <Link
          href="/admin/clients"
          className="inline-flex min-h-10 items-center gap-2 rounded-md border border-slate-700 px-3 py-2 text-sm font-bold text-slate-200 transition hover:border-emerald-400/60 hover:bg-emerald-400/10"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Back to Clients
        </Link>
      }
    >
      <section className="mb-6 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {[
          ["Total Clients", counts.total],
          ["Active Clients", counts.active],
          ["Pending Clients", counts.pending],
          ["Deactivated Clients", counts.inactive]
        ].map(([label, value]) => (
          <article key={label} className="rounded-lg border border-slate-800 bg-slate-900/70 p-4 shadow-glow">
            <p className="text-xs font-black uppercase tracking-[0.18em] text-slate-500">{label}</p>
            <p className="mt-3 text-3xl font-black text-white">{value}</p>
          </article>
        ))}
      </section>

      {error ? (
        <p className="mb-4 rounded-md border border-rose-400/30 bg-rose-400/10 px-3 py-2 text-sm text-rose-200">
          {error}
        </p>
      ) : null}

      {loading ? (
        <p className="rounded-md border border-slate-800 bg-slate-900/70 px-3 py-3 text-sm text-slate-400">
          Loading client details
        </p>
      ) : null}

      {!loading && !client ? (
        <p className="rounded-md border border-slate-800 bg-slate-900/70 px-3 py-3 text-sm text-slate-400">
          This client was not found.
        </p>
      ) : null}

      {client ? (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
          <section className="space-y-6">
            <article className="rounded-lg border border-slate-800 bg-slate-900/70 p-5 shadow-glow">
              <div className="mb-5 flex flex-col gap-3 border-b border-slate-800 pb-5 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-emerald-300">
                    {client.status === "active" ? (
                      <CheckCircle2 className="h-6 w-6" aria-hidden />
                    ) : client.status === "pending" ? (
                      <UserRound className="h-6 w-6" aria-hidden />
                    ) : (
                      <UserX className="h-6 w-6" aria-hidden />
                    )}
                  </div>
                  <div>
                    <p className="text-xs font-black uppercase tracking-[0.18em] text-emerald-300">
                      Client Information
                    </p>
                    <h2 className="mt-1 text-2xl font-black text-white">{client.name}</h2>
                    <p className="mt-1 text-sm text-slate-400">{client.email}</p>
                  </div>
                </div>
                <span
                  className={`w-fit rounded-md border px-3 py-2 text-xs font-black uppercase tracking-[0.14em] ${statusTone(
                    client.status
                  )}`}
                >
                  {client.status === "disabled" ? "deactivated" : client.status}
                </span>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-md border border-slate-800 bg-slate-950 px-3 py-3">
                  <p className="text-xs font-black uppercase tracking-[0.14em] text-slate-500">
                    Start Date
                  </p>
                  <p className="mt-1 font-bold text-white">{client.subscriptionStartsAt || "Not set"}</p>
                </div>
                <div className="rounded-md border border-slate-800 bg-slate-950 px-3 py-3">
                  <p className="text-xs font-black uppercase tracking-[0.14em] text-slate-500">
                    End Date
                  </p>
                  <p className="mt-1 font-bold text-white">
                    {client.subscriptionEndsAt || "Not set"}{" "}
                    <span className="text-sm text-slate-500">{deadlineLabel(client.subscriptionEndsAt)}</span>
                  </p>
                </div>
                <div className="rounded-md border border-slate-800 bg-slate-950 px-3 py-3">
                  <p className="text-xs font-black uppercase tracking-[0.14em] text-slate-500">
                    Coach Connection
                  </p>
                  <p className="mt-1 font-bold text-white">{connection?.status ?? "No request"}</p>
                </div>
                <div className="rounded-md border border-slate-800 bg-slate-950 px-3 py-3">
                  <p className="text-xs font-black uppercase tracking-[0.14em] text-slate-500">
                    Assigned Plans
                  </p>
                  <p className="mt-1 font-bold text-white">{clientPlans.length}</p>
                </div>
              </div>
            </article>

            <article className="rounded-lg border border-slate-800 bg-slate-900/70 p-5 shadow-glow">
              <div className="mb-4 flex items-center justify-between gap-3 border-b border-slate-800 pb-4">
                <div>
                  <p className="text-xs font-black uppercase tracking-[0.18em] text-emerald-300">
                    Activity History
                  </p>
                  <h2 className="mt-1 text-xl font-black text-white">Client timeline</h2>
                </div>
                <CalendarDays className="h-5 w-5 text-slate-500" aria-hidden />
              </div>
              {activity.length === 0 ? (
                <p className="rounded-md border border-slate-800 bg-slate-950 px-3 py-3 text-sm text-slate-400">
                  No activity history yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {activity.map((item) => (
                    <article
                      key={item.id}
                      className="rounded-md border border-slate-800 bg-slate-950 px-3 py-3"
                    >
                      <p className="font-black text-white">{item.title}</p>
                      <p className="mt-1 text-sm leading-6 text-slate-400">{item.detail}</p>
                    </article>
                  ))}
                </div>
              )}
            </article>
          </section>

          <aside className="space-y-6">
            <form onSubmit={activate} className="rounded-lg border border-slate-800 bg-slate-900/70 p-5 shadow-glow">
              <div className="mb-4 border-b border-slate-800 pb-4">
                <p className="text-xs font-black uppercase tracking-[0.18em] text-emerald-300">
                  Activation Period
                </p>
                <h2 className="mt-1 text-xl font-black text-white">Set active dates</h2>
              </div>
              <div className="space-y-3">
                <label className="block">
                  <span className="mb-2 block text-sm font-semibold text-slate-300">Start date</span>
                  <input
                    value={startDate}
                    onChange={(event) => setStartDate(event.target.value)}
                    type="date"
                    className="min-h-11 w-full rounded-md border border-slate-700 bg-slate-950 px-3 text-sm text-white outline-none focus:border-emerald-400"
                  />
                </label>
                <label className="block">
                  <span className="mb-2 block text-sm font-semibold text-slate-300">End date</span>
                  <input
                    value={endDate}
                    onChange={(event) => setEndDate(event.target.value)}
                    min={startDate}
                    type="date"
                    className="min-h-11 w-full rounded-md border border-slate-700 bg-slate-950 px-3 text-sm text-white outline-none focus:border-emerald-400"
                  />
                </label>
              </div>
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded-md bg-emerald-500 px-3 py-2 text-sm font-black text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden />
                  Activate
                </button>
                <button
                  type="button"
                  onClick={() => void deactivate()}
                  disabled={submitting || client.status !== "active"}
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded-md border border-rose-400/30 px-3 py-2 text-sm font-bold text-rose-200 transition hover:bg-rose-400/10 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <UserX className="h-4 w-4" aria-hidden />
                  Deactivate
                </button>
              </div>
              {message ? (
                <p className="mt-4 rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-300">
                  {message}
                </p>
              ) : null}
            </form>

            <section className="rounded-lg border border-slate-800 bg-slate-900/70 p-5 shadow-glow">
              <div className="mb-4 border-b border-slate-800 pb-4">
                <p className="text-xs font-black uppercase tracking-[0.18em] text-emerald-300">
                  Meal Plans
                </p>
                <h2 className="mt-1 text-xl font-black text-white">Assigned plans</h2>
              </div>
              {clientPlans.length === 0 ? (
                <p className="rounded-md border border-slate-800 bg-slate-950 px-3 py-3 text-sm text-slate-400">
                  No meal plan assigned yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {clientPlans.map((plan) => (
                    <article
                      key={plan.id}
                      className="rounded-md border border-slate-800 bg-slate-950 px-3 py-3"
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <p className="font-black text-white">{plan.title}</p>
                          <p className="mt-1 text-xs text-slate-500">
                            {plan.meals.length} meals - {Math.round(plan.totals.calories)} kcal
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => openBuilder(plan.id)}
                            className="inline-flex min-h-9 items-center justify-center gap-2 rounded-md border border-slate-700 px-3 py-2 text-xs font-bold text-slate-200 transition hover:border-emerald-400/60 hover:bg-emerald-400/10"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => void removePlan(plan.id, plan.title)}
                            disabled={removingPlanId === plan.id}
                            className="inline-flex min-h-9 items-center justify-center gap-2 rounded-md border border-rose-400/30 px-3 py-2 text-xs font-bold text-rose-200 transition hover:bg-rose-400/10 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden />
                            {removingPlanId === plan.id ? "Removing" : "Remove"}
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
              <button
                type="button"
                onClick={() => openBuilder()}
                className="mt-4 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-md bg-emerald-500 px-3 py-2 text-sm font-black text-slate-950 transition hover:bg-emerald-400"
              >
                <Plus className="h-4 w-4" aria-hidden />
                Make New Meal Plan
              </button>
            </section>

            <section className="rounded-lg border border-slate-800 bg-slate-900/70 p-5 shadow-glow">
              <div className="mb-4 border-b border-slate-800 pb-4">
                <p className="text-xs font-black uppercase tracking-[0.18em] text-emerald-300">
                  Requests
                </p>
                <h2 className="mt-1 text-xl font-black text-white">Client requests</h2>
              </div>
              <div className="grid gap-2">
                <div className="rounded-md border border-slate-800 bg-slate-950 px-3 py-3">
                  <ClipboardList className="mb-2 h-4 w-4 text-emerald-300" aria-hidden />
                  <p className="text-sm font-bold text-white">{clientRequests.length} intake forms</p>
                </div>
                <div className="rounded-md border border-slate-800 bg-slate-950 px-3 py-3">
                  <MessageSquare className="mb-2 h-4 w-4 text-rose-200" aria-hidden />
                  <p className="text-sm font-bold text-white">{clientFeedback.length} change requests</p>
                </div>
                <div className="rounded-md border border-slate-800 bg-slate-950 px-3 py-3">
                  <Utensils className="mb-2 h-4 w-4 text-cyan-200" aria-hidden />
                  <p className="text-sm font-bold text-white">{clientPlans.length} meal plans</p>
                </div>
              </div>
            </section>
          </aside>
        </div>
      ) : null}
    </AppShell>
  );
}
