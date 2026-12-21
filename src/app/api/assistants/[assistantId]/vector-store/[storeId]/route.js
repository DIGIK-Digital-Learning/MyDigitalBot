import { withSessionReadAccess } from "@/lib/db/readAccess";
import { NextResponse } from "next/server";
import { requireOrgForAssistant, handleApiError } from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/auth/permissions";
import {
  deleteAssistantStore,
  getAssistantStore,
  serializeStore,
  updateAssistantStore,
} from "@/lib/services/assistants/assistantVectorStores.service";

/*
 * Ficheiros de um assistente: ver, editar (acrescentar, tirar, mudar o
 * nome) e apagar. As regras e a ordem das operações entre a OpenAI e a base
 * de dados estão em assistantVectorStores.service.js.
 */

function parseStoreId(storeId) {
  const sId = Number(storeId);
  return Number.isInteger(sId) && sId > 0 ? sId : null;
}

function invalidStoreId() {
  return NextResponse.json({ error: "Invalid store id" }, { status: 400 });
}

/* =========================================================
   GET VECTOR STORE
   ========================================================= */

export async function GET(_req, { params }) {
  try {
    const { assistantId, storeId } = await params;

    const auth = await requireOrgForAssistant(assistantId, { permission: PERMISSIONS.ASSISTANTS_VIEW });
    if (auth.error) {
      return auth.error;
    }

    return await withSessionReadAccess(auth, async () => {
      const sId = parseStoreId(storeId);
      if (!sId) return invalidStoreId();

      const store = await getAssistantStore(auth, sId);

      return NextResponse.json(serializeStore(store), { status: 200 });
    });
  } catch (err) {
    return handleApiError(err, "Failed to load vector store");
  }
}

/* =========================================================
   UPDATE VECTOR STORE
   ========================================================= */

export async function PATCH(req, { params }) {
  try {
    const { assistantId, storeId } = await params;

    const auth = await requireOrgForAssistant(assistantId, { permission: PERMISSIONS.ASSISTANTS_EDIT });
    if (auth.error) {
      return auth.error;
    }

    const sId = parseStoreId(storeId);
    if (!sId) return invalidStoreId();

    const store = await getAssistantStore(auth, sId);

    const body = await req.json();
    const files = body?.files ?? [];
    const removedFileIds = body?.removedFileIds ?? [];

    if (!Array.isArray(files)) {
      return NextResponse.json({ error: "Files must be an array" }, { status: 400 });
    }

    if (!Array.isArray(removedFileIds)) {
      return NextResponse.json(
        { error: "removedFileIds must be an array" },
        { status: 400 },
      );
    }

    const updatedStore = await updateAssistantStore(
      auth,
      { storeId: sId, store },
      { files, removedFileIds, storeName: body?.storeName },
    );

    return NextResponse.json(serializeStore(updatedStore), { status: 200 });
  } catch (err) {
    return handleApiError(err, "Failed to update vector store");
  }
}

/* =========================================================
   DELETE VECTOR STORE
   ========================================================= */

export async function DELETE(_req, { params }) {
  try {
    const { assistantId, storeId } = await params;

    const auth = await requireOrgForAssistant(assistantId, { permission: PERMISSIONS.ASSISTANTS_EDIT });
    if (auth.error) {
      return auth.error;
    }

    const sId = parseStoreId(storeId);
    if (!sId) return invalidStoreId();

    const store = await getAssistantStore(auth, sId);

    await deleteAssistantStore(auth, { storeId: sId, store });

    return NextResponse.json(
      { message: "Vector store and files deleted" },
      { status: 200 },
    );
  } catch (err) {
    return handleApiError(err, "Failed to delete vector store");
  }
}
