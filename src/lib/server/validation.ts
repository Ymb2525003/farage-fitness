import { z } from "zod";

import { todayKey } from "@/lib/date";
import type {
  ClientProfile,
  MacroSet,
  MealChangeFeedbackDraft,
  MealPlanDraft,
  MealPlanRequestDraft,
  PlannedMeal,
  UserStatus
} from "@/lib/types";

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MAX_MACRO_VALUE = 100_000;

const emailSchema = z
  .string()
  .trim()
  .max(254)
  .email("Enter a valid email address.")
  .transform((value) => value.toLowerCase());

const dateKeySchema = z
  .string()
  .regex(DATE_KEY_PATTERN, "Use a date in YYYY-MM-DD format.")
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  }, "Enter a valid calendar date.");

const macroSchema = z.object({
  protein: z.number().finite().min(0).max(MAX_MACRO_VALUE),
  carbs: z.number().finite().min(0).max(MAX_MACRO_VALUE),
  fats: z.number().finite().min(0).max(MAX_MACRO_VALUE),
  calories: z.number().finite().min(0).max(MAX_MACRO_VALUE)
});

const ingredientSchema = z.object({
  name: z.string().trim().min(1, "Every ingredient needs a name.").max(120),
  quantity: z.string().trim().min(1, "Every ingredient needs a quantity.").max(80),
  macros: macroSchema
});

const plannedMealSchema = z.object({
  id: z.string().trim().min(1).max(100),
  title: z.string().trim().min(1, "Every meal needs a title.").max(120),
  ingredients: z.array(ingredientSchema).min(1).max(50),
  macros: macroSchema
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters.").max(80),
  email: emailSchema,
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password is too long.")
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Password is required.").max(128, "Password is too long.")
});

export const forgotPasswordSchema = z.object({
  email: emailSchema
});

export const resetPasswordSchema = z.object({
  email: emailSchema,
  token: z.string().trim().min(32, "Reset link is invalid.").max(256),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password is too long.")
});

export const coachClientRequestSchema = z.object({
  clientEmail: emailSchema,
  coachName: z.string().trim().max(80).optional()
});

export const connectionStatusSchema = z.object({
  status: z.enum(["accepted", "declined"])
});

const answerText = z.string().trim().max(1_000);

export const mealPlanRequestSchema = z.object({
  coachEmail: emailSchema,
  answers: z.object({
    goal: answerText.min(1, "Goal is required."),
    weight: answerText.min(1, "Weight is required."),
    height: answerText.min(1, "Height is required."),
    age: answerText.min(1, "Age is required."),
    activityLevel: answerText.min(1, "Activity level is required."),
    appetite: answerText.min(1, "Appetite is required."),
    mealsPerDay: answerText.min(1, "Meals per day is required."),
    availableFoodsBudget: answerText.min(1, "Available foods and budget are required."),
    allergiesDigestion: answerText.min(1, "Allergy and digestion information is required."),
    currentCalories: answerText.min(1, "Current calorie intake is required."),
    currentProtein: answerText.min(1, "Current protein intake is required."),
    mealTimingSchedule: answerText.min(1, "Meal timing and schedule are required."),
    foodPreferences: answerText.min(1, "Food preferences are required.")
  })
});

export const mealChangeFeedbackSchema = z.object({
  coachEmail: emailSchema,
  planId: z.string().trim().min(1).max(100).optional(),
  mealId: z.string().trim().min(1, "Meal is required.").max(200),
  mealTitle: z.string().trim().min(1, "Meal title is required.").max(120),
  planTitle: z.string().trim().max(120).optional(),
  message: z.string().trim().min(1, "Write what you want changed first.").max(2_000)
});

export const mealPlanStatusSchema = z.object({
  status: z.enum(["new", "reviewed", "closed"])
});

export const feedbackPatchSchema = z
  .object({
    status: z.enum(["new", "reviewed", "done", "rejected", "closed"]).optional(),
    coachComment: z.string().trim().min(1).max(2_000).optional(),
    coachCommentBy: z.string().trim().max(80).optional()
  })
  .refine((value) => value.status !== undefined || value.coachComment !== undefined, {
    message: "Provide a status or coach comment."
  });

