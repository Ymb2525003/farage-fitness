import type {
  AppUser,
  ClientProfile,
  CoachClientRequest,
  Meal,
  MealChangeFeedback,
  MealPlan,
  MealPlanRequest,
  PlannedMeal,
  UserRole,
  UserStatus
} from "@/lib/types";

function millis(value: unknown): number | undefined {
  if (!value) {
    return undefined;
  }

  if (typeof value === "number") {
    return value;
  }

  if (value instanceof Date) {
    return value.getTime();
  }

  if (typeof value === "object" && value !== null) {
    const possible = value as { toMillis?: () => number; seconds?: number };

    if (typeof possible.toMillis === "function") {
      return possible.toMillis();
    }

    if (typeof possible.seconds === "number") {
      return possible.seconds * 1000;
    }
  }

  return undefined;
}

function role(value: unknown): UserRole {
  return value === "admin" ? "admin" : "client";
}

function status(value: unknown): UserStatus {
  return value === "active" ||
    value === "inactive" ||
    value === "disabled" ||
    value === "pending"
    ? value
    : "pending";
}

function macroSet(value: unknown) {
  const macros = value as Partial<Meal["macros"]> | undefined;

  return {
    protein: Number(macros?.protein ?? 0),
    carbs: Number(macros?.carbs ?? 0),
    fats: Number(macros?.fats ?? 0),
    calories: Number(macros?.calories ?? 0)
  };
}

function plannedMeal(value: unknown): PlannedMeal {
  const meal = value as Partial<PlannedMeal>;

  return {
    id: String(meal.id ?? ""),
    title: String(meal.title ?? "Untitled meal"),
    ingredients: Array.isArray(meal.ingredients)
      ? meal.ingredients.map((ingredient) => {
          const entry = ingredient as Partial<PlannedMeal["ingredients"][number]>;

          return {
            name: String(entry.name ?? ""),
            quantity: String(entry.quantity ?? ""),
            macros: macroSet(entry.macros)
          };
        })
      : [],
    macros: macroSet(meal.macros)
  };
}

export function serializeUser(document: Record<string, unknown>): AppUser {
  return {
    uid: String(document.uid ?? document._id ?? ""),
    name: String(document.name ?? "Athlete"),
    email: String(document.email ?? "").toLowerCase(),
    role: role(document.role),
    status: status(document.status),
    subscriptionStartsAt: document.subscriptionStartsAt
      ? String(document.subscriptionStartsAt)
      : undefined,
    subscriptionEndsAt: document.subscriptionEndsAt
      ? String(document.subscriptionEndsAt)
      : undefined,
    createdAtMs: millis(document.createdAt),
    updatedAtMs: millis(document.updatedAt)
  };
}

export function serializeClientProfile(
  value: unknown,
  fallbackName = ""
): ClientProfile | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const profile = value as Partial<ClientProfile>;

  return {
    name: String(profile.name ?? fallbackName),
    weight: String(profile.weight ?? ""),
    height: String(profile.height ?? ""),
    age: String(profile.age ?? ""),
    assignedCoach: String(profile.assignedCoach ?? "").toLowerCase()
  };
}

export function serializeMeal(document: Record<string, unknown>): Meal {
  return {
    id: String(document.id ?? document._id ?? ""),
    sourceMealId: document.sourceMealId ? String(document.sourceMealId) : undefined,
    userId: String(document.userId ?? ""),
    coachEmail: document.coachEmail ? String(document.coachEmail).toLowerCase() : undefined,
    planId: document.planId ? String(document.planId) : undefined,
    planTitle: document.planTitle ? String(document.planTitle) : undefined,
    title: String(document.title ?? "Untitled meal"),
    ingredients: Array.isArray(document.ingredients)
      ? document.ingredients.map((ingredient) => {
          const entry = ingredient as Partial<Meal["ingredients"][number]>;

          return {
            name: String(entry.name ?? ""),
            quantity: String(entry.quantity ?? ""),
            macros: entry.macros ? macroSet(entry.macros) : undefined
          };
        })
      : [],
    macros: macroSet(document.macros),
    assignedDate: String(document.assignedDate ?? ""),
    createdAtMs: millis(document.createdAt)
  };
}

