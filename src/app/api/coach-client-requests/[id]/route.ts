import { errorResponse, json, readJson } from "@/lib/server/api";
import { requireUser } from "@/lib/server/auth";
import { getDb } from "@/lib/server/mongodb";
import { connectionStatusSchema, parseWithSchema } from "@/lib/server/validation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();

    if (user.role !== "client" || user.status === "disabled") {
      throw Object.assign(new Error("Client access required."), { status: 403 });
    }

    const { id } = await context.params;
    const body = parseWithSchema(connectionStatusSchema, await readJson<unknown>(request));

    const db = await getDb();
    const existingRequest = await db.collection("coachClientRequests").findOne({ id });

    if (!existingRequest) {
      throw Object.assign(new Error("Coach request not found."), { status: 404 });
    }

    if (user.role !== "client" || existingRequest.clientEmail !== user.email) {
      throw Object.assign(new Error("You cannot update this request."), { status: 403 });
    }

    await db.collection("coachClientRequests").updateOne(
      { id },
      {
        $set: {
          status: body.status,
          updatedAt: new Date()
        }
      }
    );

    return json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
