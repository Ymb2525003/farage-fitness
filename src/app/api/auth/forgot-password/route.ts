import { ObjectId } from "mongodb";

import { errorResponse, json, readJson } from "@/lib/server/api";
import {
  createPasswordResetToken,
  hashPasswordResetToken
} from "@/lib/server/auth";
import {
  escapeHtml,
  publicAppUrl,
  sendEmailWithoutBreakingPrimaryAction
} from "@/lib/server/email";
import { ensureMongoIndexes, getDb } from "@/lib/server/mongodb";
import { enforceRateLimit, requestIp } from "@/lib/server/rateLimit";
import { forgotPasswordSchema, parseWithSchema } from "@/lib/server/validation";

const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;
const GENERIC_MESSAGE =
  "If an account exists for that email, a password reset link has been sent.";

export async function POST(request: Request) {
  try {
    await ensureMongoIndexes();
    const db = await getDb();
    const { email } = parseWithSchema(
      forgotPasswordSchema,
      await readJson<unknown>(request)
    );

    await Promise.all([
      enforceRateLimit(db, `forgot-password-ip:${requestIp(request)}`, {
        limit: 10,
        windowMs: 15 * 60 * 1000
      }),
      enforceRateLimit(db, `forgot-password-account:${email}`, {
        limit: 4,
        windowMs: 30 * 60 * 1000
      })
    ]);

    const user = await db.collection("users").findOne({ email });

    if (!user) {
      return json({ ok: true, message: GENERIC_MESSAGE });
    }

    const token = createPasswordResetToken();
    const tokenHash = hashPasswordResetToken(token);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + RESET_TOKEN_TTL_MS);
    const id = new ObjectId().toHexString();

    await db.collection("passwordResetTokens").deleteMany({ userId: String(user.uid) });
    await db.collection("passwordResetTokens").insertOne({
      id,
      userId: String(user.uid),
      email,
      tokenHash,
      expiresAt,
      createdAt: now
    });

    const resetUrl = `${publicAppUrl(request)}/reset-password?email=${encodeURIComponent(
      email
    )}&token=${encodeURIComponent(token)}`;
    const safeName = escapeHtml(String(user.name ?? "there"));
    const delivery = await sendEmailWithoutBreakingPrimaryAction({
      to: email,
      subject: "Reset your Faraga Fitness password",
      text: `Hi ${String(user.name ?? "there")}, reset your password using this link: ${resetUrl}. The link expires in 30 minutes.`,
      html: `<p>Hi ${safeName},</p><p>Use the link below to reset your Faraga Fitness password. It expires in 30 minutes and can only be used once.</p><p><a href="${escapeHtml(
        resetUrl
      )}">Reset password</a></p><p>If you did not request this, you can ignore this email.</p>`,
      idempotencyKey: `password-reset-${id}`
    });

    const developmentResetUrl =
      process.env.NODE_ENV === "production" || delivery.sent ? undefined : resetUrl;

    return json({
      ok: true,
      message: GENERIC_MESSAGE,
      developmentResetUrl
    });
  } catch (error) {
    return errorResponse(error);
  }
}
