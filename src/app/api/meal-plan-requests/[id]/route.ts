import { errorResponse, json, readJson } from "@/lib/server/api";
import { requireAdmin } from "@/lib/server/auth";
import { getDb } from "@/lib/server/mongodb";
import { mealPlanStatusSchema, parseWithSchema } from "@/lib/server/validation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;
    const body = parseWithSchema(mealPlanStatusSchema, await readJson<unknown>(request));

    const db = await getDb();
    const result = await db.collection("mealPlanRequests").updateOne(
      { id, coachEmail: admin.email },
      {
        $set: {
          status: body.status,
          updatedAt: new Date()
        }
      }
    );

    if (result.matchedCount === 0) {
      throw Object.assign(new Error("Meal plan request not found."), { status: 404 });
    }

    return json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
