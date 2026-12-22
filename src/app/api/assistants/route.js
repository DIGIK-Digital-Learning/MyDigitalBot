import { withSessionReadAccess } from "@/lib/db/readAccess";
import { NextResponse } from "next/server";

import {
  createAssistantForOrg,
  getAssistantsInOrg,
} from "@/lib/services/assistants/assistants.service";
import {
  handleApiError,
  requireOwnedOrg,
  parsePositiveInt,
} from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/auth/permissions";

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);

    const orgId = parsePositiveInt(searchParams.get("orgId"));

    if (!orgId) {
      return NextResponse.json(
        {
          error: "Invalid organization id",
        },
        {
          status: 400,
        },
      );
    }

    /*
     * Ensure the logged-in user owns
     * this organization.
     */
    const orgAuth = await requireOwnedOrg(orgId, { permission: [PERMISSIONS.ASSISTANTS_VIEW, PERMISSIONS.USERS_EDIT, PERMISSIONS.SEND_WHATSAPP, PERMISSIONS.SEND_TEAMS, PERMISSIONS.AUTOMATIONS_EDIT] });

    if (orgAuth.error) {
      return orgAuth.error;
    }

    return await withSessionReadAccess(orgAuth, async () => {
      const assistants = await getAssistantsInOrg(orgAuth.orgId);

      return NextResponse.json(assistants, {
        status: 200,
      });
    });
  } catch (err) {
    return handleApiError(err, "Failed to load assistants");
  }
}

export async function POST(req) {
  try {
    const body = await req.json();

    const orgId = parsePositiveInt(body?.organizationId);

    if (!orgId) {
      return NextResponse.json(
        {
          error: "Invalid organization id",
        },
        {
          status: 400,
        },
      );
    }

    const orgAuth = await requireOwnedOrg(orgId, { permission: PERMISSIONS.ASSISTANTS_EDIT });

    if (orgAuth.error) {
      return orgAuth.error;
    }

    const name = typeof body?.name === "string" ? body.name.trim() : "";

    if (!name) {
      return NextResponse.json(
        {
          error: "Assistant name is required",
        },
        {
          status: 400,
        },
      );
    }

    const assistant = await createAssistantForOrg(orgAuth, {
      name,
      description: body.description,
      instructions: body.instructions,
    });

    return NextResponse.json(assistant, {
      status: 201,
    });
  } catch (err) {
    return handleApiError(err, "Failed to create assistant");
  }
}
