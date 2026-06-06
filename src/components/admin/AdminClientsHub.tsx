"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock3,
  MessageSquare,
  Plus,
  Search,
  Send,
  UserRound,
  UserX
} from "lucide-react";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";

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
  runSubscriptionExpirySweep,
  sendCoachClientRequest,
  setUserStatus,
  updateMealChangeFeedbackComment
} from "@/lib/clientData";
import { addDaysKey, daysUntil, formatTime, isPastDateKey, todayKey } from "@/lib/date";
import type { AppUser, CoachClientRequest, MealChangeFeedback, MealPlanRequest } from "@/lib/types";

type ClientTab = "all" | "pending" | "active" | "inactive";

const tabs: Array<{ key: ClientTab; label: string }> = [
  { key: "all", label: "All" },
  { key: "pending", label: "Pending" },
  { key: "active", label: "Active" },
  { key: "inactive", label: "Deactivated" }
];

const requestFields: Array<{ key: keyof MealPlanRequest["answers"]; label: string }> = [
  { key: "goal", label: "Goal" },
  { key: "weight", label: "Weight" },
  { key: "height", label: "Height" },
  { key: "age", label: "Age" },
  { key: "activityLevel", label: "Activity" },
  { key: "mealsPerDay", label: "Meals/day" },
  { key: "foodPreferences", label: "Preferences" },
  { key: "allergiesDigestion", label: "Allergies/digestion" }
];

function statusBadge(client: AppUser) {
  if (client.status === "active") {
    return "border-emerald-400/30 bg-emerald-400/10 text-emerald-200";
  }

  if (client.status === "inactive" || client.status === "disabled") {
    return "border-rose-400/30 bg-rose-400/10 text-rose-200";
  }

  return "border-amber-400/30 bg-amber-400/10 text-amber-200";
}

function deadlineLabel(deadline?: string) {
  const remaining = daysUntil(deadline);

  if (remaining === null) {
    return "No deadline";
  }

  if (remaining < 0) {
    return `${Math.abs(remaining)} days expired`;
  }

  if (remaining === 0) {
    return "Expires today";
  }

  return `${remaining} days left`;
}

function newestFeedbackForClient(feedback: MealChangeFeedback[], client: AppUser) {
  return feedback.filter(
    (item) =>
      item.status === "new" &&
      (item.userId === client.uid || item.userEmail.toLowerCase() === client.email.toLowerCase())
  );
}

function feedbackStatusTone(status: MealChangeFeedback["status"]) {
  if (status === "new") {
    return "border-rose-400/30 bg-rose-400/10 text-rose-200";
  }

  if (status === "reviewed") {
    return "border-amber-400/30 bg-amber-400/10 text-amber-200";
  }

  if (status === "done" || status === "closed") {
    return "border-emerald-400/30 bg-emerald-400/10 text-emerald-200";
  }

  return "border-slate-700 bg-slate-900/70 text-slate-300";
}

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

function ClientAvatar({ client }: { client: AppUser }) {
  return (
    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-emerald-300">
      {client.status === "inactive" || client.status === "disabled" ? (
        <UserX className="h-5 w-5" aria-hidden />
      ) : client.status === "active" ? (
        <CheckCircle2 className="h-5 w-5" aria-hidden />
      ) : (
        <UserRound className="h-5 w-5" aria-hidden />
      )}
    </div>
  );
}

