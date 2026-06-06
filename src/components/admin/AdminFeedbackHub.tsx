"use client";

import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Flame,
  MessageSquare,
  Pencil,
  Search,
  UserRound,
  Utensils,
  XCircle
} from "lucide-react";
import { FormEvent, useMemo, useState } from "react";

import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { useMealChangeFeedbackForCoach } from "@/hooks/useCoachInbox";
import { useMealPlansForCoach } from "@/hooks/useMeals";
import { useUsers } from "@/hooks/useUsers";
import {
  updateMealChangeFeedbackComment,
  updateMealChangeFeedbackStatus
} from "@/lib/clientData";
import { findMealFeedbackContext } from "@/lib/mealFeedbackContext";
import type {
  MacroSet,
  MealChangeFeedback,
  MealChangeFeedbackStatus,
  MealPlan,
  PlannedMeal
} from "@/lib/types";

type FeedbackFilter = "open" | "new" | "reviewed" | "done" | "rejected" | "all";

const filters: Array<{ key: FeedbackFilter; label: string }> = [
  { key: "open", label: "Open" },
  { key: "new", label: "New" },
  { key: "reviewed", label: "Reviewed" },
  { key: "done", label: "Done" },
  { key: "rejected", label: "Rejected" },
  { key: "all", label: "All" }
];

function feedbackTone(status: MealChangeFeedbackStatus) {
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

function feedbackLabel(status: MealChangeFeedbackStatus) {
  if (status === "new") {
    return "New";
  }

  if (status === "reviewed") {
    return "Reviewed";
  }

  if (status === "done") {
    return "Done";
  }

  if (status === "rejected") {
    return "Rejected";
  }

  return "Closed";
}

function matchesFilter(item: MealChangeFeedback, filter: FeedbackFilter) {
  if (filter === "all") {
    return true;
  }

  if (filter === "open") {
    return item.status !== "closed" && item.status !== "done" && item.status !== "rejected";
  }

  return item.status === filter;
}

function MiniMacro({
  label,
  value,
  unit
}: {
  label: string;
  value: number;
  unit: string;
}) {
  return (
    <div className="rounded-md border border-slate-800 bg-slate-950 px-3 py-2">
      <p className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-500">
        {label}
      </p>
      <p className="mt-1 text-sm font-black text-white">
        {Math.round(value)}
        <span className="ml-1 text-xs text-slate-500">{unit}</span>
      </p>
    </div>
  );
}

function MealDetailPanel({
  meal,
  mealIndex,
  planTitle,
  fallbackTitle
}: {
  meal?: PlannedMeal;
  mealIndex?: number;
  planTitle?: string;
  fallbackTitle: string;
}) {
  if (!meal) {
    return (
      <div className="rounded-lg border border-amber-400/30 bg-amber-400/10 p-3">
        <div className="flex items-center gap-2 text-amber-200">
          <Utensils className="h-4 w-4" aria-hidden />
          <p className="text-xs font-black uppercase tracking-[0.14em]">Meal details missing</p>
        </div>
        <p className="mt-2 text-sm leading-6 text-amber-100">
          This request points to {fallbackTitle}, but the full plan meal could not be matched yet.
        </p>
      </div>
    );
  }

  const macros: Array<{ key: keyof MacroSet; label: string; unit: string }> = [
    { key: "protein", label: "Protein", unit: "g" },
    { key: "carbs", label: "Carbs", unit: "g" },
    { key: "fats", label: "Fats", unit: "g" },
    { key: "calories", label: "Calories", unit: "kcal" }
  ];

  return (
    <div className="rounded-lg border border-cyan-400/20 bg-cyan-400/10 p-3">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.14em] text-cyan-200">
            {planTitle || "Meal plan"}
          </p>
          <h5 className="mt-1 font-black text-white">
            {typeof mealIndex === "number" ? `Meal ${mealIndex + 1}: ` : ""}
            {meal.title}
          </h5>
        </div>
        <span className="inline-flex items-center gap-1 rounded-md border border-cyan-400/30 px-2 py-1 text-xs font-bold text-cyan-100">
          <Flame className="h-3.5 w-3.5" aria-hidden />
          {Math.round(meal.macros.calories)} kcal
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
        {meal.ingredients.map((ingredient) => (
          <span
            key={`${meal.title}-${ingredient.name}-${ingredient.quantity}`}
            className="rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-xs font-semibold text-slate-200"
          >
            {ingredient.name}
            <span className="mx-1 text-slate-600">|</span>
            <span className="text-cyan-200">{ingredient.quantity}</span>
          </span>
        ))}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {macros.map((macro) => (
          <MiniMacro
            key={macro.key}
            label={macro.label}
            value={meal.macros[macro.key]}
            unit={macro.unit}
          />
        ))}
      </div>
    </div>
  );
}

