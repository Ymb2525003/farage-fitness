import { ObjectId } from "mongodb";

import { todayKey } from "@/lib/date";
import { errorResponse, json, readJson } from "@/lib/server/api";
import { requireClientForCoach, requireSubmittedIntake } from "@/lib/server/access";
import { requireAdmin, requireUser } from "@/lib/server/auth";
import {
  escapeHtml,
  publicAppUrl,
  sendEmailWithoutBreakingPrimaryAction
} from "@/lib/server/email";
import { getDb, getMongoClient } from "@/lib/server/mongodb";
import { serializeMealPlan } from "@/lib/server/serializers";
import type { MealPlanDraft } from "@/lib/types";
import { normalizeMealPlan } from "@/lib/server/validation";

function mealsFromDraft(planId: string, draft: MealPlanDraft, assignedDate: string) {
  return draft.meals.map((meal) => ({
    id: new ObjectId().toHexString(),
    sourceMealId: meal.id,
    userId: draft.userId,
    coachEmail: draft.coachEmail.trim().toLowerCase(),
    planId,
    planTitle: draft.title,
    title: meal.title,
    ingredients: meal.ingredients,
    macros: meal.macros,
    assignedDate,
    createdAt: new Date()
  }));
}

export async function GET() {
  try {
    const user = await requireUser();
    const db = await getDb();
    const filter = user.role === "admin" ? { coachEmail: user.email } : { userId: user.uid };
    const plans = await db
      .collection("mealPlans")
      .find(filter)
      .sort({ updatedAt: -1, createdAt: -1 })
      .toArray();

    return json({ plans: plans.map(serializeMealPlan) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireAdmin();
    const draft = normalizeMealPlan(await readJson<unknown>(request));
    const db = await getDb();
    const clientDocument = await requireClientForCoach(db, admin, draft.userId);

    if (clientDocument.status === "disabled") {
      throw Object.assign(new Error("Disabled clients cannot receive meal plans."), { status: 409 });
    }

    const planId = new ObjectId().toHexString();
    const assignedDate = todayKey();
    const now = new Date();
    const normalizedDraft = {
      ...draft,
      coachEmail: admin.email,
      title: draft.title.trim(),
      assignedDate,
      createdAt: now,
      updatedAt: now
    };
    const nextMeals = mealsFromDraft(planId, normalizedDraft, assignedDate);
    const client = await getMongoClient();
    const session = client.startSession();

    try {
      await session.withTransaction(async () => {
        await requireClientForCoach(db, admin, draft.userId, { session });
        await requireSubmittedIntake(db, admin.email, draft.userId, { session });
        await db.collection("mealPlans").insertOne(
          {
            id: planId,
            ...normalizedDraft
          },
          { session }
        );

        if (nextMeals.length > 0) {
          await db.collection("meals").insertMany(nextMeals, { session });
        }

        await db.collection("users").updateOne(
          { uid: draft.userId, role: "client" },
          {
            $set: {
              status: "active",
              subscriptionStartsAt: assignedDate,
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
      subject: `${normalizedDraft.title} is ready`,
      text: `${admin.name} assigned your meal plan "${normalizedDraft.title}". View it at ${dashboardUrl}.`,
      html: `<p>Hi ${escapeHtml(
        String(clientDocument.name ?? "there")
      )},</p><p>${escapeHtml(admin.name)} assigned your new meal plan: <strong>${escapeHtml(
        normalizedDraft.title
      )}</strong>.</p><p><a href="${escapeHtml(
        dashboardUrl
      )}">View your meal plan</a></p>`,
      idempotencyKey: `meal-plan-assigned-${planId}`
    });

    return json({ id: planId });
  } catch (error) {
    return errorResponse(error);
  }
}
