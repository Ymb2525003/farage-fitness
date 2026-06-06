import { errorResponse, json } from "@/lib/server/api";
import { emailDeliveryConfigured } from "@/lib/server/email";
import { getDb } from "@/lib/server/mongodb";

export async function GET() {
  try {
    const db = await getDb();
    await db.command({ ping: 1 });

    return json({
      ok: true,
      service: "faraga-fitness",
      emailConfigured: emailDeliveryConfigured(),
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    return errorResponse(error);
  }
}
