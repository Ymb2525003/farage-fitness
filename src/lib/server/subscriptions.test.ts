import type { Db } from "mongodb";
import { describe, expect, it, vi } from "vitest";

import { expireSubscriptions } from "@/lib/server/subscriptions";

describe("subscription expiry", () => {
  it("marks only expired active clients inactive", async () => {
    const updateMany = vi.fn().mockResolvedValue({ modifiedCount: 3 });
    const db = {
      collection: vi.fn(() => ({ updateMany }))
    } as unknown as Db;

    await expect(expireSubscriptions(db, "2026-06-06")).resolves.toBe(3);
    expect(updateMany).toHaveBeenCalledWith(
      {
        role: "client",
        status: "active",
        subscriptionEndsAt: { $lt: "2026-06-06" }
      },
      expect.objectContaining({
        $set: expect.objectContaining({ status: "inactive" })
      })
    );
  });

  it("rejects invalid sweep dates", async () => {
    const db = {} as Db;

    await expect(expireSubscriptions(db, "tomorrow")).rejects.toThrow(
      "Current date must use YYYY-MM-DD format."
    );
  });
});
