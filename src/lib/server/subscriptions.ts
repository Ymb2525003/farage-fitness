import type { Db } from "mongodb";

import { isDateKey } from "@/lib/server/validation";

export async function expireSubscriptions(db: Db, currentDate: string) {
  if (!isDateKey(currentDate)) {
    throw Object.assign(new Error("Current date must use YYYY-MM-DD format."), { status: 400 });
  }

  const result = await db.collection("users").updateMany(
    {
      role: "client",
      status: "active",
      subscriptionEndsAt: { $lt: currentDate }
    },
    {
      $set: {
        status: "inactive",
        updatedAt: new Date()
      }
    }
  );

  return result.modifiedCount;
}
