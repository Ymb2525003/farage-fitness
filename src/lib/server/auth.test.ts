import { describe, expect, it } from "vitest";

import {
  createPasswordResetToken,
  hashPassword,
  hashPasswordResetToken,
  publicRegistrationAccess,
  verifyPassword
} from "@/lib/server/auth";

describe("authentication helpers", () => {
  it("hashes and verifies passwords", () => {
    const hash = hashPassword("strong-password");

    expect(hash).not.toContain("strong-password");
    expect(verifyPassword("strong-password", hash)).toBe(true);
    expect(verifyPassword("wrong-password", hash)).toBe(false);
  });

  it("always registers public accounts as pending clients", () => {
    expect(publicRegistrationAccess()).toEqual({
      role: "client",
      status: "pending"
    });
  });

  it("creates unique reset tokens and stores only their signed hash", () => {
    process.env.SESSION_SECRET ??= "test-session-secret-that-is-at-least-32-characters";
    const token = createPasswordResetToken();
    const secondToken = createPasswordResetToken();
    const tokenHash = hashPasswordResetToken(token);

    expect(token).toHaveLength(64);
    expect(secondToken).not.toBe(token);
    expect(tokenHash).not.toBe(token);
    expect(hashPasswordResetToken(token)).toBe(tokenHash);
  });
});
