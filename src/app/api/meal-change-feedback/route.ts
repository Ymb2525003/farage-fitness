import { ObjectId } from "mongodb";

import { errorResponse, json, readJson } from "@/lib/server/api";
import { requireAcceptedCoachClient, requireCoachAccount } from "@/lib/server/access";
import { requireUser } from "@/lib/server/auth";
import { getDb } from "@/lib/server/mongodb";
import { serializeFeedback } from "@/lib/server/serializers";
import { normalizeMealFeedback } from "@/lib/server/validation";

export async function GET() {
  try {
    const user = await requireUser();
    const db = await getDb();
    const filter = user.role === "admin" ? { coachEmail: user.email } : { userEmail: user.email };
    const feedback = await db
      .collection("mealChangeFeedback")
      .find(filter)
      .sort({ createdAt: -1 })
      .toArray();

    return json({ feedback: feedback.map(serializeFeedback) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();

    if (user.role !== "client" || user.status !== "active") {
      throw Object.assign(new Error("An active client account is required."), { status: 403 });
    }

    const draft = normalizeMealFeedback(await readJson<unknown>(request));
    const coachEmail = draft.coachEmail;
    const db = await getDb();

    await Promise.all([
      requireCoachAccount(db, coachEmail),
      requireAcceptedCoachClient(db, coachEmail, user.email)
    ]);
    const meal = await db.collection("meals").findOne({
      id: draft.mealId,
      userId: user.uid,
      coachEmail
    });

    if (!meal) {
      throw Object.assign(new Error("That meal could not be found in your assigned plan."), {
        status: 404
      });
    }

    const document = {
      id: new ObjectId().toHexString(),
      userId: user.uid,
      userName: user.name,
      userEmail: user.email,
      coachEmail,
      planId: String(meal.planId ?? draft.planId ?? ""),
      mealId: draft.mealId,
      mealKey: meal.sourceMealId ? String(meal.sourceMealId) : undefined,
      mealTitle: String(meal.title ?? draft.mealTitle),
      planTitle: String(meal.planTitle ?? draft.planTitle ?? ""),
      message: draft.message,
      status: "new",
      createdAt: new Date()
    };

    await db.collection("mealChangeFeedback").insertOne(document);

    return json({ id: document.id });
  } catch (error) {
    return errorResponse(error);
  }
}
