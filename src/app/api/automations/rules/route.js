import { withSessionReadAccess } from "@/lib/db/readAccess";
import { NextResponse } from "next/server";
import { requireOwnedOrg } from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/auth/permissions";
import {
  createAutomationRuleForOrg,
  getOrgAutomationRules,
} from "@/lib/services/automations/automationRules.service";

function normalizeAssistantId(value) {
  if (value === "" || value === undefined || value === null) return null;
  return Number(value);
}

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const orgId = Number(searchParams.get("orgId"));

    if (!orgId) {
      return NextResponse.json({ error: "Missing orgId" }, { status: 400 });
    }

    const orgAuth = await requireOwnedOrg(orgId, { permission: PERMISSIONS.AUTOMATIONS_VIEW });
    if (orgAuth.error) return orgAuth.error;

    return await withSessionReadAccess(orgAuth, async () => {
      const items = await getOrgAutomationRules(orgAuth.orgId);

      return NextResponse.json({ items });
    });
  } catch (error) {
    return NextResponse.json(
      { error: error?.message || String(error) },
      { status: 500 },
    );
  }
}

export async function POST(req) {
  try {
    const body = await req.json();

    const organizationId = Number(body.organization_id);
    const assistantId = normalizeAssistantId(body.assistant_id);
    const isActive = body.is_active ?? true;
    const triggerType = body.trigger_type;
    const channel = body.channel;

    if (!organizationId || !body.name || !triggerType || !channel) {
      return NextResponse.json(
        {
          error:
            "Missing required fields: organization_id, name, trigger_type, channel",
        },
        { status: 400 },
      );
    }

    const orgAuth = await requireOwnedOrg(organizationId, { permission: PERMISSIONS.AUTOMATIONS_EDIT });
    if (orgAuth.error) return orgAuth.error;

    const row = await createAutomationRuleForOrg(orgAuth, {
      name: body.name,
      triggerType,
      channel,
      assistantId,
      isActive,
      delayMinutes: body.delay_minutes,
      payload: body.payload,
    });

    return NextResponse.json(row, { status: 201 });
  } catch (error) {
    /* Recusa com corpo próprio (limite do plano, Demo, canal), do service. */
    if (error?.responseBody) {
      return NextResponse.json(error.responseBody, { status: error.status });
    }

    const status =
      error?.status || (error?.code === "INACTIVITY_RULE_CONFLICT" ? 409 : 500);

    return NextResponse.json(
      { error: error?.message || String(error) },
      { status },
    );
  }
}
