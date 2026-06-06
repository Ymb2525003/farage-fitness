"use client";

import Link from "next/link";
import {
  AlertTriangle,
  Calculator,
  ChevronDown,
  ChevronRight,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Copy,
  Eye,
  Flame,
  Pencil,
  Plus,
  Save,
  Search,
  ShieldCheck,
  MessageSquare,
  Trash2,
  Send,
  UserRound,
  UserX,
  Utensils,
  Zap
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
  assignMealPlanToClient,
  deleteMealPlanForClient,
  runSubscriptionExpirySweep,
  sendCoachClientRequest,
  setUserStatus,
  updateMealChangeFeedbackComment,
  updateMealChangeFeedbackStatus,
  updateMealPlanForClient,
  updateMealPlanRequestStatus
} from "@/lib/clientData";
import { addDaysKey, daysUntil, isPastDateKey, todayKey } from "@/lib/date";
import { findMealFeedbackContext, mealMatchesFeedback } from "@/lib/mealFeedbackContext";
import type {
  AppUser,
  MacroSet,
  MealPlan,
  MealChangeFeedback,
  MealChangeFeedbackStatus,
  MealPlanRequest,
  MealPlanRequestStatus,
  PlannedMeal,
  PlannedMealIngredient
} from "@/lib/types";

interface IngredientRow {
  id: string;
  name: string;
  quantity: string;
  macros: Record<keyof MacroSet, string>;
}

interface MealRow {
  id: string;
  title: string;
  ingredients: IngredientRow[];
}

type ClientRosterFilter = "all" | "active" | "pending" | "inactive";

const macroFields: Array<{
  key: keyof MacroSet;
  label: string;
  unit: string;
  icon: typeof Zap;
  color: string;
}> = [
  {
    key: "protein",
    label: "Protein",
    unit: "g",
    icon: Zap,
    color: "border-emerald-400/30 bg-emerald-400/10 text-emerald-200"
  },
  {
    key: "carbs",
    label: "Carbs",
    unit: "g",
    icon: Utensils,
    color: "border-cyan-400/30 bg-cyan-400/10 text-cyan-200"
  },
  {
    key: "fats",
    label: "Fats",
    unit: "g",
    icon: ShieldCheck,
    color: "border-amber-400/30 bg-amber-400/10 text-amber-200"
  },
  {
    key: "calories",
    label: "Calories",
    unit: "kcal",
    icon: Flame,
    color: "border-rose-400/30 bg-rose-400/10 text-rose-200"
  }
];

