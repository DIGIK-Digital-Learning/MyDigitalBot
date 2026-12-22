export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { handleApiError, requireOwnedOrg } from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { importUsersForOrg } from "@/lib/services/users/userImport.service";

/* As regras do import estão em services/users/userImport.service.js. */

export async function POST(req) {
  try {
    const { organizationId, users } = await req.json();

    if (!organizationId || !Array.isArray(users)) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    const orgId = Number(organizationId);

    if (!Number.isInteger(orgId) || orgId <= 0) {
      return NextResponse.json(
        { error: "Invalid organizationId" },
        { status: 400 },
      );
    }

    const orgAuth = await requireOwnedOrg(orgId, { permission: PERMISSIONS.USERS_IMPORT });
    if (orgAuth.error) return orgAuth.error;

    return NextResponse.json(await importUsersForOrg(orgAuth, users));
  } catch (error) {
    return handleApiError(error, "Import failed");
  }
}
