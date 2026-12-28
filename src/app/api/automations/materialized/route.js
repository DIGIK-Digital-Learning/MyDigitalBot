import { NextResponse } from "next/server";

import { handleApiError, requireOwnedOrg } from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { listMaterializedRuns } from "@/lib/services/automations/automationRuns.service";

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);

    const orgId = Number(searchParams.get("orgId"));
    const limit = Math.min(500, Math.max(1, Number(searchParams.get("limit") || 100)));

    const orgAuth = await requireOwnedOrg(orgId, { permission: PERMISSIONS.AUTOMATIONS_VIEW });
    if (orgAuth.error) return orgAuth.error;

    if (!orgId) {
      return NextResponse.json({ error: "Missing orgId" }, { status: 400 });
    }

    return NextResponse.json({ items: await listMaterializedRuns(orgAuth, { limit }) });
  } catch (error) {
    return handleApiError(error, "Failed to load automation runs");
  }
}
