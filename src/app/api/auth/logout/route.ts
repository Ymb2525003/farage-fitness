import { json } from "@/lib/server/api";
import { clearSessionCookie } from "@/lib/server/auth";

export async function POST() {
  const response = json({ ok: true });
  clearSessionCookie(response);

  return response;
}