export function AdminClientsHub() {
  const router = useRouter();
  const { profile } = useAuth();
  const { users, loading, error } = useUsers();
  const {
    connections,
    loading: connectionsLoading,
    error: connectionsError
  } = useCoachClientRequestsForCoach(profile?.email);
  const {
    requests,
    loading: requestsLoading,
    error: requestsError
  } = useMealPlanRequestsForCoach(profile?.email);
  const {
    feedback,
    loading: feedbackLoading,
    error: feedbackError
  } = useMealChangeFeedbackForCoach(profile?.email);
  const { plans, loading: plansLoading, error: plansError } = useMealPlansForCoach(profile?.email);
  const [activeTab, setActiveTab] = useState<ClientTab>("all");
  const [search, setSearch] = useState("");
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [sendingEmail, setSendingEmail] = useState<string | null>(null);
  const [activationClientId, setActivationClientId] = useState<string | null>(null);
  const [activationStartDate, setActivationStartDate] = useState(todayKey());
  const [activationEndDate, setActivationEndDate] = useState(addDaysKey(30));
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [commentingFeedbackId, setCommentingFeedbackId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const cardClickTimer = useRef<number | null>(null);

  const clients = useMemo(() => users.filter((user) => user.role === "client"), [users]);
  const counts = useMemo(() => clientCounts(clients), [clients]);
  const acceptedEmails = useMemo(
    () =>
      new Set(
        connections
          .filter((connection) => connection.status === "accepted")
          .map((connection) => connection.clientEmail.toLowerCase())
      ),
    [connections]
  );
  const pendingEmails = useMemo(
    () =>
      new Set(
        connections
          .filter((connection) => connection.status === "pending")
          .map((connection) => connection.clientEmail.toLowerCase())
      ),
    [connections]
  );
  const connectionByEmail = useMemo(() => {
    const map = new Map<string, CoachClientRequest>();

    connections.forEach((connection) => {
      map.set(connection.clientEmail.toLowerCase(), connection);
    });

    return map;
  }, [connections]);
  const requestsByUser = useMemo(() => {
    const map = new Map<string, number>();

    requests.forEach((request) => {
      map.set(request.userId, (map.get(request.userId) ?? 0) + 1);
    });

    return map;
  }, [requests]);
  const latestRequestByUser = useMemo(() => {
    const map = new Map<string, MealPlanRequest>();

    requests.forEach((request) => {
      if (!map.has(request.userId)) {
        map.set(request.userId, request);
      }
    });

    return map;
  }, [requests]);
  const plansByUser = useMemo(() => {
    const map = new Map<string, number>();

    plans.forEach((plan) => {
      map.set(plan.userId, (map.get(plan.userId) ?? 0) + 1);
    });

    return map;
  }, [plans]);
  const planListByUser = useMemo(() => {
    const map = new Map<string, typeof plans>();

    plans.forEach((plan) => {
      map.set(plan.userId, [...(map.get(plan.userId) ?? []), plan]);
    });

    return map;
  }, [plans]);
  const feedbackByUser = useMemo(() => {
    const map = new Map<string, MealChangeFeedback[]>();

    feedback.forEach((item) => {
      map.set(item.userId, [...(map.get(item.userId) ?? []), item]);
    });

    return map;
  }, [feedback]);
  const latestPlanByUser = useMemo(() => {
    const map = new Map<string, (typeof plans)[number]>();

    plans.forEach((plan) => {
      if (!map.has(plan.userId)) {
        map.set(plan.userId, plan);
      }
    });

    return map;
  }, [plans]);
  const filteredClients = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();

    return clients
      .filter((client) => {
        if (normalizedSearch && !client.email.toLowerCase().includes(normalizedSearch)) {
          return false;
        }

        const expired = isPastDateKey(client.subscriptionEndsAt);

        if (activeTab === "all") {
          return true;
        }

        if (activeTab === "active") {
          return client.status === "active" && !expired;
        }

        if (activeTab === "inactive") {
          return client.status === "inactive" || client.status === "disabled" || expired;
        }

        return (
          client.status === "pending" ||
          (acceptedEmails.has(client.email.toLowerCase()) && !plansByUser.has(client.uid))
        );
      })
      .sort((first, second) => {
        if (activeTab !== "pending") {
          return (
            (second.updatedAtMs ?? second.createdAtMs ?? 0) -
            (first.updatedAtMs ?? first.createdAtMs ?? 0)
          );
        }

        const firstHasIntake = requestsByUser.has(first.uid);
        const secondHasIntake = requestsByUser.has(second.uid);

        if (firstHasIntake !== secondHasIntake) {
          return firstHasIntake ? -1 : 1;
        }

        return (second.createdAtMs ?? 0) - (first.createdAtMs ?? 0);
      });
  }, [acceptedEmails, activeTab, clients, plansByUser, requestsByUser, search]);

  useEffect(() => {
    void runSubscriptionExpirySweep(todayKey());

    return () => {
      if (cardClickTimer.current) {
        window.clearTimeout(cardClickTimer.current);
      }
    };
  }, []);

  function clickClientCard(clientId: string) {
    if (cardClickTimer.current) {
      window.clearTimeout(cardClickTimer.current);
    }

    cardClickTimer.current = window.setTimeout(() => {
      setSelectedClientId((current) => (current === clientId ? current : clientId));
      cardClickTimer.current = null;
    }, 160);
  }

  function doubleClickClientCard() {
    if (cardClickTimer.current) {
      window.clearTimeout(cardClickTimer.current);
      cardClickTimer.current = null;
    }

    setSelectedClientId(null);
  }

  async function sendIntake(client: AppUser) {
    if (!profile?.email) {
      setMessage("Coach email is missing.");
      return;
    }

    setMessage(null);
    setSendingEmail(client.email.toLowerCase());

    try {
      await sendCoachClientRequest({
        coachEmail: profile.email,
        coachName: profile.name,
        clientEmail: client.email
      });
      setMessage(`Intake sent to ${client.email}.`);
    } catch (caughtError) {
      setMessage(caughtError instanceof Error ? caughtError.message : "Unable to send intake.");
    } finally {
      setSendingEmail(null);
    }
  }

  function updateCommentDraft(feedbackId: string, value: string) {
    setCommentDrafts((current) => ({
      ...current,
      [feedbackId]: value
    }));
  }

  async function sendCoachComment(
    event: FormEvent<HTMLFormElement>,
    item: MealChangeFeedback
  ) {
    event.preventDefault();
    event.stopPropagation();

    const comment = (commentDrafts[item.id] ?? item.coachComment ?? "").trim();

    if (!comment) {
      setMessage("Write a coach comment before sending.");
      return;
    }

    setCommentingFeedbackId(item.id);
    setMessage(null);

    try {
      await updateMealChangeFeedbackComment(item.id, comment, profile?.name ?? "Coach");
      setMessage(`Comment sent to ${item.userName}.`);
    } catch (caughtError) {
      setMessage(caughtError instanceof Error ? caughtError.message : "Unable to send comment.");
    } finally {
      setCommentingFeedbackId(null);
    }
  }

  function openBuilder(client: AppUser) {
    const latestPlan = latestPlanByUser.get(client.uid);

    window.localStorage.setItem(
      "faraga-admin-open-client",
      JSON.stringify({ uid: client.uid, openBuilder: true, planId: latestPlan?.id })
    );
    router.push("/admin/builder");
  }

  function openActivationForm(client: AppUser) {
    setMessage(null);
    setActivationClientId((current) => (current === client.uid ? null : client.uid));
    setActivationStartDate(client.subscriptionStartsAt || todayKey());
    setActivationEndDate(client.subscriptionEndsAt && !isPastDateKey(client.subscriptionEndsAt) ? client.subscriptionEndsAt : addDaysKey(30));
  }

  async function activateClient(client: AppUser) {
    setMessage(null);

    if (!activationStartDate || !activationEndDate) {
      setMessage("Choose both start and end dates before activating this client.");
      return;
    }

    if (activationEndDate < activationStartDate) {
      setMessage("End date must be after the start date.");
      return;
    }

    try {
      await activateClientSubscription(client.uid, activationStartDate, activationEndDate);
      setActivationClientId(null);
      setMessage(`${client.name} is active from ${activationStartDate} to ${activationEndDate}.`);
    } catch (caughtError) {
      setMessage(caughtError instanceof Error ? caughtError.message : "Unable to activate client.");
    }
  }

  async function deactivateClient(client: AppUser) {
    setMessage(null);

    try {
      await setUserStatus(client.uid, "inactive");
      setMessage(`${client.name} moved to deactivated clients.`);
    } catch (caughtError) {
      setMessage(caughtError instanceof Error ? caughtError.message : "Unable to deactivate client.");
    }
  }

  return (
    <AppShell eyebrow="Client Management" title="Clients">
      <section className="mb-6 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Total Clients", value: counts.total, tab: "all" as ClientTab },
          { label: "Active Clients", value: counts.active, tab: "active" as ClientTab },
          { label: "Pending Clients", value: counts.pending, tab: "pending" as ClientTab },
          { label: "Deactivated Clients", value: counts.inactive, tab: "inactive" as ClientTab }
        ].map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={() => setActiveTab(card.tab)}
            className={`rounded-lg border p-4 text-left shadow-glow transition hover:-translate-y-0.5 hover:border-emerald-400/50 ${
              activeTab === card.tab
                ? "border-emerald-400/60 bg-emerald-400/10"
                : "border-slate-800 bg-slate-900/70"
            }`}
          >
            <p className="text-xs font-black uppercase tracking-[0.18em] text-slate-500">
              {card.label}
            </p>
            <p className="mt-3 text-3xl font-black text-white">{card.value}</p>
          </button>
        ))}
      </section>

      <section className="mb-6 rounded-lg border border-slate-800 bg-slate-900/70 p-4 shadow-glow">
        <div className="mb-4 grid gap-3 lg:grid-cols-[1fr_auto] lg:items-center">
          <label className="flex min-h-12 items-center gap-3 rounded-md border border-slate-700 bg-slate-950 px-3 focus-within:border-emerald-400">
            <Search className="h-4 w-4 text-slate-500" aria-hidden />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="w-full bg-transparent text-sm text-white outline-none placeholder:text-slate-600"
              placeholder="Search by client email"
              type="search"
            />
          </label>
          <div className="grid grid-cols-2 gap-2 rounded-md border border-slate-800 bg-slate-950 p-1 sm:grid-cols-4">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`rounded px-3 py-2 text-xs font-black transition ${
                  activeTab === tab.key
                    ? "bg-emerald-500 text-slate-950"
                    : "text-slate-400 hover:bg-emerald-400/10 hover:text-emerald-300"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {message ? (
          <p className="mb-4 rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-300">
            {message}
          </p>
        ) : null}

        {error || connectionsError || requestsError || feedbackError || plansError ? (
          <p className="mb-4 rounded-md border border-rose-400/30 bg-rose-400/10 px-3 py-2 text-sm text-rose-200">
            {error ?? connectionsError ?? requestsError ?? feedbackError ?? plansError}
          </p>
        ) : null}

        {loading || connectionsLoading || requestsLoading || feedbackLoading || plansLoading ? (
          <p className="rounded-md border border-slate-800 bg-slate-950 px-3 py-3 text-sm text-slate-400">
            Loading client intelligence
          </p>
        ) : null}

        {!loading && filteredClients.length === 0 ? (
          <p className="rounded-md border border-slate-800 bg-slate-950 px-3 py-3 text-sm text-slate-400">
            No clients match this view.
          </p>
        ) : null}

        <div className="grid gap-3 xl:grid-cols-2">
          {filteredClients.map((client) => {
            const normalizedEmail = client.email.toLowerCase();
            const latestRequest = latestRequestByUser.get(client.uid);
            const completedIntakes = requestsByUser.get(client.uid) ?? 0;
            const clientPlans = planListByUser.get(client.uid) ?? [];
            const planCount = clientPlans.length;
            const allClientFeedback =
              feedbackByUser.get(client.uid) ??
              feedback.filter((item) => item.userEmail.toLowerCase() === normalizedEmail);
            const clientFeedback = newestFeedbackForClient(feedback, client);
            const connected = acceptedEmails.has(normalizedEmail);
            const pendingConnection = pendingEmails.has(normalizedEmail);
            const connection = connectionByEmail.get(normalizedEmail);
            const isSelected = selectedClientId === client.uid;
            const isActivating = activationClientId === client.uid;

            return (
              <article
                key={client.uid}
                onClick={() => clickClientCard(client.uid)}
                onDoubleClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  doubleClickClientCard();
                }}
                className={`rounded-lg border bg-slate-950 p-4 transition hover:border-emerald-400/40 ${
                  isSelected ? "border-emerald-400/60 shadow-glow" : "border-slate-800"
                }`}
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 gap-3">
                    <ClientAvatar client={client} />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate font-black text-white">{client.name}</h3>
                        <span
                          className={`rounded-md border px-2 py-1 text-[11px] font-black uppercase tracking-[0.12em] ${statusBadge(
                            client
                          )}`}
                        >
                          {client.status === "disabled" ? "inactive" : client.status}
                        </span>
                        {planCount > 0 ? (
                          <span className="rounded-md border border-emerald-400/30 bg-emerald-400/10 px-2 py-1 text-[11px] font-black uppercase tracking-[0.12em] text-emerald-200">
                            Meal assigned
                          </span>
                        ) : completedIntakes > 0 ? (
                          <span className="rounded-md border border-amber-400/30 bg-amber-400/10 px-2 py-1 text-[11px] font-black uppercase tracking-[0.12em] text-amber-200">
                            Intake ready
                          </span>
                        ) : pendingConnection ? (
                          <span className="rounded-md border border-cyan-400/30 bg-cyan-400/10 px-2 py-1 text-[11px] font-black uppercase tracking-[0.12em] text-cyan-200">
                            Intake sent
                          </span>
                        ) : null}
                        {clientFeedback.length > 0 ? (
                          <span className="animate-pulse rounded-md border border-rose-400/30 bg-rose-400/10 px-2 py-1 text-[11px] font-black uppercase tracking-[0.12em] text-rose-200">
                            New Feedback
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 truncate text-sm text-slate-500">{client.email}</p>
                      <div className="mt-3 flex flex-wrap gap-2 text-xs font-bold text-slate-400">
                        <span className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-slate-900/70 px-2 py-1">
                          <CalendarDays className="h-3.5 w-3.5" aria-hidden />
                          {deadlineLabel(client.subscriptionEndsAt)}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-slate-900/70 px-2 py-1">
                          <Clock3 className="h-3.5 w-3.5" aria-hidden />
                          {planCount} plans
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-slate-900/70 px-2 py-1">
                          <AlertCircle className="h-3.5 w-3.5" aria-hidden />
                          {connection?.status ?? "no intake"}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {clientFeedback.length > 0 ? (
                  <div className="mt-4 rounded-lg border border-rose-400/20 bg-rose-400/10 p-3">
                    <div className="mb-2 flex items-center gap-2 text-sm font-black text-rose-200">
                      <MessageSquare className="h-4 w-4" aria-hidden />
                      Latest feedback
                    </div>
                    <p className="text-xs font-black uppercase tracking-[0.14em] text-rose-100">
                      {clientFeedback[0].mealTitle}
                    </p>
                    <p className="text-sm leading-6 text-slate-300">{clientFeedback[0].message}</p>
                    {clientFeedback[0].coachComment ? (
                      <div className="mt-2 rounded-md border border-cyan-400/20 bg-cyan-400/10 px-3 py-2">
                        <p className="text-[11px] font-black uppercase tracking-[0.14em] text-cyan-200">
                          Coach comment sent
                        </p>
                        <p className="mt-1 text-sm leading-6 text-slate-100">
                          {clientFeedback[0].coachComment}
                        </p>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {isSelected ? (
                  <div className="mt-4 grid gap-3 rounded-lg border border-slate-800 bg-slate-900/70 p-3 lg:grid-cols-2">
                    <div className="rounded-md border border-slate-800 bg-slate-950 p-3">
                      <p className="mb-2 text-xs font-black uppercase tracking-[0.16em] text-emerald-300">
                        Client info
                      </p>
                      <div className="space-y-2 text-sm text-slate-300">
                        <p>
                          <span className="font-bold text-white">Email:</span> {client.email}
                        </p>
                        <p>
                          <span className="font-bold text-white">Status:</span>{" "}
                          {client.status === "disabled" ? "inactive" : client.status}
                        </p>
                        <p>
                          <span className="font-bold text-white">Subscription:</span>{" "}
                          {deadlineLabel(client.subscriptionEndsAt)}
                        </p>
                        <p>
                          <span className="font-bold text-white">Coach connection:</span>{" "}
                          {connection?.status ?? "no intake"}
                        </p>
                      </div>
                    </div>

                    <div className="rounded-md border border-slate-800 bg-slate-950 p-3">
                      <p className="mb-2 text-xs font-black uppercase tracking-[0.16em] text-emerald-300">
                        Assigned plans
                      </p>
                      {clientPlans.length === 0 ? (
                        <p className="text-sm text-slate-400">No plan assigned yet.</p>
                      ) : (
                        <div className="space-y-2">
                          {clientPlans.map((plan) => (
                            <article
                              key={plan.id}
                              className="rounded-md border border-slate-800 bg-slate-900/70 px-3 py-2"
                            >
                              <p className="font-black text-white">{plan.title}</p>
                              <p className="text-xs text-slate-500">
                                {plan.meals.length} meals - {Math.round(plan.totals.calories)} kcal
                              </p>
                            </article>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="rounded-md border border-slate-800 bg-slate-950 p-3 lg:col-span-2">
                      <div className="mb-2 flex items-center gap-2">
                        <ClipboardList className="h-4 w-4 text-emerald-300" aria-hidden />
                        <p className="text-xs font-black uppercase tracking-[0.16em] text-emerald-300">
                          Intake details
                        </p>
                      </div>
                      {!latestRequest ? (
                        <p className="text-sm text-slate-400">No submitted intake details yet.</p>
                      ) : (
                        <div className="grid gap-2 sm:grid-cols-2">
                          {requestFields.map((field) => (
                            <div
                              key={`${latestRequest.id}-${field.key}`}
                              className="rounded-md border border-slate-800 bg-slate-900/70 px-3 py-2"
                            >
                              <p className="text-[11px] font-black uppercase tracking-[0.12em] text-slate-500">
                                {field.label}
                              </p>
                              <p className="mt-1 text-sm font-semibold text-slate-200">
                                {latestRequest.answers[field.key] || "Not provided"}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="rounded-md border border-slate-800 bg-slate-950 p-3 lg:col-span-2">
                      <div className="mb-2 flex items-center gap-2">
                        <MessageSquare className="h-4 w-4 text-rose-200" aria-hidden />
                        <p className="text-xs font-black uppercase tracking-[0.16em] text-emerald-300">
                          Change requests
                        </p>
                      </div>
                      {allClientFeedback.length === 0 ? (
                        <p className="text-sm text-slate-400">No meal change requests from this client.</p>
                      ) : (
                        <div className="space-y-2">
                          {allClientFeedback.map((item) => (
                            <article
                              key={item.id}
                              className="rounded-md border border-slate-800 bg-slate-900/70 px-3 py-2"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <p className="font-bold text-white">{item.mealTitle}</p>
                                  <p className="text-xs text-slate-500">
                                    {item.planTitle || "Meal plan"} request
                                  </p>
                                </div>
                                <span
                                  className={`rounded-md border px-2 py-1 text-[11px] font-black uppercase tracking-[0.12em] ${feedbackStatusTone(
                                    item.status
                                  )}`}
                                >
                                  {item.status}
                                </span>
                              </div>
                              <p className="mt-1 text-sm text-slate-300">{item.message}</p>
                              {item.coachComment ? (
                                <div className="mt-3 rounded-md border border-cyan-400/20 bg-cyan-400/10 px-3 py-2">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <p className="text-[11px] font-black uppercase tracking-[0.14em] text-cyan-200">
                                      Coach comment
                                    </p>
                                    <p className="text-xs font-semibold text-slate-400">
                                      {item.coachCommentBy || "Coach"} -{" "}
                                      {formatTime(item.coachCommentAtMs)}
                                    </p>
                                  </div>
                                  <p className="mt-1 text-sm leading-6 text-slate-100">
                                    {item.coachComment}
                                  </p>
                                </div>
                              ) : null}
                              <form
                                onSubmit={(event) => sendCoachComment(event, item)}
                                onClick={(event) => event.stopPropagation()}
                                className="mt-3 rounded-md border border-slate-800 bg-slate-950 p-3"
                              >
                                <label className="block">
                                  <span className="mb-2 block text-[11px] font-black uppercase tracking-[0.14em] text-emerald-300">
                                    Comment to client
                                  </span>
                                  <textarea
                                    value={commentDrafts[item.id] ?? item.coachComment ?? ""}
                                    onChange={(event) => updateCommentDraft(item.id, event.target.value)}
                                    className="min-h-20 w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-3 text-sm text-white outline-none placeholder:text-slate-600 focus:border-emerald-400"
                                    placeholder="Write a response the client will see."
                                  />
                                </label>
                                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                                  <p className="text-xs font-semibold text-slate-500">
                                    Appears instantly in the client feedback page.
                                  </p>
                                  <button
                                    type="submit"
                                    disabled={commentingFeedbackId === item.id}
                                    className="rounded-md bg-cyan-400 px-3 py-2 text-xs font-black text-slate-950 transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-50"
                                  >
                                    {commentingFeedbackId === item.id
                                      ? "Sending"
                                      : item.coachComment
                                        ? "Update Comment"
                                        : "Send Comment"}
                                  </button>
                                </div>
                              </form>
                            </article>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ) : null}

                <div className="mt-4 flex flex-wrap gap-2">
                  <Link
                    href={`/admin/clients/${client.uid}`}
                    onClick={(event) => event.stopPropagation()}
                    className="inline-flex min-h-10 items-center gap-2 rounded-md border border-slate-700 px-3 py-2 text-sm font-bold text-slate-200 transition hover:border-emerald-400/60 hover:bg-emerald-400/10"
                  >
                    <UserRound className="h-4 w-4" aria-hidden />
                    Open Details
                  </Link>

                  {!connected && !pendingConnection ? (
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        void sendIntake(client);
                      }}
                      disabled={sendingEmail === normalizedEmail}
                      className="inline-flex min-h-10 items-center gap-2 rounded-md border border-slate-700 px-3 py-2 text-sm font-bold text-slate-200 transition hover:border-cyan-400/60 hover:bg-cyan-400/10 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <Send className="h-4 w-4" aria-hidden />
                      {sendingEmail === normalizedEmail ? "Sending" : "Send Intake"}
                    </button>
                  ) : null}

                  {completedIntakes > 0 || connected ? (
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        openBuilder(client);
                      }}
                      className="inline-flex min-h-10 items-center gap-2 rounded-md border border-slate-700 px-3 py-2 text-sm font-bold text-slate-200 transition hover:border-emerald-400/60 hover:bg-emerald-400/10"
                    >
                      <Plus className="h-4 w-4" aria-hidden />
                      {planCount > 0 ? "Manage Plan" : "Make Meal Plan"}
                    </button>
                  ) : null}

                  {client.status === "active" ? (
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        void deactivateClient(client);
                      }}
                      className="inline-flex min-h-10 items-center gap-2 rounded-md border border-rose-400/30 px-3 py-2 text-sm font-bold text-rose-200 transition hover:bg-rose-400/10"
                    >
                      <UserX className="h-4 w-4" aria-hidden />
                      Deactivate
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        openActivationForm(client);
                      }}
                      className="inline-flex min-h-10 items-center gap-2 rounded-md bg-emerald-500 px-3 py-2 text-sm font-black text-slate-950 transition hover:bg-emerald-400"
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden />
                      Activate
                    </button>
                  )}
                </div>

                {isActivating ? (
                  <div
                    className="mt-4 grid gap-3 rounded-lg border border-emerald-400/20 bg-emerald-400/10 p-3 sm:grid-cols-[1fr_1fr_auto]"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <label className="block">
                      <span className="mb-1 block text-xs font-black uppercase tracking-[0.12em] text-slate-500">
                        Start Date
                      </span>
                      <input
                        value={activationStartDate}
                        onChange={(event) => setActivationStartDate(event.target.value)}
                        type="date"
                        className="min-h-10 w-full rounded-md border border-slate-700 bg-slate-950 px-3 text-sm text-white outline-none focus:border-emerald-400"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-xs font-black uppercase tracking-[0.12em] text-slate-500">
                        End Date
                      </span>
                      <input
                        value={activationEndDate}
                        onChange={(event) => setActivationEndDate(event.target.value)}
                        min={activationStartDate}
                        type="date"
                        className="min-h-10 w-full rounded-md border border-slate-700 bg-slate-950 px-3 text-sm text-white outline-none focus:border-emerald-400"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => void activateClient(client)}
                      className="inline-flex min-h-10 items-center justify-center self-end rounded-md bg-emerald-500 px-3 py-2 text-sm font-black text-slate-950 transition hover:bg-emerald-400"
                    >
                      Save Dates
                    </button>
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      </section>
    </AppShell>
  );
}
