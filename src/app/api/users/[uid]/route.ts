import { errorResponse, json, readJson } from "@/lib/server/api";
import { requireClientForCoach } from "@/lib/server/access";
import { requireAdmin } from "@/lib/server/auth";
import { getDb } from "@/lib/server/mongodb";
import { normalizeUserPatch } from "@/lib/server/validation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ uid: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { uid } = await context.params;
    const body = normalizeUserPatch(await readJson<unknown>(request));
    const patch: Record<string, unknown> = {
      updatedAt: new Date()
    };

    if (body.status) {
      patch.status = body.status;
    }

    if (typeof body.subscriptionStartsAt === "string") {
      patch.subscriptionStartsAt = body.subscriptionStartsAt;
    }

    if (typeof body.subscriptionEndsAt === "string") {
      patch.subscriptionEndsAt = body.subscriptionEndsAt;
    }

    const db = await getDb();
    await requireClientForCoach(db, admin, uid);
    const result = await db.collection("users").updateOne({ uid }, { $set: patch });

    if (result.matchedCount === 0) {
      throw Object.assign(new Error("User not found."), { status: 404 });
    }

    return json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
