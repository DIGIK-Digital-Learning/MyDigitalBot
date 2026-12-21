import { NextResponse } from "next/server";

import { requireOrgForAssistant, handleApiError } from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/auth/permissions";
import {
  createAssistantVectorStore,
  serializeStore,
} from "@/lib/services/assistants/assistantVectorStores.service";

export async function POST(req, ctx) {
  try {
    const { assistantId } = await ctx.params;

    /*
     * =========================================================
     * AUTHORIZE ASSISTANT
     * =========================================================
     *
     * Ensures:
     *
     * - Assistant exists
     * - Logged-in user owns its organization
     */
    const auth = await requireOrgForAssistant(assistantId, { permission: PERMISSIONS.ASSISTANTS_EDIT });

    if (auth.error) {
      return auth.error;
    }

    const { storeName, files } = await req.json();

    if (typeof storeName !== "string" || !storeName.trim()) {
      return NextResponse.json(
        {
          error: "Vector store name is required",
        },
        {
          status: 400,
        },
      );
    }

    if (!Array.isArray(files) || files.length === 0) {
      return NextResponse.json(
        {
          error: "At least one file is required",
        },
        {
          status: 400,
        },
      );
    }

    const dbStore = await createAssistantVectorStore(auth, {
      storeName: storeName.trim(),
      files,
    });

    return NextResponse.json(serializeStore(dbStore), { status: 201 });
  } catch (err) {
    return handleApiError(err, "Failed to create vector store");
  }
}
