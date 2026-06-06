import { describe, expect, it } from "vitest";

import { addDaysKey } from "@/lib/date";
import {
  clientProfileSchema,
  isDateKey,
  normalizeMealPlan,
  normalizeMealPlanRequest,
  parseWithSchema,
  registerSchema,
  resetPasswordSchema
} from "@/lib/server/validation";

describe("server validation", () => {
  it("normalizes emails and accepts secure registration data", () => {
    const result = parseWithSchema(registerSchema, {
      name: "Coach Test",
      email: " Coach@Example.com ",
      password: "strong-pass"
    });

    expect(result.email).toBe("coach@example.com");
  });

  it("rejects short registration passwords", () => {
    expect(() =>
      parseWithSchema(registerSchema, {
        name: "Coach Test",
        email: "coach@example.com",
        password: "short"
      })
    ).toThrow("Password must be at least 8 characters.");
  });

  it("recalculates meal and plan totals instead of trusting the client", () => {
    const result = normalizeMealPlan({
      userId: "client-1",
      coachEmail: "coach@example.com",
      title: "Strength plan",
      deadline: addDaysKey(30),
      totals: { protein: 999, carbs: 999, fats: 999, calories: 999 },
      meals: [
        {
          id: "meal-1",
          title: "Breakfast",
          macros: { protein: 999, carbs: 999, fats: 999, calories: 999 },
          ingredients: [
            {
              name: "Eggs",
              quantity: "3",
              macros: { protein: 18, carbs: 1, fats: 15, calories: 210 }
            },
            {
              name: "Toast",
              quantity: "2 slices",
              macros: { protein: 6, carbs: 30, fats: 2, calories: 160 }
            }
          ]
        }
      ]
    });

    expect(result.meals[0].macros).toEqual({
      protein: 24,
      carbs: 31,
      fats: 17,
      calories: 370
    });
    expect(result.totals).toEqual(result.meals[0].macros);
  });

  it("rejects malformed and impossible date keys", () => {
    expect(isDateKey("2026-02-29")).toBe(false);
    expect(isDateKey("06/06/2026")).toBe(false);
    expect(isDateKey("2026-06-06")).toBe(true);
  });

  it("requires assigned coaches to be valid emails when present", () => {
    expect(
      clientProfileSchema.safeParse({
        name: "Client Test",
        weight: "80kg",
        height: "180cm",
        age: "25",
        assignedCoach: "not-an-email"
      }).success
    ).toBe(false);
  });

  it("requires every intake answer", () => {
    expect(() =>
      normalizeMealPlanRequest({
        coachEmail: "coach@example.com",
        answers: {
          goal: "Bulking",
          weight: "80kg",
          height: "180cm",
          age: "25",
          activityLevel: "",
          appetite: "Normal",
          mealsPerDay: "4",
          availableFoodsBudget: "Standard groceries",
          allergiesDigestion: "None",
          currentCalories: "2400",
          currentProtein: "130g",
          mealTimingSchedule: "Train at 6pm",
          foodPreferences: "Rice and chicken"
        }
      })
    ).toThrow("Activity level is required.");
  });

  it("normalizes and validates password reset requests", () => {
    expect(
      parseWithSchema(resetPasswordSchema, {
        email: " CLIENT@EXAMPLE.COM ",
        token: "a".repeat(64),
        password: "new-password"
      })
    ).toEqual({
      email: "client@example.com",
      token: "a".repeat(64),
      password: "new-password"
    });
  });
});
