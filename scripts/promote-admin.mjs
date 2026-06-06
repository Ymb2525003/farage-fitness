import { readFile } from "fs/promises";
import { MongoClient } from "mongodb";

function parseEnv(text) {
  return Object.fromEntries(
    text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("#") && line.includes("="))
      .map((line) => {
        const separator = line.indexOf("=");
        const key = line.slice(0, separator).trim();
        const value = line
          .slice(separator + 1)
          .trim()
          .replace(/^(["'])(.*)\1$/, "$2");

        return [key, value];
      })
  );
}

function argumentValue(name) {
  const inline = process.argv.find((argument) => argument.startsWith(`${name}=`));

  if (inline) {
    return inline.slice(name.length + 1);
  }

  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

const localEnv = await readFile(".env.local", "utf8").then(parseEnv).catch(() => ({}));
const uri = process.env.MONGODB_URI || localEnv.MONGODB_URI;
const dbName = process.env.MONGODB_DB || localEnv.MONGODB_DB || "faraga_fitness";
const emailArgument = argumentValue("--email")?.trim().toLowerCase();
const promoteOnlyUser = process.argv.includes("--only-user");

if (!uri) {
  throw new Error("MONGODB_URI is missing from the environment or .env.local.");
}

if (!emailArgument && !promoteOnlyUser) {
  throw new Error(
    "Provide --email user@example.com, or use --only-user when the database contains exactly one user."
  );
}

const client = new MongoClient(uri);

try {
  await client.connect();
  const db = client.db(dbName);
  let user;

  if (promoteOnlyUser) {
    const users = await db.collection("users").find({}).limit(2).toArray();

    if (users.length !== 1) {
      throw new Error(`--only-user requires exactly one user; found ${users.length}.`);
    }

    user = users[0];
  } else {
    user = await db.collection("users").findOne({ email: emailArgument });
  }

  if (!user) {
    throw new Error("User account was not found.");
  }

  await db.collection("users").updateOne(
    { _id: user._id },
    {
      $set: {
        role: "admin",
        status: "active",
        updatedAt: new Date()
      }
    }
  );

  console.log(`Promoted ${String(user.email)} to active admin.`);
} finally {
  await client.close();
}
