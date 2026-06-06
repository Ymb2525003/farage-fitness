import { errorResponse, json, readJson } from "@/lib/server/api";
import { hashPassword, hashPasswordResetToken } from "@/lib/server/auth";
import { ensureMongoIndexes, getDb, getMongoClient } from "@/lib/server/mongodb";
import { enforceRateLimit, requestIp } from "@/lib/server/rateLimit";
import { parseWithSchema, resetPasswordSchema } from "@/lib/server/validation";

export async function POST(request: Request) {
  try {
    await ensureMongoIndexes();
    const db = await getDb();
    const body = parseWithSchema(
      resetPasswordSchema,
      await readJson<unknown>(request)
    );

    await enforceRateLimit(db, `reset-password-ip:${requestIp(request)}`, {
      limit: 10,
      windowMs: 15 * 60 * 1000
    });

    const tokenHash = hashPasswordResetToken(body.token);
    const now = new Date();
    const client = await getMongoClient();
    const session = client.startSession();

    try {
      await session.withTransaction(async () => {
        const resetToken = await db.collection("passwordResetTokens").findOne(
          {
            email: body.email,
            tokenHash,
            expiresAt: { $gt: now }
          },
          { session }
        );

        if (!resetToken) {
          throw Object.assign(
            new Error("This password reset link is invalid or has expired."),
            { status: 400 }
          );
        }

        const result = await db.collection("users").updateOne(
          { uid: String(resetToken.userId), email: body.email },
          {
            $set: {
              passwordHash: hashPassword(body.password),
              sessionInvalidAfter: now,
              updatedAt: now
            }
          },
          { session }
        );

        if (result.matchedCount === 0) {
          throw Object.assign(
            new Error("This password reset link is invalid or has expired."),
            { status: 400 }
          );
        }

        await db.collection("passwordResetTokens").deleteMany(
          { userId: String(resetToken.userId) },
          { session }
        );
      });
    } finally {
      await session.endSession();
    }

    return json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
