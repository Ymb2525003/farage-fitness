import { ObjectId } from "mongodb";
import { MongoServerError } from "mongodb";

import { errorResponse, json, readJson } from "@/lib/server/api";
import { hashPassword, publicRegistrationAccess, setSessionCookie } from "@/lib/server/auth";
import { ensureMongoIndexes, getDb } from "@/lib/server/mongodb";
import { enforceRateLimit, requestIp } from "@/lib/server/rateLimit";
import { serializeUser } from "@/lib/server/serializers";
import { parseWithSchema, registerSchema } from "@/lib/server/validation";

export async function POST(request: Request) {
  try {
    await ensureMongoIndexes();

    const db = await getDb();
    await enforceRateLimit(db, `register:${requestIp(request)}`, {
      limit: 5,
      windowMs: 15 * 60 * 1000
    });

    const body = await readJson<unknown>(request);
    const { name, email, password } = parseWithSchema(registerSchema, body);
    const existingUser = await db.collection("users").findOne({ email });

    if (existingUser) {
      throw Object.assign(new Error("An account already exists for this email."), { status: 409 });
    }

    const access = publicRegistrationAccess();
    const uid = new ObjectId().toHexString();
    const now = new Date();
    const userDocument = {
      uid,
      name,
      email,
      passwordHash: hashPassword(password),
      role: access.role,
      status: access.status,
      createdAt: now,
      updatedAt: now
    };

    await db.collection("users").insertOne(userDocument);

    const user = serializeUser(userDocument);
    const response = json({ user });
    setSessionCookie(response, user);

    return response;
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000) {
      return errorResponse(
        Object.assign(new Error("An account already exists for this email."), { status: 409 })
      );
    }

    return errorResponse(error);
  }
}
