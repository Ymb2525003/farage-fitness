import { errorResponse, json, readJson } from "@/lib/server/api";
import { requireAdmin } from "@/lib/server/auth";
import { getDb } from "@/lib/server/mongodb";
import { expireSubscriptions } from "@/lib/server/subscriptions";
import { parseWithSchema, subscriptionSweepSchema } from "@/lib/server/validation";

export async function POST(request: Request) {
  try {
    await requireAdmin();

    const body = parseWithSchema(subscriptionSweepSchema, await readJson<unknown>(request));
    const db = await getDb();
    const updated = await expireSubscriptions(db, body.currentDate);

    return json({ updated });
  } catch (error) {
    return errorResponse(error);
  }
}
