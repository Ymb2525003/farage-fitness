import { ObjectId } from "mongodb";

import { errorResponse, json, readJson } from "@/lib/server/api";
import { requireAdmin, requireUser } from "@/lib/server/auth";
import {
  escapeHtml,
  publicAppUrl,
  sendEmailWithoutBreakingPrimaryAction
} from "@/lib/server/email";
import { getDb } from "@/lib/server/mongodb";
import { serializeCoachClientRequest } from "@/lib/server/serializers";
import { coachClientRequestSchema, parseWithSchema } from "@/lib/server/validation";

export async function GET() {
  try {
    const user = await requireUser();
    const db = await getDb();
    const filter = user.role === "admin" ? { coachEmail: user.email } : { clientEmail: user.email };
    const requests = await db
      .collection("coachClientRequests")
      .find(filter)
      .sort({ createdAt: -1 })
      .toArray();

    return json({ connections: requests.map(serializeCoachClientRequest) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireAdmin();
    const draft = parseWithSchema(
      coachClientRequestSchema,
      await readJson<unknown>(request)
    );
    const clientEmail = draft.clientEmail;

    const db = await getDb();
    const existingClient = await db.collection("users").findOne({ email: clientEmail });

    if (existingClient?.role === "admin" || clientEmail === admin.email) {
      throw Object.assign(new Error("A coach cannot invite another coach account."), {
        status: 400
      });
    }

    const existingOpenRequest = await db.collection("coachClientRequests").findOne({
      coachEmail: admin.email,
      clientEmail,
      status: { $in: ["pending", "accepted"] }
    });

    if (existingOpenRequest) {
      return json({ id: String(existingOpenRequest.id) });
    }

    const document = {
      id: new ObjectId().toHexString(),
      coachEmail: admin.email,
      coachName: draft.coachName || admin.name,
      clientEmail,
      status: "pending",
      createdAt: new Date(),
      updatedAt: new Date()
    };

    await db.collection("coachClientRequests").insertOne(document);
    const appUrl = publicAppUrl(request);
    await sendEmailWithoutBreakingPrimaryAction({
      to: clientEmail,
      subject: `${admin.name} invited you to Faraga Fitness`,
      text: `${admin.name} sent you a fitness intake request. Register or sign in at ${appUrl} using ${clientEmail}.`,
      html: `<p>${escapeHtml(
        admin.name
      )} sent you a fitness intake request.</p><p>Register or sign in to Faraga Fitness using <strong>${escapeHtml(
        clientEmail
      )}</strong>, then complete the intake form from your dashboard.</p><p><a href="${escapeHtml(
        appUrl
      )}">Open Faraga Fitness</a></p>`,
      idempotencyKey: `intake-invitation-${document.id}`
    });

    return json({ id: document.id });
  } catch (error) {
    return errorResponse(error);
  }
}
