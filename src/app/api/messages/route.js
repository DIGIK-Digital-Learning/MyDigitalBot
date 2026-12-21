import { withSessionReadAccess } from "@/lib/db/readAccess";
import { NextResponse } from "next/server";
import { getMessagesInThread } from "@/lib/services/conversations/conversations.service";
import { handleApiError, requireOrgForThread } from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/auth/permissions";

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const threadId = Number(searchParams.get("threadId"));

    const orgAuth = await requireOrgForThread(threadId, { permission: PERMISSIONS.USERS_VIEW });
    if (orgAuth.error) return orgAuth.error;

    return await withSessionReadAccess(orgAuth, async () => {
      const messages = await getMessagesInThread(orgAuth.threadId);
      return NextResponse.json({ messages });
    });
  } catch (err) {
    return handleApiError(err, "Failed to load messages");
  }
}