export function AdminFeedbackHub() {
  const router = useRouter();
  const { profile } = useAuth();
  const { users } = useUsers();
  const { feedback, loading, error } = useMealChangeFeedbackForCoach(profile?.email);
  const {
    plans,
    loading: plansLoading,
    error: plansError
  } = useMealPlansForCoach(profile?.email);
  const [filter, setFilter] = useState<FeedbackFilter>("open");
  const [search, setSearch] = useState("");
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [commentingId, setCommentingId] = useState<string | null>(null);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);

  const usersByEmail = useMemo(() => {
    const map = new Map<string, (typeof users)[number]>();

    users.forEach((user) => {
      map.set(user.email.toLowerCase(), user);
    });

    return map;
  }, [users]);

  const groupedFeedback = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    const map = new Map<string, MealChangeFeedback[]>();

    feedback
      .filter((item) => matchesFilter(item, filter))
      .filter((item) => {
        if (!normalizedSearch) {
          return true;
        }

        return (
          item.userEmail.toLowerCase().includes(normalizedSearch) ||
          item.userName.toLowerCase().includes(normalizedSearch) ||
          item.mealTitle.toLowerCase().includes(normalizedSearch)
        );
      })
      .forEach((item) => {
        const key = item.userId || item.userEmail.toLowerCase();
        map.set(key, [...(map.get(key) ?? []), item]);
      });

    return Array.from(map.entries()).map(([key, items]) => ({
      key,
      client: usersByEmail.get(items[0].userEmail.toLowerCase()),
      items
    }));
  }, [feedback, filter, search, usersByEmail]);

  async function updateStatus(feedbackId: string, status: MealChangeFeedbackStatus) {
    setUpdatingId(feedbackId);
    setMessage(null);

    try {
      await updateMealChangeFeedbackStatus(feedbackId, status);
      setMessage(`Feedback marked ${feedbackLabel(status).toLowerCase()}.`);
    } catch (caughtError) {
      setMessage(
        caughtError instanceof Error ? caughtError.message : "Could not update feedback status."
      );
    } finally {
      setUpdatingId(null);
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

    const comment = (commentDrafts[item.id] ?? item.coachComment ?? "").trim();

    if (!comment) {
      setMessage("Write a coach comment before sending.");
      return;
    }

    setCommentingId(item.id);
    setMessage(null);

    try {
      await updateMealChangeFeedbackComment(item.id, comment, profile?.name ?? "Coach");
      setMessage(`Comment sent to ${item.userName}.`);
    } catch (caughtError) {
      setMessage(caughtError instanceof Error ? caughtError.message : "Could not send comment.");
    } finally {
      setCommentingId(null);
    }
  }

  function openPlanEditor(item: MealChangeFeedback, plan?: MealPlan) {
    if (!plan) {
      setMessage("Could not find the plan for this request yet.");
      return;
    }

    window.localStorage.setItem(
      "faraga-admin-open-client",
      JSON.stringify({
        uid: item.userId,
        openBuilder: true,
        planId: plan.id,
        feedback: item
      })
    );
    router.push("/admin/builder");
  }

  return (
    <AppShell eyebrow="Coach Feedback" title="Change requests">
      <section className="mb-6 rounded-lg border border-slate-800 bg-slate-900/70 p-4 shadow-glow">
        <div className="mb-4 grid gap-3 xl:grid-cols-[1fr_auto] xl:items-center">
          <label className="flex min-h-12 items-center gap-3 rounded-md border border-slate-700 bg-slate-950 px-3 focus-within:border-emerald-400">
            <Search className="h-4 w-4 text-slate-500" aria-hidden />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="w-full bg-transparent text-sm text-white outline-none placeholder:text-slate-600"
              placeholder="Search feedback by client, email, or meal"
              type="search"
            />
          </label>

          <div className="grid grid-cols-3 gap-2 rounded-md border border-slate-800 bg-slate-950 p-1 sm:grid-cols-6">
            {filters.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setFilter(item.key)}
                className={`rounded px-3 py-2 text-xs font-black transition ${
                  filter === item.key
                    ? "bg-emerald-500 text-slate-950"
                    : "text-slate-400 hover:bg-emerald-400/10 hover:text-emerald-300"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {message ? (
          <p className="mb-4 rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-300">
            {message}
          </p>
        ) : null}

        {error || plansError ? (
          <p className="mb-4 rounded-md border border-rose-400/30 bg-rose-400/10 px-3 py-2 text-sm text-rose-200">
            {error ?? plansError}
          </p>
        ) : null}

        {loading || plansLoading ? (
          <p className="rounded-md border border-slate-800 bg-slate-950 px-3 py-3 text-sm text-slate-400">
            Loading change requests
          </p>
        ) : null}

        {!loading && !plansLoading && groupedFeedback.length === 0 ? (
          <div className="rounded-lg border border-slate-800 bg-slate-950 p-8 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-lg bg-emerald-400/10 text-emerald-300">
              <MessageSquare className="h-6 w-6" aria-hidden />
            </div>
            <h3 className="text-xl font-black text-white">No change requests in this view</h3>
            <p className="mt-2 text-sm leading-6 text-slate-400">
              When a client asks to change a meal, it appears here on their client card.
            </p>
          </div>
        ) : null}

        <div className="grid gap-4 xl:grid-cols-2">
          {groupedFeedback.map(({ key, client, items }) => {
            const newestCount = items.filter((item) => item.status === "new").length;

            return (
              <article key={key} className="rounded-lg border border-slate-800 bg-slate-950 p-4">
                <div className="mb-4 flex flex-col gap-3 border-b border-slate-800 pb-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-emerald-300">
                      <UserRound className="h-5 w-5" aria-hidden />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate font-black text-white">
                          {client?.name ?? items[0].userName}
                        </h3>
                        {newestCount > 0 ? (
                          <span className="animate-pulse rounded-md border border-rose-400/30 bg-rose-400/10 px-2 py-1 text-[11px] font-black uppercase tracking-[0.12em] text-rose-200">
                            {newestCount} new
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 truncate text-sm text-slate-500">{items[0].userEmail}</p>
                    </div>
                  </div>
                  <span className="rounded-md border border-slate-700 px-3 py-2 text-sm font-bold text-slate-300">
                    {items.length} requests
                  </span>
                </div>

                <div className="space-y-3">
                  {items.map((item) => {
                    const context = findMealFeedbackContext(item, plans);

                    return (
                      <article
                        key={item.id}
                        className="rounded-lg border border-slate-800 bg-slate-900/70 p-3"
                      >
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <h4 className="font-black text-white">{item.mealTitle}</h4>
                          <p className="text-xs text-slate-500">
                            {(context.plan?.title || item.planTitle || "Meal plan") + " request"}
                          </p>
                        </div>
                        <span
                          className={`w-fit rounded-md border px-2 py-1 text-[11px] font-black uppercase tracking-[0.12em] ${feedbackTone(
                            item.status
                          )}`}
                        >
                          {feedbackLabel(item.status)}
                        </span>
                      </div>
                      <p className="mt-3 rounded-md border border-slate-800 bg-slate-950 px-3 py-2 text-sm leading-6 text-slate-300">
                        {item.message}
                      </p>
                      {item.coachComment ? (
                        <div className="mt-3 rounded-lg border border-cyan-400/20 bg-cyan-400/10 px-3 py-3">
                          <p className="text-xs font-black uppercase tracking-[0.14em] text-cyan-200">
                            Sent coach comment
                          </p>
                          <p className="mt-2 text-sm leading-6 text-slate-100">
                            {item.coachComment}
                          </p>
                        </div>
                      ) : null}
                      <div className="mt-3 grid gap-3 2xl:grid-cols-[1fr_auto] 2xl:items-start">
                        <MealDetailPanel
                          meal={context.meal}
                          mealIndex={context.mealIndex}
                          planTitle={context.plan?.title ?? item.planTitle}
                          fallbackTitle={item.mealTitle}
                        />
                        <button
                          type="button"
                          onClick={() => openPlanEditor(item, context.plan)}
                          disabled={!context.plan}
                          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-md bg-emerald-500 px-3 py-2 text-xs font-black text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Pencil className="h-4 w-4" aria-hidden />
                          Edit Plan
                        </button>
                      </div>
                      <form
                        onSubmit={(event) => sendCoachComment(event, item)}
                        className="mt-3 rounded-lg border border-slate-800 bg-slate-950 p-3"
                      >
                        <label className="block">
                          <span className="mb-2 block text-xs font-black uppercase tracking-[0.14em] text-emerald-300">
                            Comment to client
                          </span>
                          <textarea
                            value={commentDrafts[item.id] ?? item.coachComment ?? ""}
                            onChange={(event) => updateCommentDraft(item.id, event.target.value)}
                            className="min-h-20 w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-3 text-sm text-white outline-none placeholder:text-slate-600 focus:border-emerald-400"
                            placeholder="Example: Sure, I replaced avocado with extra rice in your plan."
                          />
                        </label>
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-slate-500">
                            This appears in the client feedback page instantly.
                          </p>
                          <button
                            type="submit"
                            disabled={commentingId === item.id}
                            className="rounded-md bg-cyan-400 px-3 py-2 text-xs font-black text-slate-950 transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {commentingId === item.id ? "Sending" : item.coachComment ? "Update Comment" : "Send Comment"}
                          </button>
                        </div>
                      </form>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => updateStatus(item.id, "reviewed")}
                          disabled={updatingId === item.id || item.status === "reviewed"}
                          className="rounded-md border border-amber-400/30 px-3 py-2 text-xs font-bold text-amber-200 transition hover:bg-amber-400/10 disabled:opacity-50"
                        >
                          Reviewed
                        </button>
                        <button
                          type="button"
                          onClick={() => updateStatus(item.id, "done")}
                          disabled={updatingId === item.id || item.status === "done"}
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-400/30 px-3 py-2 text-xs font-bold text-emerald-200 transition hover:bg-emerald-400/10 disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                          Done
                        </button>
                        <button
                          type="button"
                          onClick={() => updateStatus(item.id, "rejected")}
                          disabled={updatingId === item.id || item.status === "rejected"}
                          className="inline-flex items-center gap-1 rounded-md border border-rose-400/30 px-3 py-2 text-xs font-bold text-rose-200 transition hover:bg-rose-400/10 disabled:opacity-50"
                        >
                          <XCircle className="h-3.5 w-3.5" aria-hidden />
                          Reject
                        </button>
                        <button
                          type="button"
                          onClick={() => updateStatus(item.id, "closed")}
                          disabled={updatingId === item.id}
                          className="rounded-md border border-slate-700 px-3 py-2 text-xs font-bold text-slate-300 transition hover:bg-slate-800 disabled:opacity-50"
                        >
                          Close
                        </button>
                      </div>
                    </article>
                    );
                  })}
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </AppShell>
  );
}
