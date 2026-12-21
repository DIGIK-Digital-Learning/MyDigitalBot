import { NextResponse } from "next/server";
import {
  deleteUsersForOrg,
  setAssistantForUsers,
} from "@/lib/services/users/users.service";
import {
  handleApiError,
  requireOrgForUser,
  requireOwnedOrg,
} from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/auth/permissions";

/* Ações em massa da lista de utilizadores (services/users/users.service.js). */

export async function PATCH(req) {
  try {
    const { ids, assistantId, orgId, mode } = await req.json();
    const userIds = (ids || []).map(Number).filter(Boolean);

    if (!Array.isArray(ids) || userIds.length === 0) {
      return NextResponse.json({ error: "ids required" }, { status: 400 });
    }

    const orgAuth = await requireOwnedOrg(orgId, { permission: PERMISSIONS.USERS_EDIT });
    if (orgAuth.error) return orgAuth.error;

    await setAssistantForUsers(orgAuth, { userIds, assistantId, mode });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error, "Failed to update users");
  }
}

export async function DELETE(req) {
  try {
    const { ids } = await req.json();
    const userIds = (ids || []).map(Number).filter(Boolean);

    if (!Array.isArray(ids) || userIds.length === 0) {
      return NextResponse.json({ error: "ids required" }, { status: 400 });
    }

    const orgAuth = await requireOrgForUser(userIds[0], { permission: PERMISSIONS.USERS_DELETE });
    if (orgAuth.error) return orgAuth.error;

    return NextResponse.json(await deleteUsersForOrg(orgAuth, userIds));
  } catch (error) {
    return handleApiError(error, "Failed to delete users");
  }
}
