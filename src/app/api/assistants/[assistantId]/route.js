import { withSessionReadAccess } from "@/lib/db/readAccess";
import { NextResponse } from "next/server";

import {
  deleteAssistantForOrg,
  updateAssistantForOrg,
} from "@/lib/services/assistants/assistants.service";
import {
  cleanPatch,
  handleApiError,
  requireOrgForAssistant,
} from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/auth/permissions";

/*
 * O modelo, a temperature e o top_p já não se editam (#250): todos os
 * assistentes seguem o modelo da app (src/lib/openai/models.js).
 */
const ALLOWED_ASSISTANT_PATCH_FIELDS = ["name", "description", "instructions"];

export async function GET(_req, { params }) {
  try {
    const { assistantId } = await params;

    const orgAuth = await requireOrgForAssistant(assistantId, { permission: PERMISSIONS.ASSISTANTS_VIEW });

    if (orgAuth.error) {
      return orgAuth.error;
    }

    return await withSessionReadAccess(orgAuth, async () => {
      return NextResponse.json(
        {
          ...orgAuth.assistant,
          vectorStoreId: orgAuth.assistant.vector_store_id ?? null,
        },
        {
          status: 200,
        },
      );
    });
  } catch (err) {
    return handleApiError(err, "Failed to load assistant");
  }
}

export async function PATCH(req, { params }) {
  try {
    const { assistantId } = await params;

    const updates = await req.json();

    const orgAuth = await requireOrgForAssistant(assistantId, { permission: PERMISSIONS.ASSISTANTS_EDIT });

    if (orgAuth.error) {
      return orgAuth.error;
    }

    const patch = cleanPatch(updates, ALLOWED_ASSISTANT_PATCH_FIELDS);

    if (!Object.keys(patch).length) {
      return NextResponse.json(
        {
          error: "No valid fields provided to update.",
        },
        {
          status: 400,
        },
      );
    }

    const updated = await updateAssistantForOrg(orgAuth, patch);

    return NextResponse.json(
      {
        ...updated,

        vectorStoreId: updated.vector_store_id ?? null,
      },
      {
        status: 200,
      },
    );
  } catch (err) {
    return handleApiError(err, "Failed to update assistant");
  }
}

export async function DELETE(_req, { params }) {
  try {
    const { assistantId } = await params;

    const orgAuth = await requireOrgForAssistant(assistantId, { permission: PERMISSIONS.ASSISTANTS_DELETE });

    if (orgAuth.error) {
      return orgAuth.error;
    }

    /* Não há objeto Assistant na OpenAI: apaga-se só na base de dados. */
    await deleteAssistantForOrg(orgAuth);

    return new NextResponse(null, {
      status: 204,
    });
  } catch (err) {
    return handleApiError(err, "Failed to delete assistant");
  }
}
