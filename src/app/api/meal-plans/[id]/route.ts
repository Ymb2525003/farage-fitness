import { ObjectId } from "mongodb";

import { todayKey } from "@/lib/date";
import { errorResponse, json, readJson } from "@/lib/server/api";
import { requireClientForCoach } from "@/lib/server/access";
import { requireAdmin } from "@/lib/server/auth";
import {
  escapeHtml,
  publicAppUrl,
  sendEmailWithoutBreakingPrimaryAction
} from "@/lib/server/email";
import { getDb, getMongoClient } from "@/lib/server/mongodb";
import type { MealPlanDraft } from "@/lib/types";
import { normalizeMealPlan } from "@/lib/server/validation";

function mealsFromDraft(
  planId: string,
  draft: MealPlanDraft,
  assignedDate: string,
  existingMeals: Record<string, unknown>[],
  existingPlanMeals: Array<{ id?: unknown; title?: unknown }>
) {
  return draft.meals.map((meal, index) => {
    const previousPlanIndex = existingPlanMeals.findIndex(
      (existingMeal) => String(existingMeal.id ?? "") === meal.id
    );
    const previousMeal =
      existingMeals.find((existingMeal) => String(existingMeal.sourceMealId ?? "") === meal.id) ??
      existingMeals[previousPlanIndex >= 0 ? previousPlanIndex : index];

    return {
      id: previousMeal ? String(previousMeal.id) : new ObjectId().toHexString(),
      sourceMealId: meal.id,
      userId: draft.userId,
      coachEmail: draft.coachEmail.trim().toLowerCase(),
      planId,
      planTitle: draft.title,
      title: meal.title,
      ingredients: meal.ingredients,
      macros: meal.macros,
      assignedDate,
      createdAt: previousMeal?.createdAt instanceof Date ? previousMeal.createdAt : new Date(),
      updatedAt: new Date()
    };
  });
}

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;
    const draft = normalizeMealPlan(await readJson<unknown>(request));
    const db = await getDb();
    const existingPlan = await db.collection("mealPlans").findOne({ id, coachEmail: admin.email });

    if (!existingPlan) {
      throw Object.assign(new Error("Meal plan not found."), { status: 404 });
    }

    if (draft.userId !== existingPlan.userId) {
      throw Object.assign(new Error("A meal plan cannot be moved to another client."), {
        status: 400
      });
    }

    const clientDocument = await requireClientForCoach(db, admin, draft.userId);
    const existingMeals = await db
      .collection("meals")
      .find({ planId: id, userId: draft.userId })
      .sort({ createdAt: 1 })
      .toArray();
    const existingPlanMeals = Array.isArray(existingPlan.meals)
      ? (existingPlan.meals as Array<{ id?: unknown; title?: unknown }>)
      : [];
    const now = new Date();
    const assignedDate = String(existingPlan.assignedDate ?? todayKey());
    const normalizedDraft = {
      ...draft,
      coachEmail: admin.email,
      title: draft.title.trim(),
      updatedAt: now
    };
    const nextMeals = mealsFromDraft(
      id,
      normalizedDraft,
      assignedDate,
      existingMeals,
      existingPlanMeals
    );
    const client = await getMongoClient();
    const session = client.startSession();

    try {
      await session.withTransaction(async () => {
        await requireClientForCoach(db, admin, draft.userId, { session });
        await db.collection("mealPlans").updateOne(
          { id, coachEmail: admin.email, userId: draft.userId },
          {
            $set: normalizedDraft
          },
          { session }
        );
        await db.collection("meals").deleteMany({ planId: id }, { session });

        if (nextMeals.length > 0) {
          await db.collection("meals").insertMany(nextMeals, { session });
        }

        for (const [index, nextMeal] of nextMeals.entries()) {
          const previousPlanIndex = existingPlanMeals.findIndex(
            (meal) => String(meal.id ?? "") === nextMeal.sourceMealId
          );
          const previousIndex = previousPlanIndex >= 0 ? previousPlanIndex : index;
          const previousMeal = existingMeals[previousIndex];
          const previousPlanMeal = existingPlanMeals[previousIndex];
          const references: Record<string, unknown>[] = [
            { mealKey: nextMeal.sourceMealId },
            { mealId: nextMeal.id }
          ];

          if (previousMeal?.id) {
            references.push({ mealId: String(previousMeal.id) });
          }

          if (previousPlanMeal?.title) {
            references.push({ mealTitle: String(previousPlanMeal.title) });
          }

          await db.collection("mealChangeFeedback").updateMany(
            {
              planId: id,
              userId: draft.userId,
              $or: references
            },
            {
              $set: {
                mealId: nextMeal.id,
                mealKey: nextMeal.sourceMealId,
                mealTitle: nextMeal.title,
                planTitle: normalizedDraft.title,
                updatedAt: now
              }
            },
            { session }
          );
        }

        await db.collection("users").updateOne(
          { uid: draft.userId, role: "client" },
          {
            $set: {
              status: "active",
              subscriptionEndsAt: draft.deadline,
              updatedAt: now
            }
          },
          { session }
        );
      });
    } finally {
      await session.endSession();
    }

    const dashboardUrl = `${publicAppUrl(request)}/dashboard`;
    await sendEmailWithoutBreakingPrimaryAction({
      to: String(clientDocument.email),
      subject: `${normalizedDraft.title} was updated`,
      text: `${admin.name} updated your meal plan "${normalizedDraft.title}". View the latest version at ${dashboardUrl}.`,
      html: `<p>Hi ${escapeHtml(
        String(clientDocument.name ?? "there")
      )},</p><p>${escapeHtml(admin.name)} updated your meal plan: <strong>${escapeHtml(
        normalizedDraft.title
      )}</strong>.</p><p><a href="${escapeHtml(
        dashboardUrl
      )}">View the updated plan</a></p>`,
      idempotencyKey: `meal-plan-updated-${id}-${now.getTime()}`
    });

    return json({ id });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;
    const db = await getDb();
    const plan = await db.collection("mealPlans").findOne({ id, coachEmail: admin.email });

    if (!plan) {
      throw Object.assign(new Error("Meal plan not found."), { status: 404 });
    }

    const client = await getMongoClient();
    const session = client.startSession();

    try {
      await session.withTransaction(async () => {
        await db.collection("mealPlans").deleteOne({ id, coachEmail: admin.email }, { session });
        await db.collection("meals").deleteMany({ planId: id }, { session });
        const remainingPlans = await db.collection("mealPlans").countDocuments(
          { userId: String(plan.userId), coachEmail: admin.email },
          { session }
        );

        if (remainingPlans === 0) {
          await db.collection("users").updateOne(
            { uid: String(plan.userId), role: "client" },
            {
              $set: {
                status: "inactive",
                updatedAt: new Date()
              },
              $unset: {
                subscriptionStartsAt: "",
                subscriptionEndsAt: ""
              }
            },
            { session }
          );
        }
      });
    } finally {
      await session.endSession();
    }

    return json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
