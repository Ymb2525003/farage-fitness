import { errorResponse, json } from "@/lib/server/api";
import { requireClientForCoach } from "@/lib/server/access";
import { requireUser } from "@/lib/server/auth";
import { getDb } from "@/lib/server/mongodb";
import { serializeMeal, serializeMealPlan } from "@/lib/server/serializers";

function mealsFromPlans(
  plans: ReturnType<typeof serializeMealPlan>[],
  storedMeals: ReturnType<typeof serializeMeal>[]
) {
  return plans
    .flatMap((plan) => {
      const planStoredMeals = storedMeals.filter((meal) => meal.planId === plan.id);

      return plan.meals.map((meal, index) => {
        const storedMeal =
          planStoredMeals.find((entry) => entry.sourceMealId === meal.id) ??
          planStoredMeals[index];

        return {
          id: storedMeal?.id ?? `${plan.id}-${meal.id || index}`,
          sourceMealId: meal.id,
          userId: plan.userId,
          coachEmail: plan.coachEmail,
          planId: plan.id,
          planTitle: plan.title,
          title: meal.title,
          ingredients: meal.ingredients,
          macros: meal.macros,
          assignedDate: plan.assignedDate,
          createdAtMs: storedMeal?.createdAtMs ?? (plan.createdAtMs ?? 0) + index
        };
      });
    })
    .sort((first, second) => (first.createdAtMs ?? 0) - (second.createdAtMs ?? 0));
}

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const db = await getDb();
    const url = new URL(request.url);
    const requestedUserId = url.searchParams.get("userId");
    const userId = user.role === "admin" ? requestedUserId : user.uid;

    if (!userId) {
      throw Object.assign(new Error("Client is required."), { status: 400 });
    }

    if (user.role === "admin") {
      await requireClientForCoach(db, user, userId);
    }

    const [mealDocs, planDocs] = await Promise.all([
      db.collection("meals").find({ userId }).sort({ createdAt: 1 }).toArray(),
      db.collection("mealPlans").find({ userId }).sort({ createdAt: 1 }).toArray()
    ]);
    const plans = planDocs.map(serializeMealPlan);
    const storedMeals = mealDocs.map(serializeMeal);

    if (plans.length > 0) {
      return json({ meals: mealsFromPlans(plans, storedMeals) });
    }

    return json({ meals: storedMeals });
  } catch (error) {
    return errorResponse(error);
  }
}
