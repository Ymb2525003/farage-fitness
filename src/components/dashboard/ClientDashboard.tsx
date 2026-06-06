"use client";

import {
  Activity,
  ClipboardList,
  Flame,
  LayoutDashboard,
  MessageSquare,
  RefreshCw,
  Send,
  XCircle,
  CheckCircle2,
  Target,
  UserRound,
  Utensils,
  Zap
} from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";

import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import {
  useCoachClientRequestsForClient,
  useMealChangeFeedbackForClient
} from "@/hooks/useCoachInbox";
import { useMealsForUser } from "@/hooks/useMeals";
import { formatTime } from "@/lib/date";
import {
  respondToCoachClientRequest,
  getClientProfile,
  saveClientProfile,
  submitMealChangeFeedback,
  submitMealPlanRequest
} from "@/lib/clientData";
import { feedbackMatchesAssignedMeal } from "@/lib/mealFeedbackContext";
import type {
  ClientProfile,
  CoachClientRequest,
  MacroSet,
  Meal,
  MealChangeFeedback,
  MealPlanRequestAnswers
} from "@/lib/types";

type ClientView = "dashboard" | "meals" | "feedback" | "profile";
type ClientProfileInfo = ClientProfile;

const macroCards: Array<{
  key: keyof MacroSet;
  label: string;
  unit: string;
  target: number;
  icon: typeof Zap;
  classes: string;
}> = [
  {
    key: "protein",
    label: "Total Protein",
    unit: "g",
    target: 180,
    icon: Zap,
    classes: "border-emerald-400/30 bg-emerald-400/10 text-emerald-200"
  },
  {
    key: "carbs",
    label: "Total Carbs",
    unit: "g",
    target: 300,
    icon: Utensils,
    classes: "border-cyan-400/30 bg-cyan-400/10 text-cyan-200"
  },
  {
    key: "fats",
    label: "Total Fats",
    unit: "g",
    target: 90,
    icon: Target,
    classes: "border-amber-400/30 bg-amber-400/10 text-amber-200"
  },
  {
    key: "calories",
    label: "Total Calories",
    unit: "kcal",
    target: 2500,
    icon: Flame,
    classes: "border-rose-400/30 bg-rose-400/10 text-rose-200"
  }
];

