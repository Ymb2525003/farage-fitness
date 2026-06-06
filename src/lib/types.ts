export type UserRole = "admin" | "client";
export type UserStatus = "pending" | "active" | "inactive" | "disabled";

export interface AppUser {
  uid: string;
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  subscriptionStartsAt?: string;
  subscriptionEndsAt?: string;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export interface ClientProfile {
  name: string;
  weight: string;
  height: string;
  age: string;
  assignedCoach: string;
}

export interface Ingredient {
  name: string;
  quantity: string;
  macros?: MacroSet;
}

export interface MacroSet {
  protein: number;
  carbs: number;
  fats: number;
  calories: number;
}

export interface Meal {
  id: string;
  sourceMealId?: string;
  userId: string;
  coachEmail?: string;
  planId?: string;
  planTitle?: string;
  title: string;
  ingredients: Ingredient[];
  macros: MacroSet;
  assignedDate: string;
  createdAtMs?: number;
}

export interface MealDraft {
  userId: string;
  coachEmail?: string;
  planId?: string;
  planTitle?: string;
  title: string;
  ingredients: Ingredient[];
  macros: MacroSet;
}

export interface PlannedMealIngredient extends Ingredient {
  macros: MacroSet;
}

export interface PlannedMeal {
  id: string;
  title: string;
  ingredients: PlannedMealIngredient[];
  macros: MacroSet;
}

export interface MealPlan {
  id: string;
  userId: string;
  coachEmail: string;
  title: string;
  meals: PlannedMeal[];
  totals: MacroSet;
  assignedDate: string;
  deadline: string;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export interface MealPlanDraft {
  userId: string;
  coachEmail: string;
  title: string;
  meals: PlannedMeal[];
  totals: MacroSet;
  deadline: string;
}

export type MealPlanRequestStatus = "new" | "reviewed" | "closed";
export type MealChangeFeedbackStatus = "new" | "reviewed" | "done" | "rejected" | "closed";

export interface MealPlanRequestAnswers {
  goal: string;
  weight: string;
  height: string;
  age: string;
  activityLevel: string;
  appetite: string;
  mealsPerDay: string;
  availableFoodsBudget: string;
  allergiesDigestion: string;
  currentCalories: string;
  currentProtein: string;
  mealTimingSchedule: string;
  foodPreferences: string;
}

export interface MealPlanRequest {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  coachEmail: string;
  answers: MealPlanRequestAnswers;
  status: MealPlanRequestStatus;
  createdAtMs?: number;
}

export interface MealPlanRequestDraft {
  userId: string;
  userName: string;
  userEmail: string;
  coachEmail: string;
  answers: MealPlanRequestAnswers;
}

export interface MealChangeFeedback {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  coachEmail: string;
  planId?: string;
  mealId: string;
  mealKey?: string;
  mealTitle: string;
  planTitle?: string;
  message: string;
  coachComment?: string;
  coachCommentBy?: string;
  coachCommentAtMs?: number;
  status: MealChangeFeedbackStatus;
  createdAtMs?: number;
}

export interface MealChangeFeedbackDraft {
  userId: string;
  userName: string;
  userEmail: string;
  coachEmail: string;
  planId?: string;
  mealId: string;
  mealTitle: string;
  planTitle?: string;
  message: string;
}

export type CoachClientRequestStatus = "pending" | "accepted" | "declined";

export interface CoachClientRequest {
  id: string;
  coachEmail: string;
  coachName: string;
  clientEmail: string;
  status: CoachClientRequestStatus;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export interface CoachClientRequestDraft {
  coachEmail: string;
  coachName: string;
  clientEmail: string;
}
