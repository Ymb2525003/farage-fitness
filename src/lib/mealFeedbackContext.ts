import type { Meal, MealChangeFeedback, MealPlan, PlannedMeal } from "@/lib/types";

export interface MealFeedbackContext {
  plan?: MealPlan;
  meal?: PlannedMeal;
  mealIndex?: number;
}

function normalizeText(value?: string) {
  return value?.trim().toLowerCase() ?? "";
}

function isMealPlan(plan: MealPlan | undefined): plan is MealPlan {
  return Boolean(plan);
}

export function mealMatchesFeedback(
  feedback: Pick<MealChangeFeedback, "mealId" | "mealKey" | "mealTitle">,
  plan: Pick<MealPlan, "id">,
  meal: Pick<PlannedMeal, "id" | "title">,
  mealIndex: number
) {
  const possibleMealIds = new Set([
    meal.id,
    `${plan.id}-${meal.id}`,
    `${plan.id}-${mealIndex}`
  ]);
  const feedbackMealTitle = normalizeText(feedback.mealTitle);

  return (
    Boolean(feedback.mealKey && feedback.mealKey === meal.id) ||
    possibleMealIds.has(feedback.mealId) ||
    Boolean(feedbackMealTitle && normalizeText(meal.title) === feedbackMealTitle)
  );
}

export function feedbackMatchesAssignedMeal(
  feedback: MealChangeFeedback,
  meal: Pick<Meal, "id" | "sourceMealId" | "planId" | "title">
) {
  if (feedback.planId && meal.planId && feedback.planId !== meal.planId) {
    return false;
  }

  return (
    feedback.mealId === meal.id ||
    Boolean(feedback.mealKey && feedback.mealKey === meal.sourceMealId) ||
    Boolean(
      feedback.planId &&
        meal.planId &&
        feedback.planId === meal.planId &&
        normalizeText(feedback.mealTitle) === normalizeText(meal.title)
    )
  );
}

export function findMealFeedbackContext(
  feedback: MealChangeFeedback,
  plans: MealPlan[]
): MealFeedbackContext {
  const clientPlans = plans.filter((plan) => plan.userId === feedback.userId);
  const exactPlan = feedback.planId
    ? clientPlans.find((plan) => plan.id === feedback.planId)
    : undefined;
  const titledPlan = feedback.planTitle
    ? clientPlans.find((plan) => normalizeText(plan.title) === normalizeText(feedback.planTitle))
    : undefined;
  const orderedPlans = Array.from(new Set([exactPlan, titledPlan, ...clientPlans].filter(isMealPlan)));

  for (const plan of orderedPlans) {
    const mealIndex = plan.meals.findIndex((meal, index) =>
      mealMatchesFeedback(feedback, plan, meal, index)
    );

    if (mealIndex >= 0) {
      return {
        plan,
        meal: plan.meals[mealIndex],
        mealIndex
      };
    }
  }

  return {
    plan: exactPlan ?? titledPlan ?? clientPlans[0]
  };
}