const bottomNavItems: Array<{
  key: ClientView;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { key: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { key: "meals", label: "Meals", icon: Utensils },
  { key: "feedback", label: "Feedback", icon: MessageSquare },
  { key: "profile", label: "Profile", icon: UserRound }
];

function sumMacros(meals: Meal[]): MacroSet {
  return meals.reduce(
    (total, meal) => ({
      protein: total.protein + meal.macros.protein,
      carbs: total.carbs + meal.macros.carbs,
      fats: total.fats + meal.macros.fats,
      calories: total.calories + meal.macros.calories
    }),
    {
      protein: 0,
      carbs: 0,
      fats: 0,
      calories: 0
    }
  );
}

function emptyRequestAnswers(profileInfo?: ClientProfileInfo): MealPlanRequestAnswers {
  return {
    goal: "Bulking",
    weight: profileInfo?.weight ?? "",
    height: profileInfo?.height ?? "",
    age: profileInfo?.age ?? "",
    activityLevel: "",
    appetite: "",
    mealsPerDay: "",
    availableFoodsBudget: "",
    allergiesDigestion: "",
    currentCalories: "",
    currentProtein: "",
    mealTimingSchedule: "",
    foodPreferences: ""
  };
}

function defaultProfileInfo(name = ""): ClientProfileInfo {
  return {
    name,
    weight: "",
    height: "",
    age: "",
    assignedCoach: ""
  };
}

function profileStorageKey(uid: string) {
  return `faraga-fitness-client-profile-${uid}`;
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

function feedbackStatusLabel(status: MealChangeFeedback["status"]) {
  if (status === "new") {
    return "Pending";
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

function MacroProgressCard({
  label,
  value,
  unit,
  target,
  icon: Icon,
  classes
}: {
  label: string;
  value: number;
  unit: string;
  target: number;
  icon: typeof Zap;
  classes: string;
}) {
  const progress = Math.min(100, Math.round((value / target) * 100));

  return (
    <article className={`rounded-lg border p-4 ${classes}`}>
      <div className="mb-5 flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.16em] opacity-80">{label}</p>
          <p className="mt-2 text-3xl font-black text-white">
            {Math.round(value)}
            <span className="ml-1 text-sm font-bold text-slate-400">{unit}</span>
          </p>
        </div>
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-slate-950/70">
          <Icon className="h-5 w-5" aria-hidden />
        </div>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-950">
        <div className="h-full rounded-full bg-current" style={{ width: `${progress}%` }} />
      </div>
      <p className="mt-2 text-xs font-semibold text-slate-400">{progress}% daily pace</p>
    </article>
  );
}

function IntakeDetailsForm({
  userId,
  userEmail,
  profileInfo,
  connection,
  onComplete
}: {
  userId: string;
  userEmail: string;
  profileInfo: ClientProfileInfo;
  connection: CoachClientRequest;
  onComplete: (coachEmail: string) => Promise<void>;
}) {
  const [answers, setAnswers] = useState<MealPlanRequestAnswers>(() =>
    emptyRequestAnswers(profileInfo)
  );
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    setAnswers((current) => ({
      ...current,
      weight: current.weight || profileInfo.weight,
      height: current.height || profileInfo.height,
      age: current.age || profileInfo.age
    }));
  }, [profileInfo]);

  function updateAnswer(key: keyof MealPlanRequestAnswers, value: string) {
    setAnswers((current) => ({
      ...current,
      [key]: value
    }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);

    const missingAnswer = Object.entries(answers).find(([, value]) => !value.trim());

    if (missingAnswer) {
      setMessage("Complete every intake question before submitting.");
      return;
    }

    setSubmitting(true);

    try {
      await submitMealPlanRequest({
        userId,
        userName: profileInfo.name,
        userEmail,
        coachEmail: connection.coachEmail,
        answers
      });
      await onComplete(connection.coachEmail);
      setAnswers(emptyRequestAnswers(profileInfo));
      setMessage("Intake submitted. Your coach can now build your plan.");
    } catch (caughtError) {
      setMessage(caughtError instanceof Error ? caughtError.message : "Could not submit intake.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid gap-4 md:grid-cols-3">
        <label className="block">
          <span className="mb-2 block text-sm font-semibold text-slate-300">Goal</span>
          <select
            value={answers.goal}
            onChange={(event) => updateAnswer("goal", event.target.value)}
            required
            className="min-h-11 w-full rounded-md border border-slate-700 bg-slate-950 px-3 text-sm font-semibold text-white outline-none focus:border-emerald-400"
          >
            <option>Bulking</option>
            <option>Cutting</option>
            <option>Maintenance</option>
          </select>
        </label>
        <TextInput
          label="Weight"
          value={answers.weight}
          onChange={(value) => updateAnswer("weight", value)}
          placeholder="82kg"
        />
        <TextInput
          label="Height"
          value={answers.height}
          onChange={(value) => updateAnswer("height", value)}
          placeholder="178cm"
        />
        <TextInput
          label="Age"
          value={answers.age}
          onChange={(value) => updateAnswer("age", value)}
          placeholder="24"
        />
        <TextInput
          label="Meals per day"
          value={answers.mealsPerDay}
          onChange={(value) => updateAnswer("mealsPerDay", value)}
          placeholder="4 meals"
        />
        <div className="rounded-md border border-slate-700 bg-slate-950 px-3 py-3">
          <p className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-500">
            Coach
          </p>
          <p className="mt-1 text-sm font-semibold text-slate-200">{connection.coachEmail}</p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <TextArea
          label="Activity level"
          value={answers.activityLevel}
          onChange={(value) => updateAnswer("activityLevel", value)}
          placeholder="Daily activity plus training frequency"
        />
        <TextArea
          label="Appetite"
          value={answers.appetite}
          onChange={(value) => updateAnswer("appetite", value)}
          placeholder="Eat easily, get full fast, low appetite..."
        />
        <TextArea
          label="Available foods / budget"
          value={answers.availableFoodsBudget}
          onChange={(value) => updateAnswer("availableFoodsBudget", value)}
          placeholder="Foods you usually have access to"
        />
        <TextArea
          label="Allergies or digestion issues"
          value={answers.allergiesDigestion}
          onChange={(value) => updateAnswer("allergiesDigestion", value)}
          placeholder="Lactose, bloating, stomach issues..."
        />
        <TextArea
          label="Current calorie intake"
          value={answers.currentCalories}
          onChange={(value) => updateAnswer("currentCalories", value)}
          placeholder="Rough estimate of what you eat now"
        />
        <TextArea
          label="Current protein intake"
          value={answers.currentProtein}
          onChange={(value) => updateAnswer("currentProtein", value)}
          placeholder="Rough daily protein estimate"
        />
        <TextArea
          label="Meal timing / daily schedule"
          value={answers.mealTimingSchedule}
          onChange={(value) => updateAnswer("mealTimingSchedule", value)}
          placeholder="Wake up, workout, sleep times"
        />
        <TextArea
          label="Food preferences"
          value={answers.foodPreferences}
          onChange={(value) => updateAnswer("foodPreferences", value)}
          placeholder="Likes, dislikes, foods to avoid"
        />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {message ? (
          <p className="rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-300">
            {message}
          </p>
        ) : (
          <span />
        )}
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-emerald-500 px-4 py-2 text-sm font-black text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Send className="h-4 w-4" aria-hidden />
          {submitting ? "Submitting" : "Submit Intake"}
        </button>
      </div>
    </form>
  );
}

function TextInput({
  label,
  value,
  onChange,
  placeholder,
  type = "text"
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  type?: string;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-semibold text-slate-300">{label}</span>
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required
        type={type}
        className="min-h-11 w-full rounded-md border border-slate-700 bg-slate-950 px-3 text-sm text-white outline-none placeholder:text-slate-600 focus:border-emerald-400"
        placeholder={placeholder}
      />
    </label>
  );
}

function TextArea({
  label,
  value,
  onChange,
  placeholder
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-semibold text-slate-300">{label}</span>
      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required
        className="min-h-24 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-3 text-sm text-white outline-none placeholder:text-slate-600 focus:border-emerald-400"
        placeholder={placeholder}
      />
    </label>
  );
}

function MealCard({
  meal,
  index,
  userId,
  userName,
  userEmail,
  feedbackItems
}: {
  meal: Meal;
  index: number;
  userId: string;
  userName: string;
  userEmail: string;
  feedbackItems: MealChangeFeedback[];
}) {
  const [feedback, setFeedback] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function handleFeedbackSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);

    if (!feedback.trim()) {
      setMessage("Write what you want changed first.");
      return;
    }

    if (!meal.coachEmail) {
      setMessage("This meal is missing its coach assignment.");
      return;
    }

    setSubmitting(true);

    try {
      await submitMealChangeFeedback({
        userId,
        userName,
        userEmail,
        coachEmail: meal.coachEmail,
        planId: meal.planId,
        mealId: meal.id,
        mealTitle: meal.title,
        planTitle: meal.planTitle,
        message: feedback
      });
      setFeedback("");
      setMessage("Change request sent to your coach.");
    } catch (caughtError) {
      setMessage(caughtError instanceof Error ? caughtError.message : "Could not send feedback.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <article className="rounded-lg border border-slate-800 bg-slate-900/80 p-4 shadow-glow sm:p-5">
      <div className="flex flex-col gap-3 border-b border-slate-800 pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          {meal.planTitle ? (
            <p className="mb-1 text-xs font-black uppercase tracking-[0.18em] text-cyan-200">
              {meal.planTitle}
            </p>
          ) : null}
          <p className="text-xs font-black uppercase tracking-[0.18em] text-emerald-300">
            Meal {index + 1}
          </p>
          <h3 className="mt-2 text-2xl font-black text-white">{meal.title}</h3>
        </div>
        <span className="inline-flex w-fit items-center gap-2 rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-bold text-slate-300">
          <Activity className="h-4 w-4 text-emerald-300" aria-hidden />
          {meal.ingredients.length} items
        </span>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {meal.ingredients.map((ingredient) => (
          <span
            key={`${meal.id}-${ingredient.name}-${ingredient.quantity}`}
            className="rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-semibold text-slate-200"
          >
            {ingredient.name}
            <span className="mx-2 text-slate-600">|</span>
            <span className="text-emerald-300">{ingredient.quantity}</span>
          </span>
        ))}
      </div>

      <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <MacroPill label="Protein" value={meal.macros.protein} unit="g" tone="emerald" />
        <MacroPill label="Carbs" value={meal.macros.carbs} unit="g" tone="cyan" />
        <MacroPill label="Fats" value={meal.macros.fats} unit="g" tone="amber" />
        <MacroPill label="Calories" value={meal.macros.calories} unit="kcal" tone="rose" />
      </div>

      <form
        onSubmit={handleFeedbackSubmit}
        className="mt-5 rounded-lg border border-slate-800 bg-slate-950 p-3"
      >
        <label className="block">
          <span className="mb-2 flex items-center gap-2 text-sm font-black text-white">
            <MessageSquare className="h-4 w-4 text-emerald-300" aria-hidden />
            Request a change
          </span>
          <textarea
            value={feedback}
            onChange={(event) => setFeedback(event.target.value)}
            className="min-h-20 w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-3 text-sm text-white outline-none placeholder:text-slate-600 focus:border-emerald-400"
            placeholder="Example: I don't like oats, can we replace them?"
          />
        </label>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          {message ? <p className="text-sm font-semibold text-slate-400">{message}</p> : <span />}
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-md border border-slate-700 px-3 py-2 text-sm font-bold text-slate-200 transition hover:border-emerald-400/60 hover:bg-emerald-400/10 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Send className="h-4 w-4" aria-hidden />
            {submitting ? "Sending" : "Send Feedback"}
          </button>
        </div>
      </form>

      {feedbackItems.length > 0 ? (
        <div className="mt-4 rounded-lg border border-slate-800 bg-slate-950 p-3">
          <p className="mb-2 text-xs font-black uppercase tracking-[0.16em] text-emerald-300">
            Feedback history
          </p>
          <div className="space-y-2">
            {feedbackItems.slice(0, 2).map((item) => (
              <article
                key={item.id}
                className="rounded-md border border-slate-800 bg-slate-900/70 px-3 py-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-200">{item.message}</p>
                  <span
                    className={`rounded-md border px-2 py-1 text-[11px] font-black uppercase tracking-[0.12em] ${feedbackStatusTone(
                      item.status
                    )}`}
                  >
                    {feedbackStatusLabel(item.status)}
                  </span>
                </div>
                {item.coachComment ? (
                  <div className="mt-2 rounded-md border border-cyan-400/20 bg-cyan-400/10 px-3 py-2">
                    <p className="text-[11px] font-black uppercase tracking-[0.14em] text-cyan-200">
                      Coach reply
                    </p>
                    <p className="mt-1 text-sm leading-6 text-slate-100">{item.coachComment}</p>
                  </div>
                ) : null}
              </article>
            ))}
          </div>
        </div>
      ) : null}
    </article>
  );
}

function MacroPill({
  label,
  value,
  unit,
  tone
}: {
  label: string;
  value: number;
  unit: string;
  tone: "emerald" | "cyan" | "amber" | "rose";
}) {
  const tones = {
    emerald: "border-emerald-400/30 bg-emerald-400/10 text-emerald-200",
    cyan: "border-cyan-400/30 bg-cyan-400/10 text-cyan-200",
    amber: "border-amber-400/30 bg-amber-400/10 text-amber-200",
    rose: "border-rose-400/30 bg-rose-400/10 text-rose-200"
  };

  return (
    <div className={`rounded-md border px-3 py-3 ${tones[tone]}`}>
      <p className="text-xs font-black uppercase tracking-[0.14em] opacity-80">{label}</p>
      <p className="mt-1 text-lg font-black text-white">
        {Math.round(value)}
        <span className="ml-1 text-xs font-bold text-slate-400">{unit}</span>
      </p>
    </div>
  );
}

function DashboardView({
  totals,
  mealCount,
  setActiveView
}: {
  totals: MacroSet;
  mealCount: number;
  setActiveView: (view: ClientView) => void;
}) {
  return (
    <div className="space-y-6">
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {macroCards.map((card) => (
          <MacroProgressCard
            key={card.key}
            label={card.label}
            value={totals[card.key]}
            unit={card.unit}
            target={card.target}
            icon={card.icon}
            classes={card.classes}
          />
        ))}
      </section>

      <section className="rounded-lg border border-slate-800 bg-slate-900/70 p-5 shadow-glow">
        <p className="text-sm font-semibold uppercase tracking-[0.22em] text-emerald-300">
          Today
        </p>
        <h2 className="mt-2 text-2xl font-black text-white">
          {mealCount} meals in your current plan
        </h2>
        <p className="mt-2 text-sm leading-6 text-slate-400">
          Your dashboard stays empty until your coach sends an intake form and assigns a plan.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveView("meals")}
            className="inline-flex min-h-10 items-center gap-2 rounded-md border border-slate-700 px-3 py-2 text-sm font-bold text-slate-200 transition hover:border-emerald-400/60 hover:bg-emerald-400/10"
          >
            <Utensils className="h-4 w-4" aria-hidden />
            View Meals
          </button>
        </div>
      </section>
    </div>
  );
}

function MealsView({
  meals,
  loading,
  error,
  profileName,
  profileEmail,
  profileUid,
  feedback,
  onRefresh
}: {
  meals: Meal[];
  loading: boolean;
  error: string | null;
  profileName: string;
  profileEmail: string;
  profileUid: string;
  feedback: MealChangeFeedback[];
  onRefresh: () => void;
}) {
  return (
    <section className="rounded-lg border border-slate-800 bg-slate-900/40 p-4 sm:p-5">
      <div className="mb-5 flex flex-col gap-2 border-b border-slate-800 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.22em] text-emerald-300">
            Meals
          </p>
          <h2 className="mt-1 text-2xl font-black text-white">Read-only meal plan</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-semibold text-slate-400">{meals.length} current meals</p>
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex min-h-10 items-center gap-2 rounded-md border border-slate-700 px-3 py-2 text-sm font-bold text-slate-200 transition hover:border-cyan-400/60 hover:bg-cyan-400/10"
          >
            <RefreshCw className="h-4 w-4" aria-hidden />
            Refresh meals
          </button>
        </div>
      </div>

      {error ? (
        <p className="rounded-md border border-rose-400/30 bg-rose-400/10 px-3 py-2 text-sm text-rose-200">
          {error}
        </p>
      ) : null}

      {loading ? (
        <div className="rounded-lg border border-slate-800 bg-slate-950 p-5 text-sm text-slate-400">
          Loading meals
        </div>
      ) : null}

      {!loading && meals.length === 0 ? (
        <div className="rounded-lg border border-slate-800 bg-slate-950 p-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-lg bg-emerald-400/10 text-emerald-300">
            <Utensils className="h-6 w-6" aria-hidden />
          </div>
          <h3 className="text-xl font-black text-white">No meal plan assigned yet</h3>
          <p className="mt-2 text-sm leading-6 text-slate-400">
            New meals from your coach will appear here instantly.
          </p>
        </div>
      ) : null}

      <div className="space-y-4">
        {meals.map((meal, index) => (
          <MealCard
            key={meal.id}
            meal={meal}
            index={index}
            userId={profileUid}
            userName={profileName}
            userEmail={profileEmail}
            feedbackItems={feedback.filter((item) => feedbackMatchesAssignedMeal(item, meal))}
          />
        ))}
      </div>
    </section>
  );
}

function FeedbackHistoryView({
  feedback,
  loading,
  error
}: {
  feedback: MealChangeFeedback[];
  loading: boolean;
  error: string | null;
}) {
  return (
    <section className="rounded-lg border border-slate-800 bg-slate-900/40 p-4 sm:p-5">
      <div className="mb-5 flex flex-col gap-2 border-b border-slate-800 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.22em] text-emerald-300">
            Feedback
          </p>
          <h2 className="mt-1 text-2xl font-black text-white">Your change requests</h2>
        </div>
        <p className="text-sm font-semibold text-slate-400">{feedback.length} requests</p>
      </div>

      {error ? (
        <p className="rounded-md border border-rose-400/30 bg-rose-400/10 px-3 py-2 text-sm text-rose-200">
          {error}
        </p>
      ) : null}

      {loading ? (
        <div className="rounded-lg border border-slate-800 bg-slate-950 p-5 text-sm text-slate-400">
          Loading feedback history
        </div>
      ) : null}

      {!loading && feedback.length === 0 ? (
        <div className="rounded-lg border border-slate-800 bg-slate-950 p-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-lg bg-emerald-400/10 text-emerald-300">
            <MessageSquare className="h-6 w-6" aria-hidden />
          </div>
          <h3 className="text-xl font-black text-white">No feedback requests yet</h3>
          <p className="mt-2 text-sm leading-6 text-slate-400">
            When you ask your coach to change a meal, the status will appear here.
          </p>
        </div>
      ) : null}

      <div className="space-y-3">
        {feedback.map((item) => (
          <article
            key={item.id}
            className="rounded-lg border border-slate-800 bg-slate-950 p-4"
          >
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h3 className="font-black text-white">{item.mealTitle}</h3>
                <p className="text-xs text-slate-500">
                  {item.planTitle || "Meal plan"} request
                </p>
              </div>
              <span
                className={`w-fit rounded-md border px-2 py-1 text-[11px] font-black uppercase tracking-[0.12em] ${feedbackStatusTone(
                  item.status
                )}`}
              >
                {feedbackStatusLabel(item.status)}
              </span>
            </div>
            <p className="mt-3 rounded-md border border-slate-800 bg-slate-900/70 px-3 py-2 text-sm leading-6 text-slate-300">
              {item.message}
            </p>
            {item.coachComment ? (
              <div className="mt-3 rounded-lg border border-cyan-400/20 bg-cyan-400/10 px-3 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-black uppercase tracking-[0.14em] text-cyan-200">
                    Coach reply
                  </p>
                  <p className="text-xs font-semibold text-slate-400">
                    {item.coachCommentBy || "Coach"} - {formatTime(item.coachCommentAtMs)}
                  </p>
                </div>
                <p className="mt-2 text-sm leading-6 text-slate-100">{item.coachComment}</p>
              </div>
            ) : null}
          </article>
        ))}
      </div>
    </section>
  );
}

function ProfileView({
  profileInfo,
  setProfileInfo,
  onSave
}: {
  profileInfo: ClientProfileInfo;
  setProfileInfo: (profile: ClientProfileInfo) => void;
  onSave: () => Promise<void>;
}) {
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function updateProfile(key: keyof ClientProfileInfo, value: string) {
    setProfileInfo({
      ...profileInfo,
      [key]: value
    });
  }

  return (
    <section className="rounded-lg border border-slate-800 bg-slate-900/70 p-4 shadow-glow sm:p-5">
      <div className="mb-5 border-b border-slate-800 pb-4">
        <p className="text-sm font-semibold uppercase tracking-[0.22em] text-emerald-300">
          Profile
        </p>
        <h2 className="mt-1 text-2xl font-black text-white">Your details</h2>
        <p className="mt-2 text-sm leading-6 text-slate-400">
          These details help prefill coach intake forms.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <TextInput
          label="Name"
          value={profileInfo.name}
          onChange={(value) => updateProfile("name", value)}
          placeholder="Your name"
        />
        <TextInput
          label="Assigned coach"
          value={profileInfo.assignedCoach}
          onChange={(value) => updateProfile("assignedCoach", value)}
          placeholder="coach@email.com"
          type="email"
        />
        <TextInput
          label="Weight"
          value={profileInfo.weight}
          onChange={(value) => updateProfile("weight", value)}
          placeholder="82kg"
        />
        <TextInput
          label="Height"
          value={profileInfo.height}
          onChange={(value) => updateProfile("height", value)}
          placeholder="178cm"
        />
        <TextInput
          label="Age"
          value={profileInfo.age}
          onChange={(value) => updateProfile("age", value)}
          placeholder="24"
        />
      </div>

      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {message ? <p className="text-sm font-semibold text-slate-400">{message}</p> : <span />}
        <button
          type="button"
          disabled={saving}
          onClick={async () => {
            setSaving(true);
            setMessage(null);

            try {
              await onSave();
              setMessage("Profile saved securely.");
            } catch (caughtError) {
              setMessage(caughtError instanceof Error ? caughtError.message : "Could not save profile.");
            } finally {
              setSaving(false);
            }
          }}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-emerald-500 px-4 py-2 text-sm font-black text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {saving ? "Saving" : "Save Profile"}
        </button>
      </div>
    </section>
  );
}

function CoachIntakePanel({
  profileUid,
  profileEmail,
  profileInfo,
  pendingConnections,
  connectionsLoading,
  onComplete
}: {
  profileUid: string;
  profileEmail: string;
  profileInfo: ClientProfileInfo;
  pendingConnections: CoachClientRequest[];
  connectionsLoading: boolean;
  onComplete: (coachEmail: string) => Promise<void>;
}) {
  const [connectionMessage, setConnectionMessage] = useState<string | null>(null);
  const [decliningId, setDecliningId] = useState<string | null>(null);

  async function declineConnection(requestId: string) {
    setConnectionMessage(null);
    setDecliningId(requestId);

    try {
      await respondToCoachClientRequest(requestId, "declined");
      setConnectionMessage("Intake request declined.");
    } catch (caughtError) {
      setConnectionMessage(
        caughtError instanceof Error ? caughtError.message : "Could not decline intake request."
      );
    } finally {
      setDecliningId(null);
    }
  }

  return (
    <section className="rounded-lg border border-slate-800 bg-slate-900/70 p-4 shadow-glow sm:p-5">
      <div className="mb-5 flex items-start gap-3 border-b border-slate-800 pb-4">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-emerald-400/10 text-emerald-300">
          <ClipboardList className="h-5 w-5" aria-hidden />
        </div>
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.22em] text-emerald-300">
            Coach Intake
          </p>
          <h2 className="mt-1 text-2xl font-black text-white">Complete your intake details</h2>
          <p className="mt-2 text-sm leading-6 text-slate-400">
            Your coach sent this form. Submit it so they can build your meal plan.
          </p>
        </div>
      </div>

      {connectionsLoading ? <p className="text-sm text-slate-400">Checking intake requests</p> : null}
      {!connectionsLoading && pendingConnections.length === 0 ? (
        <p className="rounded-md border border-slate-800 bg-slate-950 px-3 py-3 text-sm text-slate-400">
          No intake form from a coach yet.
        </p>
      ) : null}

      <div className="space-y-4">
        {pendingConnections.map((connection) => (
          <article key={connection.id} className="rounded-lg border border-slate-800 bg-slate-950 p-4">
            <div className="mb-4 flex flex-col gap-3 border-b border-slate-800 pb-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h3 className="font-black text-white">{connection.coachName}</h3>
                <p className="text-sm text-slate-500">{connection.coachEmail}</p>
              </div>
              <button
                type="button"
                onClick={() => declineConnection(connection.id)}
                disabled={decliningId === connection.id}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-md border border-rose-400/30 px-3 py-2 text-sm font-bold text-rose-200 transition hover:bg-rose-400/10 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <XCircle className="h-4 w-4" aria-hidden />
                {decliningId === connection.id ? "Declining" : "Decline"}
              </button>
            </div>
            <IntakeDetailsForm
              userId={profileUid}
              userEmail={profileEmail}
              profileInfo={profileInfo}
              connection={connection}
              onComplete={onComplete}
            />
          </article>
        ))}
      </div>

      {connectionMessage ? (
        <p className="mt-3 rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-300">
          {connectionMessage}
        </p>
      ) : null}
    </section>
  );
}

function CoachStatusPanel({
  acceptedConnections,
  mealsCount
}: {
  acceptedConnections: CoachClientRequest[];
  mealsCount: number;
}) {
  if (acceptedConnections.length === 0 || mealsCount > 0) {
    return null;
  }

  return (
    <section className="rounded-lg border border-slate-800 bg-slate-900/70 p-4 shadow-glow sm:p-5">
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-emerald-400/10 text-emerald-300">
          <CheckCircle2 className="h-5 w-5" aria-hidden />
        </div>
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.22em] text-emerald-300">
            Intake Submitted
          </p>
          <h2 className="mt-1 text-2xl font-black text-white">Your coach is building the plan</h2>
          <p className="mt-2 text-sm leading-6 text-slate-400">
            The meal plan will appear in the Meals tab as soon as your coach assigns it.
          </p>
          <div className="mt-3 space-y-2">
            {acceptedConnections.map((connection) => (
            <article
              key={connection.id}
              className="rounded-md border border-slate-800 bg-slate-950 px-3 py-2"
            >
              <p className="text-sm font-bold text-slate-200">{connection.coachName}</p>
              <p className="text-xs text-slate-500">{connection.coachEmail}</p>
            </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function BottomNavigation({
  activeView,
  setActiveView
}: {
  activeView: ClientView;
  setActiveView: (view: ClientView) => void;
}) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-800 bg-slate-950/95 px-3 py-2 backdrop-blur">
      <div className="mx-auto grid max-w-lg grid-cols-4 gap-2">
        {bottomNavItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.key;

          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setActiveView(item.key)}
              className={`inline-flex min-h-14 flex-col items-center justify-center gap-1 rounded-md px-2 py-2 text-xs font-black transition ${
                isActive
                  ? "bg-emerald-500 text-slate-950"
                  : "text-slate-400 hover:bg-emerald-400/10 hover:text-emerald-300"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden />
              {item.label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

export function ClientDashboard() {
  const { profile } = useAuth();
  const { meals, loading, error, refreshMeals } = useMealsForUser(profile?.uid);
  const { connections, loading: connectionsLoading } = useCoachClientRequestsForClient(
    profile?.email
  );
  const {
    feedback,
    loading: feedbackLoading,
    error: feedbackError
  } = useMealChangeFeedbackForClient(profile?.email);
  const [activeView, setActiveView] = useState<ClientView>("dashboard");
  const [profileInfo, setProfileInfo] = useState<ClientProfileInfo>(() =>
    defaultProfileInfo(profile?.name)
  );

  const currentMeals = meals;
  const totals = useMemo(() => sumMacros(currentMeals), [currentMeals]);
  const pendingConnections = useMemo(
    () => connections.filter((connection) => connection.status === "pending"),
    [connections]
  );
  const acceptedConnections = useMemo(
    () => connections.filter((connection) => connection.status === "accepted"),
    [connections]
  );

  useEffect(() => {
    if (!profile) {
      return;
    }

    const currentProfile = profile;
    let mounted = true;

    async function loadProfile() {
      try {
        const response = await getClientProfile();

        if (!mounted) {
          return;
        }

        if (response.profile) {
          setProfileInfo(response.profile);
          window.localStorage.removeItem(profileStorageKey(currentProfile.uid));
          return;
        }

        const storedProfile = window.localStorage.getItem(profileStorageKey(currentProfile.uid));

        if (storedProfile) {
          const parsed = JSON.parse(storedProfile) as Partial<ClientProfileInfo>;
          const migratedProfile = {
            ...defaultProfileInfo(currentProfile.name),
            ...parsed,
            assignedCoach: ""
          };
          const saved = await saveClientProfile(migratedProfile);

          if (mounted) {
            setProfileInfo(saved.profile);
            window.localStorage.removeItem(profileStorageKey(currentProfile.uid));
          }
          return;
        }

        setProfileInfo(defaultProfileInfo(currentProfile.name));
      } catch {
        if (mounted) {
          setProfileInfo(defaultProfileInfo(currentProfile.name));
        }
      }
    }

    void loadProfile();

    return () => {
      mounted = false;
    };
  }, [profile]);

  async function saveProfile() {
    if (!profile) {
      return;
    }

    const response = await saveClientProfile(profileInfo);
    setProfileInfo(response.profile);
    window.localStorage.removeItem(profileStorageKey(profile.uid));
  }

  async function completeCoachIntake(coachEmail: string) {
    const nextProfileInfo = {
      ...profileInfo,
      assignedCoach: coachEmail
    };
    const response = await saveClientProfile(nextProfileInfo);
    setProfileInfo(response.profile);

    if (profile) {
      window.localStorage.removeItem(profileStorageKey(profile.uid));
    }
  }

  return (
    <AppShell eyebrow="Athlete Dashboard" title={`Today's plan for ${profileInfo.name || "you"}`}>
      <div className="pb-24">
        {activeView === "dashboard" ? (
          <div className="space-y-6">
            {connectionsLoading || pendingConnections.length > 0 ? (
              <CoachIntakePanel
                profileUid={profile?.uid ?? ""}
                profileEmail={profile?.email ?? ""}
                profileInfo={profileInfo}
                pendingConnections={pendingConnections}
                connectionsLoading={connectionsLoading}
                onComplete={completeCoachIntake}
              />
            ) : null}
            <CoachStatusPanel
              acceptedConnections={acceptedConnections}
              mealsCount={currentMeals.length}
            />
            <DashboardView
              totals={totals}
              mealCount={currentMeals.length}
              setActiveView={setActiveView}
            />
          </div>
        ) : null}

        {activeView === "meals" ? (
          <MealsView
            meals={currentMeals}
            loading={loading}
            error={error}
            profileName={profileInfo.name || profile?.name || "Client"}
            profileEmail={profile?.email ?? ""}
            profileUid={profile?.uid ?? ""}
            feedback={feedback}
            onRefresh={refreshMeals}
          />
        ) : null}

        {activeView === "feedback" ? (
          <FeedbackHistoryView
            feedback={feedback}
            loading={feedbackLoading}
            error={feedbackError}
          />
        ) : null}

        {activeView === "profile" ? (
          <ProfileView
            profileInfo={profileInfo}
            setProfileInfo={setProfileInfo}
            onSave={saveProfile}
          />
        ) : null}

      </div>

      <BottomNavigation activeView={activeView} setActiveView={setActiveView} />
    </AppShell>
  );
}
