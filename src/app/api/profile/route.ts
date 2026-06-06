import { errorResponse, json, readJson } from "@/lib/server/api";
import { requireAcceptedCoachClient } from "@/lib/server/access";
import { requireUser } from "@/lib/server/auth";
import { getDb } from "@/lib/server/mongodb";
import { serializeClientProfile } from "@/lib/server/serializers";
import { normalizeClientProfile } from "@/lib/server/validation";

export async function GET() {
  try {
    const user = await requireUser();

    if (user.role !== "client") {
      throw Object.assign(new Error("Client profile access required."), { status: 403 });
    }

    const db = await getDb();
    const document = await db.collection("users").findOne(
      { uid: user.uid },
      { projection: { clientProfile: 1, name: 1 } }
    );
    const profile = serializeClientProfile(document?.clientProfile, user.name);

    return json({ profile });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireUser();

    if (user.role !== "client" || user.status === "disabled") {
      throw Object.assign(new Error("Active client access required."), { status: 403 });
    }

    const body = await readJson<unknown>(request);
    const profile = normalizeClientProfile(body);
    const db = await getDb();

    if (profile.assignedCoach) {
      await requireAcceptedCoachClient(db, profile.assignedCoach, user.email);
    }

    await db.collection("users").updateOne(
      { uid: user.uid, role: "client" },
      {
        $set: {
          name: profile.name,
          clientProfile: profile,
          updatedAt: new Date()
        }
      }
    );

    return json({ profile });
  } catch (error) {
    return errorResponse(error);
  }
}
