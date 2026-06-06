import { errorResponse, json } from "@/lib/server/api";
import { requireAdmin } from "@/lib/server/auth";
import { getDb } from "@/lib/server/mongodb";
import { serializeUser } from "@/lib/server/serializers";

export async function GET() {
  try {
    const admin = await requireAdmin();
    const db = await getDb();
    const [connections, planUserIds] = await Promise.all([
      db
        .collection("coachClientRequests")
        .find({
          coachEmail: admin.email,
          status: { $in: ["pending", "accepted"] }
        })
        .project<{ clientEmail: string }>({ clientEmail: 1 })
        .toArray(),
      db.collection("mealPlans").distinct("userId", { coachEmail: admin.email })
    ]);
    const clientEmails = connections.map((item) => item.clientEmail);

    if (clientEmails.length === 0 && planUserIds.length === 0) {
      return json({ users: [] });
    }

    const users = await db
      .collection("users")
      .find({
        role: "client",
        $or: [{ email: { $in: clientEmails } }, { uid: { $in: planUserIds } }]
      })
      .sort({ createdAt: -1 })
      .toArray();

    return json({ users: users.map(serializeUser) });
  } catch (error) {
    return errorResponse(error);
  }
}
