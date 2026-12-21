import { NextResponse } from "next/server";

import {
  handleApiError,
  parsePositiveInt,
  requireOwnedOrg,
} from "@/lib/auth/guards";
import { ANY_MEMBER } from "@/lib/auth/permissions";
import { getPlanLimitsOverview } from "@/lib/services/plans/planUsage.service";

/**
 * O plano, os limites e quanto já está gasto, para os ecrãs mostrarem
 * contadores ("6 / 20" automações, "2 / 100" agendadas, "3 / 10" envios
 * de hoje em cada canal) e avisarem antes de enviar. Só o dono da organização os vê. Quem decide é sempre o servidor:
 * isto só ajuda o ecrã.
 */
export async function GET(req) {
  try {
    const orgId = parsePositiveInt(new URL(req.url).searchParams.get("orgId"));

    if (!orgId) {
      return NextResponse.json({ error: "Invalid organization id" }, { status: 400 });
    }

    const orgAuth = await requireOwnedOrg(orgId, { permission: ANY_MEMBER });
    if (orgAuth.error) return orgAuth.error;

    const overview = await getPlanLimitsOverview(orgAuth.orgId);

    return NextResponse.json(overview);
  } catch (err) {
    return handleApiError(err, "Failed to load plan limits");
  }
}