export function serializeMealPlan(document: Record<string, unknown>): MealPlan {
  return {
    id: String(document.id ?? document._id ?? ""),
    userId: String(document.userId ?? ""),
    coachEmail: String(document.coachEmail ?? "").toLowerCase(),
    title: String(document.title ?? "Untitled plan"),
    meals: Array.isArray(document.meals) ? document.meals.map(plannedMeal) : [],
    totals: macroSet(document.totals),
    assignedDate: String(document.assignedDate ?? ""),
    deadline: String(document.deadline ?? ""),
    createdAtMs: millis(document.createdAt),
    updatedAtMs: millis(document.updatedAt)
  };
}

export function serializeMealPlanRequest(document: Record<string, unknown>): MealPlanRequest {
  const answers = document.answers as Partial<MealPlanRequest["answers"]> | undefined;

  return {
    id: String(document.id ?? document._id ?? ""),
    userId: String(document.userId ?? ""),
    userName: String(document.userName ?? "Client"),
    userEmail: String(document.userEmail ?? "").toLowerCase(),
    coachEmail: String(document.coachEmail ?? "").toLowerCase(),
    answers: {
      goal: String(answers?.goal ?? ""),
      weight: String(answers?.weight ?? ""),
      height: String(answers?.height ?? ""),
      age: String(answers?.age ?? ""),
      activityLevel: String(answers?.activityLevel ?? ""),
      appetite: String(answers?.appetite ?? ""),
      mealsPerDay: String(answers?.mealsPerDay ?? ""),
      availableFoodsBudget: String(answers?.availableFoodsBudget ?? ""),
      allergiesDigestion: String(answers?.allergiesDigestion ?? ""),
      currentCalories: String(answers?.currentCalories ?? ""),
      currentProtein: String(answers?.currentProtein ?? ""),
      mealTimingSchedule: String(answers?.mealTimingSchedule ?? ""),
      foodPreferences: String(answers?.foodPreferences ?? "")
    },
    status:
      document.status === "reviewed" || document.status === "closed" || document.status === "new"
        ? document.status
        : "new",
    createdAtMs: millis(document.createdAt)
  };
}

export function serializeFeedback(document: Record<string, unknown>): MealChangeFeedback {
  return {
    id: String(document.id ?? document._id ?? ""),
    userId: String(document.userId ?? ""),
    userName: String(document.userName ?? "Client"),
    userEmail: String(document.userEmail ?? "").toLowerCase(),
    coachEmail: String(document.coachEmail ?? "").toLowerCase(),
    planId: document.planId ? String(document.planId) : undefined,
    mealId: String(document.mealId ?? ""),
    mealKey: document.mealKey ? String(document.mealKey) : undefined,
    mealTitle: String(document.mealTitle ?? "Meal"),
    planTitle: document.planTitle ? String(document.planTitle) : undefined,
    message: String(document.message ?? ""),
    coachComment: document.coachComment ? String(document.coachComment) : undefined,
    coachCommentBy: document.coachCommentBy ? String(document.coachCommentBy) : undefined,
    coachCommentAtMs: millis(document.coachCommentAt),
    status:
      document.status === "reviewed" ||
      document.status === "done" ||
      document.status === "rejected" ||
      document.status === "closed" ||
      document.status === "new"
        ? document.status
        : "new",
    createdAtMs: millis(document.createdAt)
  };
}

export function serializeCoachClientRequest(
  document: Record<string, unknown>
): CoachClientRequest {
  return {
    id: String(document.id ?? document._id ?? ""),
    coachEmail: String(document.coachEmail ?? "").toLowerCase(),
    coachName: String(document.coachName ?? "Coach"),
    clientEmail: String(document.clientEmail ?? "").toLowerCase(),
    status:
      document.status === "accepted" ||
      document.status === "declined" ||
      document.status === "pending"
        ? document.status
        : "pending",
    createdAtMs: millis(document.createdAt),
    updatedAtMs: millis(document.updatedAt)
  };
}