export const mealPlanSchema = z.object({
  userId: z.string().trim().min(1, "Client is required.").max(100),
  coachEmail: emailSchema.optional(),
  title: z.string().trim().min(1, "Plan title is required.").max(120),
  meals: z.array(plannedMealSchema).min(1, "Add at least one meal.").max(20),
  totals: macroSchema.optional(),
  deadline: dateKeySchema
});

export const userPatchSchema = z
  .object({
    status: z.enum(["pending", "active", "inactive", "disabled"]).optional(),
    subscriptionStartsAt: dateKeySchema.optional(),
    subscriptionEndsAt: dateKeySchema.optional()
  })
  .refine(
    (value) =>
      value.status !== undefined ||
      value.subscriptionStartsAt !== undefined ||
      value.subscriptionEndsAt !== undefined,
    { message: "No user changes were provided." }
  )
  .refine(
    (value) =>
      !value.subscriptionStartsAt ||
      !value.subscriptionEndsAt ||
      value.subscriptionStartsAt <= value.subscriptionEndsAt,
    { message: "Subscription end date must be on or after its start date." }
  );

export const subscriptionSweepSchema = z.object({
  currentDate: dateKeySchema
});

export const clientProfileSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters.").max(80),
  weight: z.string().trim().max(40),
  height: z.string().trim().max(40),
  age: z.string().trim().max(20),
  assignedCoach: z.union([emailSchema, z.literal("")])
});

export function parseWithSchema<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);

  if (!result.success) {
    const issue = result.error.issues[0];
    throw Object.assign(new Error(issue?.message ?? "Invalid request data."), { status: 400 });
  }

  return result.data;
}

function addMacros(values: MacroSet[]): MacroSet {
  return values.reduce(
    (total, macros) => ({
      protein: total.protein + macros.protein,
      carbs: total.carbs + macros.carbs,
      fats: total.fats + macros.fats,
      calories: total.calories + macros.calories
    }),
    { protein: 0, carbs: 0, fats: 0, calories: 0 }
  );
}

export function normalizeMealPlan(value: unknown): MealPlanDraft {
  const parsed = parseWithSchema(mealPlanSchema, value);

  if (parsed.deadline < todayKey()) {
    throw Object.assign(new Error("Plan deadline cannot be in the past."), { status: 400 });
  }

  const meals: PlannedMeal[] = parsed.meals.map((meal) => {
    const ingredients = meal.ingredients.map((ingredient) => ({
      ...ingredient,
      macros: { ...ingredient.macros }
    }));

    return {
      id: meal.id,
      title: meal.title,
      ingredients,
      macros: addMacros(ingredients.map((ingredient) => ingredient.macros))
    };
  });

  return {
    userId: parsed.userId,
    coachEmail: parsed.coachEmail ?? "",
    title: parsed.title,
    meals,
    totals: addMacros(meals.map((meal) => meal.macros)),
    deadline: parsed.deadline
  };
}

export function normalizeMealPlanRequest(value: unknown): MealPlanRequestDraft {
  const parsed = parseWithSchema(mealPlanRequestSchema, value);

  return {
    userId: "",
    userName: "",
    userEmail: "",
    coachEmail: parsed.coachEmail,
    answers: parsed.answers
  };
}

export function normalizeMealFeedback(value: unknown): MealChangeFeedbackDraft {
  const parsed = parseWithSchema(mealChangeFeedbackSchema, value);

  return {
    userId: "",
    userName: "",
    userEmail: "",
    ...parsed
  };
}

export function normalizeClientProfile(value: unknown): ClientProfile {
  return parseWithSchema(clientProfileSchema, value);
}

export function normalizeUserPatch(value: unknown): {
  status?: UserStatus;
  subscriptionStartsAt?: string;
  subscriptionEndsAt?: string;
} {
  return parseWithSchema(userPatchSchema, value);
}

export function isDateKey(value: string) {
  return dateKeySchema.safeParse(value).success;
}
