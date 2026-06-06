import { ObjectId } from "mongodb";

import { errorResponse, json, readJson } from "@/lib/server/api";
import {
  requireCoachAccount,
  requirePendingOrAcceptedConnection
} from "@/lib/server/access";
import { requireAdmin, requireUser } from "@/lib/server/auth";
import { getDb, getMongoClient } from "@/lib/server/mongodb";
import { serializeMealPlanRequest } from "@/lib/server/serializers";
import { normalizeMealPlanRequest } from "@/lib/server/validation";

export async function GET() {
  try {
    const admin = await requireAdmin();
    const db = await getDb();
    const requests = await db
      .collection("mealPlanRequests")
      .find({ coachEmail: admin.email })
      .sort({ createdAt: -1 })
      .toArray();

    return json({ requests: requests.map(serializeMealPlanRequest) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();

    if (user.role !== "client" || user.status === "disabled") {
      throw Object.assign(new Error("Client access required."), { status: 403 });
    }

    const draft = normalizeMealPlanRequest(await readJson<unknown>(request));
    const coachEmail = draft.coachEmail;

    const document = {
      id: new ObjectId().toHexString(),
      userId: user.uid,
      userName: user.name,
      userEmail: user.email,
      coachEmail,
      answers: draft.answers,
      status: "new",
      createdAt: new Date()
    };
    const db = await getDb();
    const client = await getMongoClient();
    const session = client.startSession();

    try {
      await session.withTransaction(async () => {
        await requireCoachAccount(db, coachEmail, { session });
        const connection = await requirePendingOrAcceptedConnection(
          db,
          coachEmail,
          user.email,
          { session }
        );
        const existingOpenRequest = await db.collection("mealPlanRequests").findOne(
          {
            userId: user.uid,
            coachEmail,
            status: { $in: ["new", "reviewed"] }
          },
          { session }
        );

        if (existingOpenRequest) {
          throw Object.assign(new Error("You already have an open intake with this coach."), {
            status: 409
          });
        }

        await db.collection("mealPlanRequests").insertOne(document, { session });
        await db.collection("coachClientRequests").updateOne(
          { id: connection.id, clientEmail: user.email },
          {
            $set: {
              status: "accepted",
              updatedAt: new Date()
            }
          },
          { session }
        );
      });
    } finally {
      await session.endSession();
    }

    return json({ id: document.id });
  } catch (error) {
    return errorResponse(error);
  }
}
