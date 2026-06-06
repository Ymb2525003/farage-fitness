import { errorResponse, json } from "@/lib/server/api";
import { getCurrentUser } from "@/lib/server/auth";
import { ensureMongoIndexes } from "@/lib/server/mongodb";

export async function GET() {
  try {
    await ensureMongoIndexes();

    const user = await getCurrentUser();

    return json({ user });
  } catch (error) {
    return errorResponse(error);
  }
}
