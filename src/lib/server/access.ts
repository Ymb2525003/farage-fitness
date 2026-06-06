import type { ClientSession, Db } from "mongodb";

import type { AppUser } from "@/lib/types";

interface SessionOptions {
  session?: ClientSession;
}

export async function requireCoachAccount(
  db: Db,
  coachEmail: string,
  options: SessionOptions = {}
) {
  const coach = await db.collection("users").findOne(
    {
      email: coachEmail.toLowerCase(),
      role: "admin",
      status: "active"
    },
    options
  );

  if (!coach) {
    throw Object.assign(new Error("Coach account was not found."), { status: 404 });
  }

  return coach;
}

export async function requireAcceptedCoachClient(
  db: Db,
  coachEmail: string,
  clientEmail: string,
  options: SessionOptions = {}
) {
  const connection = await db.collection("coachClientRequests").findOne(
    {
      coachEmail: coachEmail.toLowerCase(),
      clientEmail: clientEmail.toLowerCase(),
      status: "accepted"
    },
    options
  );

  if (!connection) {
    throw Object.assign(new Error("An accepted coach-client connection is required."), {
      status: 403
    });
  }

  return connection;
}

export async function requireClientForCoach(
  db: Db,
  coach: AppUser,
  clientUid: string,
  options: SessionOptions = {}
) {
  const client = await db.collection("users").findOne(
    {
      uid: clientUid,
      role: "client"
    },
    options
  );

  if (!client) {
    throw Object.assign(new Error("Client account was not found."), { status: 404 });
  }

  await requireAcceptedCoachClient(db, coach.email, String(client.email ?? ""), options);

  return client;
}

export async function requirePendingOrAcceptedConnection(
  db: Db,
  coachEmail: string,
  clientEmail: string,
  options: SessionOptions = {}
) {
  const connection = await db.collection("coachClientRequests").findOne(
    {
      coachEmail: coachEmail.toLowerCase(),
      clientEmail: clientEmail.toLowerCase(),
      status: { $in: ["pending", "accepted"] }
    },
    options
  );

  if (!connection) {
    throw Object.assign(new Error("No coach intake request was found for this account."), {
      status: 403
    });
  }

  return connection;
}

export async function requireSubmittedIntake(
  db: Db,
  coachEmail: string,
  clientUid: string,
  options: SessionOptions = {}
) {
  const intake = await db.collection("mealPlanRequests").findOne(
    {
      coachEmail: coachEmail.toLowerCase(),
      userId: clientUid
    },
    options
  );

  if (!intake) {
    throw Object.assign(new Error("The client must submit an intake before receiving a plan."), {
      status: 409
    });
  }

  return intake;
}
