import type { Db } from "mongodb";

interface RateLimitOptions {
  limit: number;
  windowMs: number;
}

export function requestIp(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for");

  return forwarded?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
}

export async function enforceRateLimit(
  db: Db,
  key: string,
  { limit, windowMs }: RateLimitOptions
) {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + windowMs);
  const document = await db.collection("authRateLimits").findOneAndUpdate(
    { key },
    [
      {
        $set: {
          count: {
            $cond: [
              { $gt: ["$expiresAt", now] },
              { $add: [{ $ifNull: ["$count", 0] }, 1] },
              1
            ]
          },
          expiresAt: {
            $cond: [{ $gt: ["$expiresAt", now] }, "$expiresAt", expiresAt]
          },
          updatedAt: now
        }
      }
    ],
    {
      upsert: true,
      returnDocument: "after"
    }
  );

  if (Number(document?.count ?? 0) > limit) {
    throw Object.assign(new Error("Too many attempts. Please try again later."), { status: 429 });
  }
}
