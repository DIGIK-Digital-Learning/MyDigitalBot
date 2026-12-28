import { NextResponse } from "next/server";

import { handleApiError, requireOrgForUser } from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { changeTagsOfUsers } from "@/lib/services/users/tags.service";

/* Tags de vários utilizadores: { ids, tagIds, op: "add" | "remove" | "set" }. */
export async function POST(req) {
  try {
    const { ids = [], tagIds = [], op = "add" } = await req.json();

    const userIds = ids.map(Number).filter(Boolean);
    const tagIdsNum = tagIds.map(Number).filter(Boolean);

    if (!userIds.length) {
      return NextResponse.json({ error: "ids required" }, { status: 400 });
    }

    if (!tagIdsNum.length && op !== "set") {
      return NextResponse.json({ error: "tagIds required" }, { status: 400 });
    }

    const orgAuth = await requireOrgForUser(userIds[0], { permission: PERMISSIONS.USERS_EDIT });
    if (orgAuth.error) return orgAuth.error;

    await changeTagsOfUsers(orgAuth, { userIds, tagIds: tagIdsNum, op });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error, "Failed to update user tags");
  }
}
