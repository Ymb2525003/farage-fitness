import { timingSafeEqual } from "crypto";

import { todayKey } from "@/lib/date";
import { errorResponse, json } from "@/lib/server/api";
import { getDb } from "@/lib/server/mongodb";
import { expireSubscriptions } from "@/lib/server/subscriptions";

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  const authorization = request.headers.get("authorization");

  if (!secret || !authorization?.startsWith("Bearer ")) {
    return false;
  }

  const received = Buffer.from(authorization.slice("Bearer ".length));
  const expected = Buffer.from(secret);

  return received.length === expected.length && timingSafeEqual(received, expected);
}

export async function GET(request: Request) {
  try {
    if (!process.env.CRON_SECRET) {
      throw Object.assign(new Error("CRON_SECRET is not configured."), { status: 503 });
    }

    if (!authorized(request)) {
      throw Object.assign(new Error("Unauthorized cron request."), { status: 401 });
    }

    const db = await getDb();
    const updated = await expireSubscriptions(db, todayKey());

    return json({ ok: true, updated });
  } catch (error) {
    return errorResponse(error);
  }
}
