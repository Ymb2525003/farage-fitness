import { errorResponse, json, readJson } from "@/lib/server/api";
import { setSessionCookie, verifyPassword } from "@/lib/server/auth";
import { ensureMongoIndexes, getDb } from "@/lib/server/mongodb";
import { enforceRateLimit, requestIp } from "@/lib/server/rateLimit";
import { serializeUser } from "@/lib/server/serializers";
import { loginSchema, parseWithSchema } from "@/lib/server/validation";

export async function POST(request: Request) {
  try {
    await ensureMongoIndexes();

    const db = await getDb();
    const body = await readJson<unknown>(request);
    const { email, password } = parseWithSchema(loginSchema, body);

    await Promise.all([
      enforceRateLimit(db, `login-ip:${requestIp(request)}`, {
        limit: 30,
        windowMs: 15 * 60 * 1000
      }),
      enforceRateLimit(db, `login-account:${email}`, {
        limit: 10,
        windowMs: 15 * 60 * 1000
      })
    ]);

    const userDocument = await db.collection("users").findOne({ email });

    if (!userDocument || !verifyPassword(password, String(userDocument.passwordHash ?? ""))) {
      throw Object.assign(new Error("Invalid email or password."), { status: 401 });
    }

    const user = serializeUser(userDocument);
    const response = json({ user });
    setSessionCookie(response, user);

    return response;
  } catch (error) {
    return errorResponse(error);
  }
}
