import { describe, expect, it } from "vitest";

import { feedbackMatchesAssignedMeal } from "@/lib/mealFeedbackContext";
import type { Meal, MealChangeFeedback } from "@/lib/types";

const meal: Meal = {
  id: "current-meal-document",
  sourceMealId: "stable-meal-key",
  userId: "client-1",
  planId: "plan-1",
  title: "Meal 2",
  ingredients: [],
  macros: { protein: 0, carbs: 0, fats: 0, calories: 0 },
  assignedDate: "2026-06-06"
};

function feedback(patch: Partial<MealChangeFeedback> = {}): MealChangeFeedback {
  return {
    id: "feedback-1",
    userId: "client-1",
    userName: "Client",
    userEmail: "client@example.com",
    coachEmail: "coach@example.com",
    planId: "plan-1",
    mealId: "old-meal-document",
    mealTitle: "Meal 2",
    message: "Please change this meal.",
    status: "done",
    ...patch
  };
}

describe("client meal feedback matching", () => {
  it("keeps legacy feedback attached after the meal document id changes", () => {
    expect(feedbackMatchesAssignedMeal(feedback(), meal)).toBe(true);
  });

  it("matches stable meal keys when a meal title changes", () => {
    expect(
      feedbackMatchesAssignedMeal(
        feedback({ mealKey: "stable-meal-key", mealTitle: "Old meal title" }),
        meal
      )
    ).toBe(true);
  });

  it("does not attach feedback from another plan with the same meal title", () => {
    expect(feedbackMatchesAssignedMeal(feedback({ planId: "plan-2" }), meal)).toBe(false);
  });
});
