import { NextResponse } from "next/server";

export function json(data: unknown, init?: ResponseInit) {
  const headers = new Headers(init?.headers);
  headers.set("Cache-Control", "private, no-store, max-age=0");

  return NextResponse.json(data, {
    ...init,
    headers
  });
}

export function errorResponse(error: unknown) {
  const status =
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    typeof (error as { status?: unknown }).status === "number"
      ? (error as { status: number }).status
      : 500;
  const message =
    status >= 500
      ? "Unexpected server error."
      : error instanceof Error
        ? error.message
        : "Request failed.";

  if (status >= 500) {
    console.error(error);
  }

  return json({ error: message }, { status });
}

export async function readJson<T>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    throw Object.assign(new Error("Invalid JSON body."), { status: 400 });
  }
}

export function requireString(value: unknown, label: string) {
  if (typeof value !== "string" || !value.trim()) {
    throw Object.assign(new Error(`${label} is required.`), { status: 400 });
  }

  return value.trim();
}
