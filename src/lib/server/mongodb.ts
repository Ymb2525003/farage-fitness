import { MongoClient, type Db } from "mongodb";

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB ?? "faraga_fitness";

type MongoGlobal = typeof globalThis & {
  _faragaMongoClient?: MongoClient;
  _faragaMongoClientPromise?: Promise<MongoClient>;
  _faragaIndexesReady?: Promise<void>;
};

function mongoGlobal() {
  return globalThis as MongoGlobal;
}

export function assertMongoConfigured() {
  if (!uri) {
    throw new Error("MONGODB_URI is not configured.");
  }
}

export async function getMongoClient() {
  assertMongoConfigured();

  const globalStore = mongoGlobal();

  if (!globalStore._faragaMongoClientPromise) {
    globalStore._faragaMongoClient = new MongoClient(uri as string);
    globalStore._faragaMongoClientPromise = globalStore._faragaMongoClient.connect();
  }

  return globalStore._faragaMongoClientPromise;
}

export async function getDb(): Promise<Db> {
  const client = await getMongoClient();

  return client.db(dbName);
}

export async function ensureMongoIndexes() {
  const globalStore = mongoGlobal();

  if (!globalStore._faragaIndexesReady) {
    globalStore._faragaIndexesReady = (async () => {
      const db = await getDb();

      await Promise.all([
        db.collection("users").createIndex({ email: 1 }, { unique: true }),
        db.collection("users").createIndex({ role: 1, status: 1 }),
        db.collection("mealPlans").createIndex({ coachEmail: 1, updatedAt: -1 }),
        db.collection("mealPlans").createIndex({ userId: 1, updatedAt: -1 }),
        db.collection("meals").createIndex({ userId: 1, createdAt: 1 }),
        db.collection("meals").createIndex({ planId: 1 }),
        db.collection("mealPlanRequests").createIndex({ coachEmail: 1, createdAt: -1 }),
        db.collection("mealChangeFeedback").createIndex({ coachEmail: 1, createdAt: -1 }),
        db.collection("mealChangeFeedback").createIndex({ userEmail: 1, createdAt: -1 }),
        db.collection("coachClientRequests").createIndex({ coachEmail: 1, clientEmail: 1 }),
        db.collection("authRateLimits").createIndex({ key: 1 }, { unique: true }),
        db.collection("authRateLimits").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
        db.collection("passwordResetTokens").createIndex({ tokenHash: 1 }, { unique: true }),
        db.collection("passwordResetTokens").createIndex({ email: 1, createdAt: -1 }),
        db
          .collection("passwordResetTokens")
          .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
      ]);
    })();
  }

  return globalStore._faragaIndexesReady;
}
