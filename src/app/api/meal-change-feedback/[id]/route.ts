import { errorResponse, json, readJson } from "@/lib/server/api";
import { requireAdmin } from "@/lib/server/auth";
import { getDb } from "@/lib/server/mongodb";
import { feedbackPatchSchema, parseWithSchema } from "@/lib/server/validation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;
    const body = parseWithSchema(feedbackPatchSchema, await readJson<unknown>(request));
    const patch: Record<string, unknown> = {
      updatedAt: new Date()
    };

    if (body.status) {
      patch.status = body.status;
    }

    if (body.coachComment) {
      patch.coachComment = body.coachComment;
      patch.coachCommentBy = body.coachCommentBy || admin.name || "Coach";
      patch.coachCommentAt = new Date();
    }

    const db = await getDb();
    const result = await db.collection("mealChangeFeedback").updateOne(
      { id, coachEmail: admin.email },
      {
        $set: patch
      }
    );

    if (result.matchedCount === 0) {
      throw Object.assign(new Error("Feedback not found."), { status: 404 });
    }

    return json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
