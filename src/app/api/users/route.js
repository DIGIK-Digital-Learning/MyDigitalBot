import { withSessionReadAccess } from "@/lib/db/readAccess";
import { NextResponse } from "next/server";
import {
  createUserForOrg,
  deleteUserForOrg,
  getUsersInOrg,
  updateUserForOrg,
} from "@/lib/services/users/users.service";
import {
  handleApiError,
  requireOrgForUser,
  requireOwnedOrg,
} from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/auth/permissions";

/*
 * Utilizadores: a route lê o pedido, confirma o acesso e responde. As
 * regras (plano, assistentes, telefone, histórico) estão em
 * services/users/users.service.js.
 */

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);

    const orgId = Number(searchParams.get("orgId"));
    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const pageSize = Math.min(
      200,
      Math.max(1, Number(searchParams.get("pageSize") || 100)),
    );

    const orgAuth = await requireOwnedOrg(orgId, { permission: [PERMISSIONS.USERS_VIEW, PERMISSIONS.SEND_WHATSAPP, PERMISSIONS.SEND_TEAMS, PERMISSIONS.AUTOMATIONS_EDIT] });
    if (orgAuth.error) return orgAuth.error;

    return await withSessionReadAccess(orgAuth, async () => {
      const result = await getUsersInOrg(orgAuth.orgId, { page, pageSize });
      return NextResponse.json(result);
    });
  } catch (err) {
    return handleApiError(err, "Failed to load users");
  }
}

export async function POST(req) {
  try {
    const body = await req.json();
    const { name, organizationId } = body;

    if (!name || !organizationId) {
      return NextResponse.json(
        { error: "Missing required fields: name, organizationId" },
        { status: 400 },
      );
    }

    const orgAuth = await requireOwnedOrg(organizationId, { permission: PERMISSIONS.USERS_EDIT });
    if (orgAuth.error) return orgAuth.error;

    const newUser = await createUserForOrg(orgAuth, {
      name,
      phoneNumber: body.phoneNumber,
      phoneCountryCode: body.phoneCountryCode,
      phoneNational: body.phoneNational,
      assistantId: body.assistantId,
      assistantIds: body.assistantIds,
      email: body.email,
      teamsAadObjectId: body.teamsAadObjectId,
      teamsFromId: body.teamsFromId,
    });

    return NextResponse.json(newUser, { status: 201 });
  } catch (error) {
    if (error.code === "23505") {
      return NextResponse.json(
        { error: "User already exists (duplicate key)." },
        { status: 409 },
      );
    }

    return handleApiError(error, "Failed to create user");
  }
}

export async function PATCH(req) {
  try {
    const body = await req.json();

    if (!body.id) {
      return NextResponse.json(
        { error: "Missing required field: id" },
        { status: 400 },
      );
    }

    const orgAuth = await requireOrgForUser(body.id, { permission: PERMISSIONS.USERS_EDIT });
    if (orgAuth.error) return orgAuth.error;

    const updatedUser = await updateUserForOrg(orgAuth, {
      name: body.name,
      phoneNumber: body.phoneNumber,
      phoneCountryCode: body.phoneCountryCode,
      phoneNational: body.phoneNational,
      email: body.email,
      teamsAadObjectId: body.teamsAadObjectId,
      teamsFromId: body.teamsFromId,
      assistantId: body.assistantId,
      assistantIds: body.assistantIds,
      tagIds: body.tagIds,
    });

    return NextResponse.json(updatedUser);
  } catch (err) {
    return handleApiError(err, "Failed to update user");
  }
}

export async function DELETE(req) {
  try {
    const { searchParams } = new URL(req.url);
    const userId = Number(searchParams.get("id"));

    const orgAuth = await requireOrgForUser(userId, { permission: PERMISSIONS.USERS_DELETE });
    if (orgAuth.error) return orgAuth.error;

    await deleteUserForOrg(orgAuth);

    return NextResponse.json({ success: true });
  } catch (err) {
    return handleApiError(err, "Failed to delete user");
  }
}
