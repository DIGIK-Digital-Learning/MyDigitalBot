import { NextResponse } from "next/server";

import { handleApiError, parsePositiveInt } from "@/lib/auth/guards";
import { requirePlatformAdmin } from "@/lib/auth/platformAdmin";
import { connectOrganizationTeams } from "@/lib/services/plans/platformAdmin.service";

/* A DIGIK liga o Teams de uma organização à espera (#301). */
export async function POST(_req, { params }) {
  try {
    const auth = await requirePlatformAdmin();
    if (auth.error) return auth.error;

    const { id } = await params;
    const orgId = parsePositiveInt(id);
    if (!orgId) {
      return NextResponse.json(
        { error: "Invalid organization" },
        { status: 400 },
      );
    }

    const result = await connectOrganizationTeams({
      orgId,
      adminOrgId: auth.orgId,
    });

    if (result.error) {
      return NextResponse.json(
        { error: result.error, code: result.error },
        { status: result.error === "ORG_NOT_FOUND" ? 404 : 409 },
      );
    }

    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err, "Failed to connect Teams");
  }
}