function makeId(prefix: string) {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}-${crypto.randomUUID()}`;
  }

  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function emptyMacroInputs(): Record<keyof MacroSet, string> {
  return {
    protein: "",
    carbs: "",
    fats: "",
    calories: ""
  };
}

function zeroMacros(): MacroSet {
  return {
    protein: 0,
    carbs: 0,
    fats: 0,
    calories: 0
  };
}

function makeIngredientRow(): IngredientRow {
  return {
    id: makeId("ingredient"),
    name: "",
    quantity: "",
    macros: emptyMacroInputs()
  };
}

function makeMealRow(index: number): MealRow {
  return {
    id: makeId("meal"),
    title: `Meal ${index}`,
    ingredients: [makeIngredientRow()]
  };
}

function cloneIngredientRow(ingredient: IngredientRow): IngredientRow {
  return {
    ...ingredient,
    id: makeId("ingredient"),
    macros: { ...ingredient.macros }
  };
}

function mealRowsFromPlan(plan: MealPlan): MealRow[] {
  if (plan.meals.length === 0) {
    return [makeMealRow(1)];
  }

  return plan.meals.map((meal, mealIndex) => ({
    id: meal.id || makeId("meal"),
    title: meal.title || `Meal ${mealIndex + 1}`,
    ingredients:
      meal.ingredients.length > 0
        ? meal.ingredients.map((ingredient) => ({
            id: makeId("ingredient"),
            name: ingredient.name,
            quantity: ingredient.quantity,
            macros: {
              protein: String(ingredient.macros.protein || ""),
              carbs: String(ingredient.macros.carbs || ""),
              fats: String(ingredient.macros.fats || ""),
              calories: String(ingredient.macros.calories || "")
            }
          }))
        : [makeIngredientRow()]
  }));
}

function parseMacro(value: string) {
  if (!value.trim()) {
    return 0;
  }

  return Number(value);
}

function addMacroSets(macros: MacroSet[]) {
  return macros.reduce(
    (total, current) => ({
      protein: total.protein + current.protein,
      carbs: total.carbs + current.carbs,
      fats: total.fats + current.fats,
      calories: total.calories + current.calories
    }),
    zeroMacros()
  );
}

function ingredientTotals(ingredient: IngredientRow): MacroSet {
  return {
    protein: parseMacro(ingredient.macros.protein),
    carbs: parseMacro(ingredient.macros.carbs),
    fats: parseMacro(ingredient.macros.fats),
    calories: parseMacro(ingredient.macros.calories)
  };
}

function statusStyles(status: AppUser["status"]) {
  if (status === "active") {
    return "border-emerald-400/30 bg-emerald-400/10 text-emerald-200";
  }

  if (status === "inactive" || status === "disabled") {
    return "border-rose-400/30 bg-rose-400/10 text-rose-200";
  }

  return "border-amber-400/30 bg-amber-400/10 text-amber-200";
}

function StatusIcon({ status }: { status: AppUser["status"] }) {
  if (status === "active") {
    return <CheckCircle2 className="h-4 w-4" aria-hidden />;
  }

  if (status === "inactive" || status === "disabled") {
    return <UserX className="h-4 w-4" aria-hidden />;
  }

  return <Clock3 className="h-4 w-4" aria-hidden />;
}

function clientMatchesFilter(client: AppUser, filter: ClientRosterFilter) {
  const isExpired = client.status === "active" && isPastDateKey(client.subscriptionEndsAt);

  if (filter === "active") {
    return client.status === "active" && !isExpired;
  }

  if (filter === "pending") {
    return client.status === "pending";
  }

  if (filter === "inactive") {
    return client.status === "inactive" || client.status === "disabled" || isExpired;
  }

  return true;
}

function statusTone(status: MealPlanRequestStatus | MealChangeFeedbackStatus) {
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

function statusLabel(status: MealPlanRequestStatus | MealChangeFeedbackStatus) {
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

function normalizeFeedbackFocus(
  feedback: Partial<MealChangeFeedback>,
  client: AppUser
): MealChangeFeedback {
  const rawStatus = feedback.status;
  const status: MealChangeFeedbackStatus =
    rawStatus === "reviewed" ||
    rawStatus === "done" ||
    rawStatus === "rejected" ||
    rawStatus === "closed" ||
    rawStatus === "new"
      ? rawStatus
      : "new";

  return {
    id: String(feedback.id ?? "feedback-focus"),
    userId: String(feedback.userId ?? client.uid),
    userName: String(feedback.userName ?? client.name),
    userEmail: String(feedback.userEmail ?? client.email),
    coachEmail: String(feedback.coachEmail ?? ""),
    planId: feedback.planId ? String(feedback.planId) : undefined,
    mealId: String(feedback.mealId ?? ""),
    mealKey: feedback.mealKey ? String(feedback.mealKey) : undefined,
    mealTitle: String(feedback.mealTitle ?? "Meal"),
    planTitle: feedback.planTitle ? String(feedback.planTitle) : undefined,
    message: String(feedback.message ?? ""),
    coachComment: feedback.coachComment ? String(feedback.coachComment) : undefined,
    coachCommentBy: feedback.coachCommentBy ? String(feedback.coachCommentBy) : undefined,
    coachCommentAtMs:
      typeof feedback.coachCommentAtMs === "number" ? feedback.coachCommentAtMs : undefined,
    status,
    createdAtMs: typeof feedback.createdAtMs === "number" ? feedback.createdAtMs : undefined
  };
}

function Badge({ label, tone }: { label: string; tone: string }) {
  return (
    <span className={`rounded-md border px-2 py-1 text-[11px] font-black uppercase tracking-[0.12em] ${tone}`}>
      {label}
    </span>
  );
}

function ClipboardIcon() {
  return (
    <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg bg-emerald-400/10 text-emerald-300">
      <ClipboardList className="h-5 w-5" aria-hidden />
    </div>
  );
}

function MacroTile({ field, value }: { field: (typeof macroFields)[number]; value: number }) {
  const Icon = field.icon;

  return (
    <div className={`rounded-lg border p-3 ${field.color}`}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-black uppercase tracking-[0.16em]">{field.label}</p>
        <Icon className="h-4 w-4" aria-hidden />
      </div>
      <p className="mt-2 text-2xl font-black text-white">
        {Math.round(value)}
        <span className="ml-1 text-xs font-bold text-slate-400">{field.unit}</span>
      </p>
    </div>
  );
}

const requestFields: Array<{ key: keyof MealPlanRequest["answers"]; label: string }> = [
  { key: "goal", label: "Goal" },
  { key: "weight", label: "Weight" },
  { key: "height", label: "Height" },
  { key: "age", label: "Age" },
  { key: "activityLevel", label: "Activity level" },
  { key: "appetite", label: "Appetite" },
  { key: "mealsPerDay", label: "Meals per day" },
  { key: "availableFoodsBudget", label: "Available foods / budget" },
  { key: "allergiesDigestion", label: "Allergies / digestion" },
  { key: "currentCalories", label: "Current calories" },
  { key: "currentProtein", label: "Current protein" },
  { key: "mealTimingSchedule", label: "Meal timing / schedule" },
  { key: "foodPreferences", label: "Food preferences" }
];

function CoachInbox({
  requests,
  feedback,
  plans,
  coachName,
  requestsLoading,
  feedbackLoading,
  onOpenClient,
  onOpenIntake,
  onEditFeedbackPlan
}: {
  requests: MealPlanRequest[];
  feedback: MealChangeFeedback[];
  plans: MealPlan[];
  coachName: string;
  requestsLoading: boolean;
  feedbackLoading: boolean;
  onOpenClient: (userId: string, openBuilder: boolean) => void;
  onOpenIntake: (request: MealPlanRequest) => void;
  onEditFeedbackPlan: (feedback: MealChangeFeedback, plan?: MealPlan) => void;
}) {
  const [updatingRequestId, setUpdatingRequestId] = useState<string | null>(null);
  const [updatingFeedbackId, setUpdatingFeedbackId] = useState<string | null>(null);
  const [commentingFeedbackId, setCommentingFeedbackId] = useState<string | null>(null);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const openRequests = requests.filter((request) => request.status !== "closed");
  const visibleFeedback = feedback.filter((item) => item.status !== "closed");

  async function changeRequestStatus(requestId: string, status: MealPlanRequestStatus) {
    setUpdatingRequestId(requestId);

    try {
      await updateMealPlanRequestStatus(requestId, status);
    } finally {
      setUpdatingRequestId(null);
    }
  }

  async function changeFeedbackStatus(feedbackId: string, status: MealChangeFeedbackStatus) {
    setUpdatingFeedbackId(feedbackId);

    try {
      await updateMealChangeFeedbackStatus(feedbackId, status);
    } finally {
      setUpdatingFeedbackId(null);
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
      return;
    }

    setCommentingFeedbackId(item.id);

    try {
      await updateMealChangeFeedbackComment(item.id, comment, coachName);
    } finally {
      setCommentingFeedbackId(null);
    }
  }

  return (
    <div className="mb-6 grid gap-4 2xl:grid-cols-2">
      <section className="rounded-lg border border-slate-800 bg-slate-950 p-4">
        <div className="mb-4 flex items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.18em] text-emerald-300">
              Client Requests
            </p>
            <h3 className="mt-1 text-lg font-black text-white">Intake inbox</h3>
          </div>
          <span className="rounded-md border border-slate-700 px-3 py-2 text-sm font-bold text-slate-300">
            {openRequests.length}
          </span>
        </div>

        {requestsLoading ? (
          <p className="text-sm text-slate-400">Loading requests</p>
        ) : null}
        {!requestsLoading && openRequests.length === 0 ? (
          <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-5 text-center">
            <ClipboardIcon />
            <h4 className="mt-3 font-black text-white">No open intake forms</h4>
            <p className="mt-1 text-sm leading-6 text-slate-400">
              Completed client intakes will appear here with review controls.
            </p>
          </div>
        ) : null}

        <div className="space-y-3">
          {openRequests.map((request) => (
            <article
              key={request.id}
              className="rounded-lg border border-slate-800 bg-slate-900/70 p-3"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="font-black text-white">{request.userName}</h4>
                    <Badge label={statusLabel(request.status)} tone={statusTone(request.status)} />
                  </div>
                  <p className="text-xs text-slate-500">{request.userEmail}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenIntake(request)}
                    className="inline-flex min-h-9 items-center justify-center gap-2 rounded-md border border-slate-700 px-3 py-2 text-xs font-bold text-slate-200 transition hover:border-emerald-400/60 hover:bg-emerald-400/10"
                  >
                    <Eye className="h-4 w-4" aria-hidden />
                    View Intake
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenClient(request.userId, true)}
                    className="inline-flex min-h-9 items-center justify-center gap-2 rounded-md bg-emerald-500 px-3 py-2 text-xs font-black text-slate-950 transition hover:bg-emerald-400"
                  >
                    <Plus className="h-4 w-4" aria-hidden />
                    Build Plan
                  </button>
                </div>
              </div>
              <div className="mt-3 grid gap-2 md:grid-cols-[1fr_auto] md:items-center">
                <p className="rounded-md border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-300">
                  {request.answers.goal || "Goal not provided"} plan, {request.answers.mealsPerDay || "meals not set"}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => changeRequestStatus(request.id, "reviewed")}
                    disabled={updatingRequestId === request.id || request.status === "reviewed"}
                    className="rounded-md border border-amber-400/30 px-3 py-2 text-xs font-bold text-amber-200 transition hover:bg-amber-400/10 disabled:opacity-50"
                  >
                    Reviewed
                  </button>
                  <button
                    type="button"
                    onClick={() => changeRequestStatus(request.id, "closed")}
                    disabled={updatingRequestId === request.id}
                    className="rounded-md border border-slate-700 px-3 py-2 text-xs font-bold text-slate-300 transition hover:bg-slate-800 disabled:opacity-50"
                  >
                    Close
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="rounded-lg border border-slate-800 bg-slate-950 p-4">
        <div className="mb-4 flex items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.18em] text-emerald-300">
              Meal Feedback
            </p>
            <h3 className="mt-1 text-lg font-black text-white">Change requests</h3>
          </div>
          <span className="rounded-md border border-slate-700 px-3 py-2 text-sm font-bold text-slate-300">
            {visibleFeedback.length}
          </span>
        </div>

        {feedbackLoading ? <p className="text-sm text-slate-400">Loading feedback</p> : null}
        {!feedbackLoading && visibleFeedback.length === 0 ? (
          <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-5 text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg bg-emerald-400/10 text-emerald-300">
              <MessageSquare className="h-5 w-5" aria-hidden />
            </div>
            <h4 className="mt-3 font-black text-white">No open feedback</h4>
            <p className="mt-1 text-sm leading-6 text-slate-400">
              Client meal-change requests will appear here in real time.
            </p>
          </div>
        ) : null}

        <div className="space-y-3">
          {visibleFeedback.map((item) => {
            const context = findMealFeedbackContext(item, plans);

            return (
              <article
                key={item.id}
                className="rounded-lg border border-slate-800 bg-slate-900/70 p-3"
              >
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-emerald-400/10 text-emerald-300">
                  <MessageSquare className="h-4 w-4" aria-hidden />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="font-black text-white">{item.mealTitle}</h4>
                    <Badge label={statusLabel(item.status)} tone={statusTone(item.status)} />
                  </div>
                  <p className="text-xs text-slate-500">
                    {item.userName}
                    {item.planTitle ? ` - ${item.planTitle}` : ""}
                  </p>
                </div>
              </div>
              <p className="mt-3 rounded-md border border-slate-800 bg-slate-950 px-3 py-2 text-sm leading-6 text-slate-300">
                {item.message}
              </p>
              {item.coachComment ? (
                <div className="mt-3 rounded-md border border-cyan-400/20 bg-cyan-400/10 px-3 py-2">
                  <p className="text-xs font-black uppercase tracking-[0.14em] text-cyan-200">
                    Coach reply sent
                  </p>
                  <p className="mt-1 text-sm leading-6 text-slate-100">{item.coachComment}</p>
                </div>
              ) : null}
              <div className="mt-3 rounded-md border border-cyan-400/20 bg-cyan-400/10 p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-black uppercase tracking-[0.14em] text-cyan-200">
                      {context.plan?.title ?? item.planTitle ?? "Meal plan"}
                    </p>
                    <p className="mt-1 text-sm font-black text-white">
                      {context.meal ? context.meal.title : item.mealTitle}
                    </p>
                  </div>
                  {context.meal ? (
                    <span className="rounded-md border border-cyan-400/30 px-2 py-1 text-xs font-bold text-cyan-100">
                      {Math.round(context.meal.macros.calories)} kcal
                    </span>
                  ) : null}
                </div>
                {context.meal ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {context.meal.ingredients.map((ingredient) => (
                      <span
                        key={`${item.id}-${ingredient.name}-${ingredient.quantity}`}
                        className="rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-xs font-semibold text-slate-200"
                      >
                        {ingredient.name}
                        <span className="mx-1 text-slate-600">|</span>
                        <span className="text-cyan-200">{ingredient.quantity}</span>
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-xs font-semibold text-cyan-100">
                    Meal details could not be matched yet, but the request is still linked to the client.
                  </p>
                )}
              </div>
              <form
                onSubmit={(event) => sendCoachComment(event, item)}
                className="mt-3 rounded-md border border-slate-800 bg-slate-950 p-3"
              >
                <label className="block">
                  <span className="mb-2 block text-xs font-black uppercase tracking-[0.14em] text-emerald-300">
                    Comment to client
                  </span>
                  <textarea
                    value={commentDrafts[item.id] ?? item.coachComment ?? ""}
                    onChange={(event) => updateCommentDraft(item.id, event.target.value)}
                    className="min-h-20 w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-3 text-sm text-white outline-none placeholder:text-slate-600 focus:border-emerald-400"
                    placeholder="Write a response the client will see."
                  />
                </label>
                <div className="mt-3 flex justify-end">
                  <button
                    type="submit"
                    disabled={commentingFeedbackId === item.id}
                    className="rounded-md bg-cyan-400 px-3 py-2 text-xs font-black text-slate-950 transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {commentingFeedbackId === item.id ? "Sending" : item.coachComment ? "Update Comment" : "Send Comment"}
                  </button>
                </div>
              </form>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onEditFeedbackPlan(item, context.plan)}
                  disabled={!context.plan}
                  className="rounded-md bg-emerald-500 px-3 py-2 text-xs font-black text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Edit Plan
                </button>
                <button
                  type="button"
                  onClick={() => changeFeedbackStatus(item.id, "reviewed")}
                  disabled={updatingFeedbackId === item.id || item.status === "reviewed"}
                  className="rounded-md border border-amber-400/30 px-3 py-2 text-xs font-bold text-amber-200 transition hover:bg-amber-400/10 disabled:opacity-50"
                >
                  Reviewed
                </button>
                <button
                  type="button"
                  onClick={() => changeFeedbackStatus(item.id, "done")}
                  disabled={updatingFeedbackId === item.id || item.status === "done"}
                  className="rounded-md border border-emerald-400/30 px-3 py-2 text-xs font-bold text-emerald-200 transition hover:bg-emerald-400/10 disabled:opacity-50"
                >
                  Done
                </button>
                <button
                  type="button"
                  onClick={() => changeFeedbackStatus(item.id, "rejected")}
                  disabled={updatingFeedbackId === item.id || item.status === "rejected"}
                  className="rounded-md border border-rose-400/30 px-3 py-2 text-xs font-bold text-rose-200 transition hover:bg-rose-400/10 disabled:opacity-50"
                >
                  Reject
                </button>
              </div>
            </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function IntakePreviewPanel({
  request,
  onBuildPlan,
  onClose
}: {
  request: MealPlanRequest;
  onBuildPlan: () => void;
  onClose: () => void;
}) {
  return (
    <section className="mb-6 rounded-lg border border-cyan-400/20 bg-cyan-400/10 p-4">
      <div className="mb-4 flex flex-col gap-3 border-b border-cyan-400/20 pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.18em] text-emerald-300">
            Intake Details
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-black text-white">{request.userName}</h3>
            <Badge label={statusLabel(request.status)} tone={statusTone(request.status)} />
          </div>
          <p className="mt-1 text-sm text-slate-400">{request.userEmail}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onBuildPlan}
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-md bg-emerald-500 px-3 py-2 text-sm font-black text-slate-950 transition hover:bg-emerald-400"
          >
            <Plus className="h-4 w-4" aria-hidden />
            Build Plan
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-10 items-center justify-center rounded-md border border-slate-700 px-3 py-2 text-sm font-bold text-slate-300 transition hover:bg-slate-800"
          >
            Hide
          </button>
        </div>
      </div>
      <div className="grid gap-2 md:grid-cols-2">
        {requestFields.map((field) => (
          <div
            key={`preview-${request.id}-${field.key}`}
            className="rounded-md border border-slate-800 bg-slate-950 px-3 py-2"
          >
            <p className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-500">
              {field.label}
            </p>
            <p className="mt-1 text-sm font-semibold text-slate-200">
              {request.answers[field.key] || "Not provided"}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

export function AdminDashboard() {
  const { profile } = useAuth();
  const { users, loading, error } = useUsers();
  const {
    connections,
    loading: connectionsLoading
  } = useCoachClientRequestsForCoach(profile?.email);
  const {
    requests,
    loading: requestsLoading
  } = useMealPlanRequestsForCoach(profile?.email);
  const {
    feedback,
    loading: feedbackLoading
  } = useMealChangeFeedbackForCoach(profile?.email);
  const {
    plans,
    loading: plansLoading,
    error: plansError
  } = useMealPlansForCoach(profile?.email);
  const [search, setSearch] = useState("");
  const [clientFilter, setClientFilter] = useState<ClientRosterFilter>("all");
  const [selectedUserId, setSelectedUserId] = useState("");
  const [clientEmailToInvite, setClientEmailToInvite] = useState("");
  const [isPlanOpen, setIsPlanOpen] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [planTitle, setPlanTitle] = useState("");
  const [planDeadline, setPlanDeadline] = useState(addDaysKey(30));
  const [meals, setMeals] = useState<MealRow[]>([makeMealRow(1)]);
  const [collapsedMealIds, setCollapsedMealIds] = useState<Set<string>>(new Set());
  const [focusedFeedback, setFocusedFeedback] = useState<MealChangeFeedback | null>(null);
  const [hasUnsavedPlanChanges, setHasUnsavedPlanChanges] = useState(false);
  const [intakePreviewId, setIntakePreviewId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [removingPlanId, setRemovingPlanId] = useState<string | null>(null);
  const [connectionSubmittingEmail, setConnectionSubmittingEmail] = useState<string | null>(null);
  const [formMessage, setFormMessage] = useState<string | null>(null);

  const clients = useMemo(() => users.filter((user) => user.role === "client"), [users]);
  const metrics = useMemo(
    () => ({
      total: clients.length,
      active: clients.filter((client) => clientMatchesFilter(client, "active")).length,
      pending: clients.filter((client) => clientMatchesFilter(client, "pending")).length,
      inactive: clients.filter((client) => clientMatchesFilter(client, "inactive")).length
    }),
    [clients]
  );
  const selectedClient = useMemo(
    () => clients.find((client) => client.uid === selectedUserId) ?? null,
    [clients, selectedUserId]
  );
  const acceptedClientEmails = useMemo(
    () =>
      new Set(
        connections
          .filter((connection) => connection.status === "accepted")
          .map((connection) => connection.clientEmail.toLowerCase())
      ),
    [connections]
  );
  const pendingClientEmails = useMemo(
    () =>
      new Set(
        connections
          .filter((connection) => connection.status === "pending")
          .map((connection) => connection.clientEmail.toLowerCase())
      ),
    [connections]
  );
  const connectionByEmail = useMemo(() => {
    const map = new Map<string, (typeof connections)[number]>();

    connections.forEach((connection) => {
      map.set(connection.clientEmail.toLowerCase(), connection);
    });

    return map;
  }, [connections]);
  const latestRequestByUser = useMemo(() => {
    const map = new Map<string, MealPlanRequest>();

    requests.forEach((request) => {
      if (!map.has(request.userId)) {
        map.set(request.userId, request);
      }
    });

    return map;
  }, [requests]);
  const planCountByUser = useMemo(() => {
    const map = new Map<string, number>();

    plans.forEach((plan) => {
      map.set(plan.userId, (map.get(plan.userId) ?? 0) + 1);
    });

    return map;
  }, [plans]);
  const newFeedbackCountByUser = useMemo(() => {
    const map = new Map<string, number>();

    feedback.forEach((item) => {
      if (item.status !== "new") {
        return;
      }

      map.set(item.userId, (map.get(item.userId) ?? 0) + 1);
    });

    return map;
  }, [feedback]);

  const filteredClients = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();

    return clients.filter(
      (user) =>
        clientMatchesFilter(user, clientFilter) &&
        (!normalizedSearch ||
          user.name.toLowerCase().includes(normalizedSearch) ||
          user.email.toLowerCase().includes(normalizedSearch))
    );
  }, [clientFilter, clients, search]);
  const selectedClientPlans = useMemo(
    () => plans.filter((plan) => plan.userId === selectedUserId),
    [plans, selectedUserId]
  );
  const selectedIntakeRequest = useMemo(
    () => requests.find((request) => request.id === intakePreviewId) ?? null,
    [intakePreviewId, requests]
  );

  const mealTotals = useMemo(() => {
    return meals.reduce<Record<string, MacroSet>>((totals, meal) => {
      totals[meal.id] = addMacroSets(meal.ingredients.map(ingredientTotals));
      return totals;
    }, {});
  }, [meals]);

  const planTotals = useMemo(() => addMacroSets(Object.values(mealTotals)), [mealTotals]);
  const hasAcceptedConnection = selectedClient
    ? acceptedClientEmails.has(selectedClient.email.toLowerCase())
    : false;
  const canBuildPlan = selectedClient?.status !== "disabled" && hasAcceptedConnection;

  useEffect(() => {
    void runSubscriptionExpirySweep(todayKey());
  }, []);

  useEffect(() => {
    if (clients.length === 0 || selectedUserId) {
      return;
    }

    const savedClient = window.localStorage.getItem("faraga-admin-open-client");

    if (!savedClient) {
      return;
    }

    try {
      const parsed = JSON.parse(savedClient) as {
        uid?: string;
        openBuilder?: boolean;
        planId?: string;
        feedback?: Partial<MealChangeFeedback>;
      };
      const client = clients.find((entry) => entry.uid === parsed.uid);

      if (!client) {
        window.localStorage.removeItem("faraga-admin-open-client");
        return;
      }

      const selectedPlan = parsed.planId
        ? plans.find((plan) => plan.id === parsed.planId)
        : undefined;

      if (parsed.planId && !selectedPlan && plansLoading) {
        return;
      }

      setSelectedUserId(client.uid);
      setFormMessage(null);
      setIntakePreviewId(null);

      if (selectedPlan) {
        setEditingPlanId(selectedPlan.id);
        setPlanTitle(selectedPlan.title);
        setPlanDeadline(selectedPlan.deadline || addDaysKey(30));
        setMeals(mealRowsFromPlan(selectedPlan));
        setCollapsedMealIds(new Set());
        setFocusedFeedback(parsed.feedback ? normalizeFeedbackFocus(parsed.feedback, client) : null);
        setHasUnsavedPlanChanges(false);
        setFormMessage(
          parsed.feedback
            ? `Editing ${selectedPlan.title} for the ${parsed.feedback.mealTitle ?? "meal"} request.`
            : `Editing ${selectedPlan.title}. Save changes to update the client's plan.`
        );
      } else {
        setEditingPlanId(null);
        setPlanTitle("");
        setPlanDeadline(addDaysKey(30));
        setMeals([makeMealRow(1)]);
        setCollapsedMealIds(new Set());
        setFocusedFeedback(null);
        setHasUnsavedPlanChanges(false);
      }

      setIsPlanOpen(Boolean(parsed.openBuilder));
      window.localStorage.removeItem("faraga-admin-open-client");
    } catch {
      setFormMessage("Could not open the selected client from the client hub.");
      window.localStorage.removeItem("faraga-admin-open-client");
    }
  }, [clients, plans, plansLoading, selectedUserId]);

  function canDiscardPlanChanges() {
    if (!hasUnsavedPlanChanges) {
      return true;
    }

    return window.confirm("You have unsaved meal plan changes. Discard them?");
  }

  function markPlanDirty() {
    setHasUnsavedPlanChanges(true);
  }

  function clearSelectedClient(skipConfirm = false) {
    if (!skipConfirm && !canDiscardPlanChanges()) {
      return;
    }

    setSelectedUserId("");
    setIsPlanOpen(false);
    setEditingPlanId(null);
    setPlanTitle("");
    setPlanDeadline(addDaysKey(30));
    setMeals([makeMealRow(1)]);
    setCollapsedMealIds(new Set());
    setFocusedFeedback(null);
    setHasUnsavedPlanChanges(false);
    setIntakePreviewId(null);
    setFormMessage(null);
  }

  function changeClientFilter(filter: ClientRosterFilter) {
    setClientFilter(filter);

    if (selectedClient && !clientMatchesFilter(selectedClient, filter)) {
      if (!canDiscardPlanChanges()) {
        setClientFilter(clientFilter);
        return;
      }

      clearSelectedClient(true);
    }
  }

  function selectClient(client: AppUser, openBuilder = false) {
    if (client.uid === selectedUserId && !openBuilder) {
      clearSelectedClient();
      return;
    }

    const isChangingClient = client.uid !== selectedUserId;

    if (isChangingClient) {
      if (!canDiscardPlanChanges()) {
        return;
      }

      setIsPlanOpen(false);
      setEditingPlanId(null);
      setPlanTitle("");
      setPlanDeadline(addDaysKey(30));
      setMeals([makeMealRow(1)]);
      setCollapsedMealIds(new Set());
      setFocusedFeedback(null);
      setHasUnsavedPlanChanges(false);
      setIntakePreviewId(null);
    }

    setSelectedUserId(client.uid);
    setFormMessage(null);

    if (openBuilder) {
      setIsPlanOpen(true);
      setFocusedFeedback(null);
      setIntakePreviewId(null);
    }
  }

  function openIntakePreview(request: MealPlanRequest) {
    const client = clients.find((entry) => entry.uid === request.userId);

    if (!client) {
      setFormMessage("This intake user is not in the current roster.");
      return;
    }

    if (client.uid !== selectedUserId && !canDiscardPlanChanges()) {
      return;
    }

    setSelectedUserId(client.uid);
    setIsPlanOpen(false);
    setEditingPlanId(null);
    setPlanTitle("");
    setPlanDeadline(addDaysKey(30));
    setMeals([makeMealRow(1)]);
    setCollapsedMealIds(new Set());
    setFocusedFeedback(null);
    setHasUnsavedPlanChanges(false);
    setIntakePreviewId(request.id);
    setFormMessage(null);
  }

  function openClientFromRequest(userId: string, openBuilder: boolean) {
    const client = clients.find((entry) => entry.uid === userId);

    if (!client) {
      setFormMessage("This request user is not in the current roster.");
      return;
    }

    selectClient(client, openBuilder);
  }

  function loadPlanForEditing(plan: MealPlan, feedbackFocus?: MealChangeFeedback) {
    if (!canDiscardPlanChanges()) {
      return;
    }

    const client = clients.find((entry) => entry.uid === plan.userId);

    if (client) {
      setSelectedUserId(client.uid);
    }

    setEditingPlanId(plan.id);
    setPlanTitle(plan.title);
    setPlanDeadline(plan.deadline || addDaysKey(30));
    setMeals(mealRowsFromPlan(plan));
    setCollapsedMealIds(new Set());
    setFocusedFeedback(feedbackFocus ?? null);
    setHasUnsavedPlanChanges(false);
    setIntakePreviewId(null);
    setIsPlanOpen(true);
    setFormMessage(
      feedbackFocus
        ? `Editing ${plan.title} for the ${feedbackFocus.mealTitle} request.`
        : `Editing ${plan.title}. Save changes to update the client's read-only plan.`
    );
  }

  function editFeedbackPlan(feedbackItem: MealChangeFeedback, plan?: MealPlan) {
    if (!plan) {
      setFormMessage("Could not find the plan for this feedback yet.");
      return;
    }

    loadPlanForEditing(plan, feedbackItem);
  }

  async function removeAssignedPlan(plan: MealPlan) {
    setFormMessage(null);

    if (!window.confirm(`Remove "${plan.title}" from this client?`)) {
      return;
    }

    setRemovingPlanId(plan.id);

    try {
      await deleteMealPlanForClient(plan.id);

      if (editingPlanId === plan.id) {
        resetPlanForm();
        setIsPlanOpen(false);
      }

      setFormMessage(`${plan.title} removed from ${selectedClient?.name ?? "client"}.`);
    } catch (caughtError) {
      setFormMessage(caughtError instanceof Error ? caughtError.message : "Unable to remove meal plan.");
    } finally {
      setRemovingPlanId(null);
    }
  }

  async function sendClientRequest(clientEmail: string, clearInput = false) {
    setFormMessage(null);

    if (!profile?.email) {
      setFormMessage("Admin email is missing.");
      return;
    }

    const normalizedClientEmail = clientEmail.trim().toLowerCase();

    if (!normalizedClientEmail) {
      setFormMessage("Write the client email first.");
      return;
    }

    setConnectionSubmittingEmail(normalizedClientEmail);

    try {
      await sendCoachClientRequest({
        coachEmail: profile.email,
        coachName: profile.name,
        clientEmail: normalizedClientEmail
      });
      if (clearInput) {
        setClientEmailToInvite("");
      }
      setFormMessage(
        `Intake request sent to ${normalizedClientEmail}. Their form will appear on the client dashboard.`
      );
    } catch (caughtError) {
      setFormMessage(
        caughtError instanceof Error ? caughtError.message : "Unable to send client request."
      );
    } finally {
      setConnectionSubmittingEmail(null);
    }
  }

  async function handleSendClientRequest() {
    await sendClientRequest(clientEmailToInvite, true);
  }

  function addMeal() {
    markPlanDirty();
    setMeals((current) => [...current, makeMealRow(current.length + 1)]);
  }

  function updateMeal(mealId: string, patch: Partial<Pick<MealRow, "title">>) {
    markPlanDirty();
    setMeals((current) =>
      current.map((meal) => (meal.id === mealId ? { ...meal, ...patch } : meal))
    );
  }

  function removeMeal(mealId: string) {
    markPlanDirty();
    setMeals((current) => current.filter((meal) => meal.id !== mealId));
    setCollapsedMealIds((current) => {
      const next = new Set(current);
      next.delete(mealId);
      return next;
    });
  }

  function duplicateMeal(mealId: string) {
    markPlanDirty();
    setMeals((current) => {
      const mealIndex = current.findIndex((meal) => meal.id === mealId);

      if (mealIndex < 0) {
        return current;
      }

      const meal = current[mealIndex];
      const duplicatedMeal: MealRow = {
        id: makeId("meal"),
        title: `${meal.title || `Meal ${mealIndex + 1}`} copy`,
        ingredients: meal.ingredients.map(cloneIngredientRow)
      };
      const nextMeals = [...current];
      nextMeals.splice(mealIndex + 1, 0, duplicatedMeal);

      return nextMeals;
    });
  }

  function toggleMealCollapsed(mealId: string) {
    setCollapsedMealIds((current) => {
      const next = new Set(current);

      if (next.has(mealId)) {
        next.delete(mealId);
      } else {
        next.add(mealId);
      }

      return next;
    });
  }

  function addIngredient(mealId: string) {
    markPlanDirty();
    setMeals((current) =>
      current.map((meal) =>
        meal.id === mealId
          ? { ...meal, ingredients: [...meal.ingredients, makeIngredientRow()] }
          : meal
      )
    );
  }

  function updateIngredient(
    mealId: string,
    ingredientId: string,
    patch: Partial<Pick<IngredientRow, "name" | "quantity">>
  ) {
    markPlanDirty();
    setMeals((current) =>
      current.map((meal) =>
        meal.id === mealId
          ? {
              ...meal,
              ingredients: meal.ingredients.map((ingredient) =>
                ingredient.id === ingredientId ? { ...ingredient, ...patch } : ingredient
              )
            }
          : meal
      )
    );
  }

  function updateIngredientMacro(
    mealId: string,
    ingredientId: string,
    key: keyof MacroSet,
    value: string
  ) {
    markPlanDirty();
    setMeals((current) =>
      current.map((meal) =>
        meal.id === mealId
          ? {
              ...meal,
              ingredients: meal.ingredients.map((ingredient) =>
                ingredient.id === ingredientId
                  ? {
                      ...ingredient,
                      macros: {
                        ...ingredient.macros,
                        [key]: value
                      }
                    }
                  : ingredient
              )
            }
          : meal
      )
    );
  }

  function removeIngredient(mealId: string, ingredientId: string) {
    markPlanDirty();
    setMeals((current) =>
      current.map((meal) =>
        meal.id === mealId
          ? {
              ...meal,
              ingredients:
                meal.ingredients.length === 1
                  ? [makeIngredientRow()]
                  : meal.ingredients.filter((ingredient) => ingredient.id !== ingredientId)
            }
          : meal
      )
    );
  }

  function resetPlanForm() {
    setPlanTitle("");
    setPlanDeadline(addDaysKey(30));
    setMeals([makeMealRow(1)]);
    setCollapsedMealIds(new Set());
    setFocusedFeedback(null);
    setHasUnsavedPlanChanges(false);
    setEditingPlanId(null);
  }

  function buildPlannedMeals(): PlannedMeal[] {
    return meals.map((meal) => {
      const cleanedIngredients: PlannedMealIngredient[] = meal.ingredients
        .map((ingredient) => ({
          name: ingredient.name.trim(),
          quantity: ingredient.quantity.trim(),
          macros: ingredientTotals(ingredient)
        }))
        .filter((ingredient) => ingredient.name && ingredient.quantity);

      return {
        id: meal.id,
        title: meal.title.trim(),
        ingredients: cleanedIngredients,
        macros: addMacroSets(cleanedIngredients.map((ingredient) => ingredient.macros))
      };
    });
  }

  function validatePlan(plannedMeals: PlannedMeal[]) {
    if (!profile?.email) {
      return "Admin email is missing.";
    }

    if (!selectedClient) {
      return "Choose a client from the roster first.";
    }

    if (selectedClient.status === "disabled") {
      return "Reactivate this client before assigning a meal plan.";
    }

    if (!hasAcceptedConnection) {
      return "This client must submit the coach intake before you can assign meals.";
    }

    if (!planTitle.trim()) {
      return "Meal plan title is required.";
    }

    if (!planDeadline) {
      return "Choose a subscription deadline for this plan.";
    }

    if (plannedMeals.length === 0) {
      return "Add at least one meal before saving the plan.";
    }

    if ((daysUntil(planDeadline) ?? -1) < 0) {
      return "Choose today or a future date for the subscription deadline.";
    }

    if (plannedMeals.some((meal) => !meal.title)) {
      return "Every meal needs a title.";
    }

    if (plannedMeals.some((meal) => meal.ingredients.length === 0)) {
      return "Every meal needs at least one ingredient with a name and quantity.";
    }

    const hasInvalidMacro = plannedMeals.some((meal) =>
      meal.ingredients.some((ingredient) =>
        Object.values(ingredient.macros).some((value) => !Number.isFinite(value) || value < 0)
      )
    );

    if (hasInvalidMacro) {
      return "Ingredient macros must be zero or higher.";
    }

    return null;
  }

  async function saveMealPlan() {
    setFormMessage(null);
    const plannedMeals = buildPlannedMeals();
    const validationMessage = validatePlan(plannedMeals);

    if (validationMessage || !selectedClient || !profile?.email) {
      setFormMessage(validationMessage);
      return;
    }

    const totals = addMacroSets(plannedMeals.map((meal) => meal.macros));
    const coachEmail = profile.email;
    const savedTitle = planTitle.trim();
    const wasEditing = Boolean(editingPlanId);
    setSubmitting(true);

    try {
      const draft = {
        userId: selectedClient.uid,
        coachEmail,
        title: savedTitle,
        deadline: planDeadline,
        meals: plannedMeals,
        totals
      };

      if (editingPlanId) {
        await updateMealPlanForClient(editingPlanId, draft);
      } else {
        await assignMealPlanToClient(draft);
      }
      resetPlanForm();
      setIsPlanOpen(false);
      setFormMessage(
        wasEditing
          ? `${savedTitle} updated for ${selectedClient.name}.`
          : `${savedTitle} assigned to ${selectedClient.name}.`
      );
    } catch (caughtError) {
      setFormMessage(
        caughtError instanceof Error ? caughtError.message : "Unable to save this meal plan."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell eyebrow="Meal Plan Builder" title="Build client meal plan">
      <section className="hidden">
        {[
          {
            label: "Total Clients",
            value: metrics.total,
            filter: "all" as ClientRosterFilter,
            classes: "border-slate-700 bg-slate-950 text-slate-200"
          },
          {
            label: "Active Clients",
            value: metrics.active,
            filter: "active" as ClientRosterFilter,
            classes: "border-emerald-400/30 bg-emerald-400/10 text-emerald-200"
          },
          {
            label: "Pending Clients",
            value: metrics.pending,
            filter: "pending" as ClientRosterFilter,
            classes: "border-amber-400/30 bg-amber-400/10 text-amber-200"
          },
          {
            label: "Deactivated Clients",
            value: metrics.inactive,
            filter: "inactive" as ClientRosterFilter,
            classes: "border-rose-400/30 bg-rose-400/10 text-rose-200"
          }
        ].map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={() => changeClientFilter(card.filter)}
            className={`rounded-lg border p-4 text-left shadow-glow transition hover:-translate-y-0.5 hover:border-cyan-300/60 ${
              card.classes
            } ${clientFilter === card.filter ? "ring-2 ring-cyan-300/50" : ""}`}
            aria-pressed={clientFilter === card.filter}
          >
            <p className="text-xs font-black uppercase tracking-[0.18em] opacity-75">
              {card.label}
            </p>
            <p className="mt-3 text-4xl font-black text-white">{card.value}</p>
          </button>
        ))}
      </section>

      <section className="hidden">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.18em] text-emerald-300">
            Client Management Hub
          </p>
          <h2 className="mt-1 text-xl font-black text-white">Tabbed roster, expiry archive, and feedback alerts</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/clients"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-emerald-500 px-4 py-2 text-sm font-black text-slate-950 transition hover:bg-emerald-400"
          >
            <UserRound className="h-4 w-4" aria-hidden />
            All Clients
          </Link>
          <Link
            href="/admin/feedback"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-slate-700 px-4 py-2 text-sm font-bold text-slate-200 transition hover:border-rose-400/60 hover:bg-rose-400/10"
          >
            <MessageSquare className="h-4 w-4" aria-hidden />
            Change Requests
          </Link>
        </div>
      </section>

      <div>
        <section className="hidden">
          <div className="mb-5 flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.22em] text-emerald-300">
                Roster
              </p>
              <h2 className="mt-1 text-xl font-black text-white">Client directory</h2>
            </div>
            <div className="rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-bold text-slate-300">
              {filteredClients.length} shown
            </div>
          </div>

          <div className="mb-4 flex flex-wrap gap-2 text-xs font-black uppercase tracking-[0.14em]">
            {[
              { label: "All", filter: "all" as ClientRosterFilter },
              { label: "Active", filter: "active" as ClientRosterFilter },
              { label: "Pending", filter: "pending" as ClientRosterFilter },
              { label: "Deactivated", filter: "inactive" as ClientRosterFilter }
            ].map((item) => (
              <button
                key={item.filter}
                type="button"
                onClick={() => changeClientFilter(item.filter)}
                className={`rounded-md border px-3 py-2 transition ${
                  clientFilter === item.filter
                    ? "border-emerald-400/60 bg-emerald-400/10 text-emerald-200"
                    : "border-slate-800 bg-slate-950 text-slate-500 hover:border-emerald-400/40 hover:text-emerald-300"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <label className="mb-4 flex items-center gap-3 rounded-md border border-slate-700 bg-slate-950 px-3 focus-within:border-emerald-400">
            <Search className="h-4 w-4 text-slate-500" aria-hidden />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="min-h-11 w-full bg-transparent text-sm text-white outline-none placeholder:text-slate-600"
              placeholder="Search clients"
            />
          </label>

          {error ? (
            <p className="rounded-md border border-rose-400/30 bg-rose-400/10 px-3 py-2 text-sm text-rose-200">
              {error}
            </p>
          ) : null}

          {!selectedClient && formMessage ? (
            <p className="mb-4 rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-300">
              {formMessage}
            </p>
          ) : null}

          <div className="space-y-3">
            {loading ? (
              <div className="rounded-lg border border-slate-800 bg-slate-950 p-4 text-sm text-slate-400">
                Loading clients
              </div>
            ) : null}
            {!loading && filteredClients.length === 0 ? (
              <div className="rounded-lg border border-slate-800 bg-slate-950 p-4 text-sm text-slate-400">
                No matching clients
              </div>
            ) : null}
            {filteredClients.map((client) => {
              const isSelected = client.uid === selectedUserId;
              const normalizedClientEmail = client.email.toLowerCase();
              const isConnected = acceptedClientEmails.has(normalizedClientEmail);
              const isPendingConnection = pendingClientEmails.has(normalizedClientEmail);
              const isSendingConnection = connectionSubmittingEmail === normalizedClientEmail;
              const connection = connectionByEmail.get(normalizedClientEmail);
              const latestRequest = latestRequestByUser.get(client.uid);
              const planCount = planCountByUser.get(client.uid) ?? 0;
              const newFeedbackCount = newFeedbackCountByUser.get(client.uid) ?? 0;
              const remainingDays = daysUntil(client.subscriptionEndsAt);
              const isExpiringSoon =
                client.status === "active" &&
                remainingDays !== null &&
                remainingDays >= 0 &&
                remainingDays <= 3;

              return (
                <article
                  key={client.uid}
                  className={`rounded-lg border bg-slate-950 p-4 transition ${
                    isSelected
                      ? "border-emerald-400/60 shadow-glow"
                      : "border-slate-800 hover:border-emerald-400/40"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => selectClient(client)}
                    className="flex w-full items-start justify-between gap-3 text-left"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-slate-800 text-emerald-300">
                        <UserRound className="h-4 w-4" aria-hidden />
                      </div>
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-black text-white">{client.name}</h3>
                        <p className="truncate text-xs text-slate-500">{client.email}</p>
                      </div>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-xs font-bold capitalize ${statusStyles(
                        client.status
                      )}`}
                    >
                      <StatusIcon status={client.status} />
                      {client.status}
                    </span>
                  </button>

                  <div className="mt-3 flex flex-wrap gap-2">
                    {connection?.status === "pending" ? (
                      <Badge label="Intake sent" tone="border-cyan-400/30 bg-cyan-400/10 text-cyan-200" />
                    ) : null}
                    {planCount > 0 ? (
                      <Badge label="Meal assigned" tone="border-emerald-400/30 bg-emerald-400/10 text-emerald-200" />
                    ) : latestRequest ? (
                      <Badge label="Intake ready" tone={statusTone(latestRequest.status)} />
                    ) : null}
                    {planCount > 0 ? (
                      <Badge label={`${planCount} plan${planCount === 1 ? "" : "s"}`} tone="border-emerald-400/30 bg-emerald-400/10 text-emerald-200" />
                    ) : null}
                    {isExpiringSoon ? (
                      <Badge label="Expires soon" tone="border-amber-400/30 bg-amber-400/10 text-amber-200" />
                    ) : null}
                    {newFeedbackCount > 0 ? (
                      <Badge label={`${newFeedbackCount} new feedback`} tone="border-rose-400/30 bg-rose-400/10 text-rose-200" />
                    ) : null}
                  </div>

                  <p className="mt-3 rounded-md border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs font-bold text-slate-400">
                    {planCount > 0
                      ? "Meal plan assigned. Active coaching is in progress."
                      : isConnected
                      ? "Intake complete. Ready for meal plans."
                      : isPendingConnection
                        ? "Intake form sent. Waiting for client submission."
                        : "No intake request yet. Send one first."}
                  </p>

                  <div className="mt-4 grid gap-2 sm:grid-cols-2">
                    {latestRequest ? (
                      <button
                        type="button"
                        onClick={() => openIntakePreview(latestRequest)}
                        className="inline-flex items-center justify-center gap-2 rounded-md border border-slate-700 px-3 py-2 text-xs font-bold text-slate-200 transition hover:border-emerald-400/60 hover:bg-emerald-400/10"
                      >
                        <Eye className="h-4 w-4" aria-hidden />
                        View Intake
                      </button>
                    ) : null}
                    {client.status === "active" ? (
                      <button
                        type="button"
                        onClick={() => setUserStatus(client.uid, "inactive")}
                        className="inline-flex items-center justify-center gap-2 rounded-md border border-rose-400/30 px-3 py-2 text-xs font-bold text-rose-200 transition hover:bg-rose-400/10"
                      >
                        <UserX className="h-4 w-4" aria-hidden />
                        Deactivate
                      </button>
                    ) : null}
                    {!isConnected && !isPendingConnection ? (
                      <button
                        type="button"
                        onClick={() => sendClientRequest(client.email)}
                        disabled={client.status === "disabled" || isSendingConnection}
                        className="inline-flex items-center justify-center gap-2 rounded-md bg-emerald-500 px-3 py-2 text-xs font-black text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50 sm:col-span-2"
                      >
                        <Send className="h-4 w-4" aria-hidden />
                        {isSendingConnection ? "Sending Intake" : "Send Intake Form"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => selectClient(client, true)}
                        disabled={client.status === "disabled" || !isConnected}
                        className="inline-flex items-center justify-center gap-2 rounded-md bg-emerald-500 px-3 py-2 text-xs font-black text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Plus className="h-4 w-4" aria-hidden />
                        {isPendingConnection
                          ? "Waiting for Intake"
                          : client.status === "inactive"
                            ? "Renew Plan"
                            : "Make Meal Plan"}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {!selectedClient ? (
          <section className="rounded-lg border border-slate-800 bg-slate-900/70 p-8 text-center shadow-glow">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-lg bg-emerald-400/10 text-emerald-300">
              <UserRound className="h-6 w-6" aria-hidden />
            </div>
            <h2 className="text-xl font-black text-white">Choose a client from Clients</h2>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-slate-400">
              Open a client profile, then choose Make New Meal Plan or Edit on an assigned plan.
            </p>
            <Link
              href="/admin/clients"
              className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-emerald-500 px-4 py-2 text-sm font-black text-slate-950 transition hover:bg-emerald-400"
            >
              <UserRound className="h-4 w-4" aria-hidden />
              Open Clients
            </Link>
          </section>
        ) : null}

        {selectedClient ? (
        <section className="rounded-lg border border-slate-800 bg-slate-900/70 p-4 shadow-glow sm:p-5">
          <div className="mb-6 flex flex-col gap-3 border-b border-slate-800 pb-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.22em] text-emerald-300">
                Meal Plan Builder
              </p>
              <h2 className="mt-1 text-xl font-black text-white">
                {selectedClient ? selectedClient.name : "Select a client"}
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                {selectedClient
                  ? "Build a complete plan with automatic macro totals."
                  : "Click a client, then choose Make Meal Plan."}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsPlanOpen(true);
                  setFormMessage("Plan totals are already calculated from the ingredients.");
                }}
                disabled={!canBuildPlan}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-slate-700 px-4 py-2 text-sm font-bold text-slate-200 transition hover:border-cyan-300/50 hover:bg-cyan-300/10 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Calculator className="h-4 w-4" aria-hidden />
                Recalculate Plan
              </button>
              <button
                type="button"
                onClick={saveMealPlan}
                disabled={submitting || !canBuildPlan || !isPlanOpen}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-emerald-500 px-4 py-2 text-sm font-black text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Save className="h-4 w-4" aria-hidden />
                {submitting
                  ? editingPlanId
                    ? "Updating"
                    : "Saving"
                  : editingPlanId
                    ? "Update Plan"
                    : "Save Plan"}
              </button>
            </div>
          </div>

          <section className="hidden">
            <div className="mb-4 border-b border-slate-800 pb-3">
              <p className="text-xs font-black uppercase tracking-[0.18em] text-emerald-300">
                Client Connection
              </p>
              <h3 className="mt-1 text-lg font-black text-white">Send request by email</h3>
              <p className="mt-1 text-sm text-slate-400">
                The client receives an intake form and submits it before you assign a meal plan.
              </p>
            </div>
            <div className="grid gap-3 md:grid-cols-[1fr_auto]">
              <input
                value={clientEmailToInvite}
                onChange={(event) => setClientEmailToInvite(event.target.value)}
                className="min-h-11 rounded-md border border-slate-700 bg-slate-900 px-3 text-sm text-white outline-none placeholder:text-slate-600 focus:border-emerald-400"
                placeholder="client@email.com"
                type="email"
              />
              <button
                type="button"
                onClick={handleSendClientRequest}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-emerald-500 px-4 py-2 text-sm font-black text-slate-950 transition hover:bg-emerald-400"
              >
                <Plus className="h-4 w-4" aria-hidden />
                Send Intake
              </button>
            </div>
            {connectionsLoading ? (
              <p className="mt-3 text-sm text-slate-400">Loading coach connections</p>
            ) : null}
          </section>

          <div className="hidden">
            <CoachInbox
              requests={requests.filter((request) => request.userId === selectedUserId)}
              feedback={feedback.filter((item) => item.userId === selectedUserId)}
              plans={selectedClientPlans}
              coachName={profile?.name ?? "Coach"}
              requestsLoading={requestsLoading}
              feedbackLoading={feedbackLoading}
              onOpenClient={openClientFromRequest}
              onOpenIntake={openIntakePreview}
              onEditFeedbackPlan={editFeedbackPlan}
            />
          </div>

          {plansError ? (
            <p className="mb-4 rounded-md border border-rose-400/30 bg-rose-400/10 px-3 py-2 text-sm text-rose-200">
              {plansError}
            </p>
          ) : null}

          <div className="hidden">
            {selectedIntakeRequest ? (
              <IntakePreviewPanel
                request={selectedIntakeRequest}
                onBuildPlan={() => {
                  setIntakePreviewId(null);
                  setIsPlanOpen(true);
                }}
                onClose={() => setIntakePreviewId(null)}
              />
            ) : null}
          </div>

          {selectedClient ? (
            <section className="mb-6 rounded-lg border border-slate-800 bg-slate-950 p-4">
              <div className="mb-4 flex items-center justify-between gap-3 border-b border-slate-800 pb-3">
                <div>
                  <p className="text-xs font-black uppercase tracking-[0.18em] text-emerald-300">
                    Assigned Plans
                  </p>
                  <h3 className="mt-1 text-lg font-black text-white">{selectedClient.name}</h3>
                </div>
                <span className="rounded-md border border-slate-700 px-3 py-2 text-sm font-bold text-slate-300">
                  {selectedClientPlans.length}
                </span>
              </div>
              {plansLoading ? <p className="text-sm text-slate-400">Loading assigned plans</p> : null}
              {!plansLoading && selectedClientPlans.length === 0 ? (
                <p className="text-sm text-slate-400">
                  No assigned plans yet. Complete the intake flow, then build the first plan.
                </p>
              ) : null}
              <div className="space-y-2">
                {selectedClientPlans.map((plan) => (
                  <article
                    key={plan.id}
                    className="flex flex-col gap-3 rounded-lg border border-slate-800 bg-slate-900/70 p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <h4 className="font-black text-white">{plan.title}</h4>
                      <p className="text-xs font-semibold text-slate-500">
                        {plan.meals.length} meals - {Math.round(plan.totals.calories)} kcal
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => loadPlanForEditing(plan)}
                        className="inline-flex min-h-10 items-center justify-center gap-2 rounded-md border border-slate-700 px-3 py-2 text-sm font-bold text-slate-200 transition hover:border-emerald-400/60 hover:bg-emerald-400/10"
                      >
                        <Pencil className="h-4 w-4" aria-hidden />
                        Edit Plan
                      </button>
                      <button
                        type="button"
                        onClick={() => void removeAssignedPlan(plan)}
                        disabled={removingPlanId === plan.id}
                        className="inline-flex min-h-10 items-center justify-center gap-2 rounded-md border border-rose-400/30 px-3 py-2 text-sm font-bold text-rose-200 transition hover:bg-rose-400/10 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden />
                        {removingPlanId === plan.id ? "Removing" : "Remove"}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ) : null}

          {!selectedClient ? (
            <div className="rounded-lg border border-slate-800 bg-slate-950 p-8 text-center">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-lg bg-emerald-400/10 text-emerald-300">
                <UserRound className="h-6 w-6" aria-hidden />
              </div>
              <h3 className="text-xl font-black text-white">Choose a client first</h3>
              <p className="mt-2 text-sm leading-6 text-slate-400">
                The builder opens after selecting a person from the roster.
              </p>
            </div>
          ) : null}

          {selectedClient && !canBuildPlan ? (
            <div className="rounded-lg border border-amber-400/30 bg-amber-400/10 p-5 text-sm font-semibold text-amber-200">
              {selectedClient.status !== "active"
                ? selectedClient.status === "disabled"
                  ? `Reactivate ${selectedClient.name} before building a meal plan.`
                  : `${selectedClient.name} must submit the coach intake before you can assign meals.`
                : `${selectedClient.name} must submit the coach intake before you can assign meals.`}
            </div>
          ) : null}

          {selectedClient && canBuildPlan && !isPlanOpen ? (
            <div className="rounded-lg border border-slate-800 bg-slate-950 p-8 text-center">
              <h3 className="text-xl font-black text-white">Ready for {selectedClient.name}</h3>
              <p className="mt-2 text-sm leading-6 text-slate-400">
                Use the Make Meal Plan button on their profile to start.
              </p>
            </div>
          ) : null}

          {selectedClient && canBuildPlan && isPlanOpen ? (
            <div>
              {hasUnsavedPlanChanges ? (
                <div className="mb-4 flex items-start gap-3 rounded-lg border border-amber-400/30 bg-amber-400/10 p-3 text-sm font-semibold text-amber-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  <p>Unsaved edits. Save the plan before switching clients or collapsing this selection.</p>
                </div>
              ) : null}

              <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_220px_360px]">
                <label className="block">
                  <span className="mb-2 block text-sm font-semibold text-slate-300">
                    Meal plan title
                  </span>
                  <input
                    value={planTitle}
                    onChange={(event) => {
                      setPlanTitle(event.target.value);
                      markPlanDirty();
                    }}
                    className="min-h-12 w-full rounded-md border border-slate-700 bg-slate-950 px-3 text-sm text-white outline-none placeholder:text-slate-600 focus:border-emerald-400"
                    placeholder="Bulk Plan"
                  />
                </label>

                <label className="block">
                  <span className="mb-2 block text-sm font-semibold text-slate-300">
                    Subscription deadline
                  </span>
                  <input
                    value={planDeadline}
                    onChange={(event) => {
                      setPlanDeadline(event.target.value);
                      markPlanDirty();
                    }}
                    min={todayKey()}
                    type="date"
                    className="min-h-12 w-full rounded-md border border-slate-700 bg-slate-950 px-3 text-sm text-white outline-none focus:border-emerald-400"
                  />
                </label>

                <div className="rounded-lg border border-emerald-400/20 bg-emerald-400/[0.04] p-4">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-black uppercase tracking-[0.18em] text-emerald-300">
                        {editingPlanId ? "Editing plan" : "Whole plan"}
                      </p>
                      <h3 className="mt-1 text-lg font-black text-white">Calculated totals</h3>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {macroFields.map((field) => (
                      <MacroTile key={field.key} field={field} value={planTotals[field.key]} />
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-6 space-y-5">
                {meals.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-700 bg-slate-950 p-8 text-center">
                    <h3 className="text-lg font-black text-white">No meals in this plan</h3>
                    <p className="mt-2 text-sm text-slate-400">
                      Add a meal to continue building the plan.
                    </p>
                  </div>
                ) : null}
                {meals.map((meal, mealIndex) => {
                  const totals = mealTotals[meal.id] ?? zeroMacros();
                  const isCollapsed = collapsedMealIds.has(meal.id);
                  const isFocusedMeal = Boolean(
                    focusedFeedback &&
                      editingPlanId &&
                      mealMatchesFeedback(
                        focusedFeedback,
                        { id: editingPlanId },
                        { id: meal.id, title: meal.title },
                        mealIndex
                      )
                  );

                  return (
                    <article
                      key={meal.id}
                      className={`rounded-lg border p-4 transition ${
                        isFocusedMeal
                          ? "border-amber-400 bg-amber-400/10 shadow-[0_0_0_1px_rgba(251,191,36,0.18)]"
                          : "border-slate-800 bg-slate-950"
                      }`}
                    >
                      <div className="mb-4 flex flex-col gap-3 border-b border-slate-800 pb-4 lg:flex-row lg:items-start lg:justify-between">
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                          <button
                            type="button"
                            onClick={() => toggleMealCollapsed(meal.id)}
                            className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-700 bg-slate-900 text-slate-300 transition hover:border-emerald-400/60 hover:bg-emerald-400/10"
                            aria-label={isCollapsed ? "Expand meal" : "Collapse meal"}
                            title={isCollapsed ? "Expand meal" : "Collapse meal"}
                          >
                            {isCollapsed ? (
                              <ChevronRight className="h-4 w-4" aria-hidden />
                            ) : (
                              <ChevronDown className="h-4 w-4" aria-hidden />
                            )}
                          </button>
                          <div className="min-w-0 flex-1">
                            <span className="block text-xs font-black uppercase tracking-[0.16em] text-emerald-300">
                              Meal {mealIndex + 1}
                            </span>
                            <input
                              value={meal.title}
                              onChange={(event) =>
                                updateMeal(meal.id, { title: event.target.value })
                              }
                              className="mt-1 block min-h-10 w-full rounded-md border border-transparent bg-transparent px-2 text-lg font-black text-white outline-none transition placeholder:text-slate-600 focus:border-emerald-400 focus:bg-slate-900"
                              placeholder={`Meal ${mealIndex + 1}`}
                              aria-label={`Meal ${mealIndex + 1} title`}
                            />
                            <span className="mt-1 block text-xs font-semibold text-slate-500">
                              {meal.ingredients.length} ingredients - {Math.round(totals.calories)} kcal
                            </span>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => duplicateMeal(meal.id)}
                            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-md border border-slate-700 px-3 py-2 text-xs font-bold text-slate-200 transition hover:border-emerald-400/60 hover:bg-emerald-400/10"
                          >
                            <Copy className="h-4 w-4" aria-hidden />
                            Duplicate
                          </button>
                          <button
                            type="button"
                            onClick={() => addIngredient(meal.id)}
                            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-md border border-slate-700 px-3 py-2 text-xs font-bold text-slate-200 transition hover:border-emerald-400/60 hover:bg-emerald-400/10"
                          >
                            <Plus className="h-4 w-4" aria-hidden />
                            Ingredient
                          </button>
                          <button
                            type="button"
                            onClick={() => removeMeal(meal.id)}
                            className="inline-flex min-h-10 items-center justify-center rounded-md border border-rose-400/30 px-3 py-2 text-rose-200 transition hover:bg-rose-400/10"
                            aria-label="Remove meal"
                            title="Remove meal"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden />
                          </button>
                        </div>
                      </div>

                      {isFocusedMeal && focusedFeedback ? (
                        <div className="mb-4 rounded-lg border border-amber-400/30 bg-slate-950 px-3 py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <MessageSquare className="h-4 w-4 text-amber-200" aria-hidden />
                            <p className="text-xs font-black uppercase tracking-[0.14em] text-amber-200">
                              Client request beside this meal
                            </p>
                            <Badge
                              label={statusLabel(focusedFeedback.status)}
                              tone={statusTone(focusedFeedback.status)}
                            />
                          </div>
                          <p className="mt-2 text-sm leading-6 text-slate-200">
                            {focusedFeedback.message || "Client asked to update this meal."}
                          </p>
                        </div>
                      ) : null}

                      {!isCollapsed ? (
                        <>
                          <div className="space-y-3">
                            {meal.ingredients.map((ingredient, ingredientIndex) => (
                              <div
                                key={ingredient.id}
                                className="grid gap-3 rounded-lg border border-slate-800 bg-slate-900/70 p-3 xl:grid-cols-[minmax(160px,1fr)_120px_repeat(4,96px)_44px]"
                              >
                                <input
                                  value={ingredient.name}
                                  onChange={(event) =>
                                    updateIngredient(meal.id, ingredient.id, {
                                      name: event.target.value
                                    })
                                  }
                                  className="min-h-11 rounded-md border border-slate-700 bg-slate-950 px-3 text-sm text-white outline-none placeholder:text-slate-600 focus:border-emerald-400"
                                  placeholder={`Ingredient ${ingredientIndex + 1}`}
                                />
                                <input
                                  value={ingredient.quantity}
                                  onChange={(event) =>
                                    updateIngredient(meal.id, ingredient.id, {
                                      quantity: event.target.value
                                    })
                                  }
                                  className="min-h-11 rounded-md border border-slate-700 bg-slate-950 px-3 text-sm text-white outline-none placeholder:text-slate-600 focus:border-emerald-400"
                                  placeholder="80g"
                                />
                                {macroFields.map((field) => (
                                  <label key={field.key} className="block">
                                    <span className="mb-1 block text-[11px] font-black uppercase tracking-[0.12em] text-slate-500">
                                      {field.label}
                                    </span>
                                    <input
                                      value={ingredient.macros[field.key]}
                                      onChange={(event) =>
                                        updateIngredientMacro(
                                          meal.id,
                                          ingredient.id,
                                          field.key,
                                          event.target.value
                                        )
                                      }
                                      type="number"
                                      min="0"
                                      step="1"
                                      className="min-h-11 w-full rounded-md border border-slate-700 bg-slate-950 px-3 text-sm font-bold text-white outline-none placeholder:text-slate-600 focus:border-emerald-400"
                                      placeholder="0"
                                    />
                                  </label>
                                ))}
                                <button
                                  type="button"
                                  onClick={() => removeIngredient(meal.id, ingredient.id)}
                                  aria-label="Remove ingredient"
                                  title="Remove ingredient"
                                  className="inline-flex min-h-11 items-center justify-center self-end rounded-md border border-slate-700 text-slate-400 transition hover:border-rose-400/60 hover:bg-rose-400/10 hover:text-rose-200"
                                >
                                  <Trash2 className="h-4 w-4" aria-hidden />
                                </button>
                              </div>
                            ))}
                          </div>
                        </>
                      ) : null}

                      <div className="mt-4 rounded-lg border border-slate-800 bg-slate-900/70 p-4">
                        <div className="mb-3 flex items-center justify-between gap-3">
                          <div>
                            <p className="text-xs font-black uppercase tracking-[0.18em] text-emerald-300">
                              Meal summary
                            </p>
                            <h4 className="mt-1 text-base font-black text-white">
                              Auto-calculated from ingredients
                            </h4>
                          </div>
                        </div>
                        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                          {macroFields.map((field) => (
                            <MacroTile key={field.key} field={field} value={totals[field.key]} />
                          ))}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <button
                  type="button"
                  onClick={addMeal}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-slate-700 px-4 py-2 text-sm font-bold text-slate-200 transition hover:border-emerald-400/60 hover:bg-emerald-400/10"
                >
                  <Plus className="h-4 w-4" aria-hidden />
                  Add Meal
                </button>
                <button
                  type="button"
                  onClick={saveMealPlan}
                  disabled={submitting}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-emerald-500 px-4 py-2 text-sm font-black text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Save className="h-4 w-4" aria-hidden />
                  {submitting
                    ? editingPlanId
                      ? "Updating Plan"
                      : "Saving Plan"
                    : editingPlanId
                      ? "Update Meal Plan"
                      : "Save Full Meal Plan"}
                </button>
              </div>
            </div>
          ) : null}

          {formMessage ? (
            <p className="mt-4 rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-300">
              {formMessage}
            </p>
          ) : null}
        </section>
        ) : null}
      </div>
    </AppShell>
  );
}
