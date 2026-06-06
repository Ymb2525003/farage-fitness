import { createHmac, pbkdf2Sync, randomBytes, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { getDb } from "@/lib/server/mongodb";
import { serializeUser } from "@/lib/server/serializers";
import type { AppUser, UserRole } from "@/lib/types";

const SESSION_COOKIE = "faraga_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 14;
const PASSWORD_ITERATIONS = 120_000;
const PASSWORD_KEY_LENGTH = 32;
const PASSWORD_DIGEST = "sha256";

interface SessionPayload {
  uid: string;
  email: string;
  role: UserRole;
  iat: number;
  exp: number;
}

export function publicRegistrationAccess() {
  return {
    role: "client" as const,
    status: "pending" as const
  };
}

function secret() {
  const value = process.env.SESSION_SECRET;

  if (!value) {
    throw new Error("SESSION_SECRET is not configured.");
  }

  if (process.env.NODE_ENV === "production" && value.length < 32) {
    throw new Error("SESSION_SECRET must be at least 32 characters in production.");
  }

  return value;
}

function base64UrlEncode(value: string | Buffer) {
  return Buffer.from(value)
    .toString("base64")
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

function base64UrlDecode(value: string) {
  const normalized = value.replaceAll("-", "+").replaceAll("_", "/");
  const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), "=");

  return Buffer.from(padded, "base64").toString("utf8");
}

function sign(value: string) {
  return base64UrlEncode(createHmac("sha256", secret()).update(value).digest());
}

function createSessionToken(payload: SessionPayload) {
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));

  return `${encodedPayload}.${sign(encodedPayload)}`;
}

export function createPasswordResetToken() {
  return randomBytes(32).toString("hex");
}

export function hashPasswordResetToken(token: string) {
  return createHmac("sha256", secret()).update(token).digest("hex");
}

function readSessionToken(token?: string): SessionPayload | null {
  if (!token) {
    return null;
  }

  const [payload, signature] = token.split(".");

  if (!payload || !signature) {
    return null;
  }

  const expectedSignature = sign(payload);
  const signatureBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expectedSignature);

  if (
    signatureBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(signatureBuffer, expectedBuffer)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(base64UrlDecode(payload)) as SessionPayload;

    if (!parsed.uid || !parsed.email || parsed.exp < Date.now()) {
      return null;
    }

    return {
      ...parsed,
      iat: typeof parsed.iat === "number" ? parsed.iat : 0
    };
  } catch {
    return null;
  }
}

export function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = pbkdf2Sync(
    password,
    salt,
    PASSWORD_ITERATIONS,
    PASSWORD_KEY_LENGTH,
    PASSWORD_DIGEST
  ).toString("hex");

  return `${PASSWORD_ITERATIONS}:${salt}:${hash}`;
}

export function verifyPassword(password: string, storedHash?: string) {
  if (!storedHash) {
    return false;
  }

  const [iterationsValue, salt, hash] = storedHash.split(":");
  const iterations = Number(iterationsValue);

  if (!iterations || !salt || !hash) {
    return false;
  }

  const candidate = pbkdf2Sync(
    password,
    salt,
    iterations,
    PASSWORD_KEY_LENGTH,
    PASSWORD_DIGEST
  ).toString("hex");
  const candidateBuffer = Buffer.from(candidate, "hex");
  const hashBuffer = Buffer.from(hash, "hex");

  return candidateBuffer.length === hashBuffer.length && timingSafeEqual(candidateBuffer, hashBuffer);
}

export function setSessionCookie(response: NextResponse, user: AppUser) {
  const token = createSessionToken({
    uid: user.uid,
    email: user.email.toLowerCase(),
    role: user.role,
    iat: Date.now(),
    exp: Date.now() + SESSION_TTL_SECONDS * 1000
  });

  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: SESSION_TTL_SECONDS,
    path: "/"
  });
}

export function clearSessionCookie(response: NextResponse) {
  response.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 0,
    path: "/"
  });
}

export async function getSession() {
  const cookieStore = await cookies();

  return readSessionToken(cookieStore.get(SESSION_COOKIE)?.value);
}

export async function getCurrentUser() {
  const session = await getSession();

  if (!session) {
    return null;
  }

  const db = await getDb();
  const user = await db.collection("users").findOne({ uid: session.uid });

  if (!user) {
    return null;
  }

  const invalidAfter =
    user.sessionInvalidAfter instanceof Date ? user.sessionInvalidAfter.getTime() : 0;

  if (invalidAfter && session.iat <= invalidAfter) {
    return null;
  }

  return serializeUser(user);
}

export async function requireUser() {
  const user = await getCurrentUser();

  if (!user) {
    throw Object.assign(new Error("Authentication required."), { status: 401 });
  }

  return user;
}

export async function requireAdmin() {
  const user = await requireUser();

  if (user.role !== "admin" || user.status !== "active") {
    throw Object.assign(new Error("Admin access required."), { status: 403 });
  }

  return user;
}
