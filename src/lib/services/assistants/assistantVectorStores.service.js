/**
 * Ficheiros de um assistente (vector store na OpenAI + registos locais).
 *
 * Não há objeto Assistant na OpenAI: a Responses API recebe o vector store
 * pela ferramenta file_search. Aqui ficam as regras (limite de ficheiros do
 * plano, ficheiros que pertencem ao store) e a ordem das operações entre a
 * OpenAI e a base de dados.
 *
 * Recusas: throwHttpError / throwHttpResponse; a route traduz.
 */
import { AUDIT_ACTIONS } from "@/lib/audit/auditEvents";
import { throwHttpError, throwHttpResponse } from "@/lib/http/httpErrors";
import {
  associateVectorStoreToDbAssistant,
  nullifyVectorStoreToDbAssistant,
} from "@/lib/repos/assistants/assistants.repo";
import { createDBFiles, deleteFileById } from "@/lib/repos/assistants/files.repo";
import {
  createDBStore,
  deleteStoreById,
  getStoreById,
  updateStoreName,
} from "@/lib/repos/assistants/store.repo";
import { recordAuditEvent } from "@/lib/services/audit/recordAuditEvent";
import {
  attachOpenAiFileToVectorStore,
  createOpenAiVectorStore,
  deleteOpenAiFile,
  deleteOpenAiVectorStoreAndFiles,
  detachOpenAiFileFromVectorStore,
  removeStagedAssistantFiles,
  updateOpenAiVectorStore,
  uploadOpenAiFilesFromStorage,
} from "@/lib/services/openai/openaiFiles.service";
import {
  getOrgLimits,
  hasRoomFor,
  limitKeepingCurrent,
  limitReachedBody,
} from "@/lib/services/plans/planLimits";

/** Forma do store que o ecrã recebe. */
export function serializeStore(store) {
  return {
    id: store.id,
    storeName: store.store_name,
    files: (store.file || []).map(({ id, name, size }) => ({
      id,
      name,
      size,
    })),
  };
}

/**
 * O store `storeId` do assistente de auth (requireOrgForAssistant). Um store
 * de outro assistente, ou inexistente, é "Not found".
 */
export async function getAssistantStore(auth, storeId) {
  if (Number(auth.assistant.vector_store_id) !== storeId) {
    throwHttpError("Not found", 404);
  }

  const store = await getStoreById(storeId);
  if (!store) throwHttpError("Not found", 404);

  return store;
}

/**
 * Cria o vector store do assistente com os primeiros ficheiros.
 * `storeName` e `files` já vêm validados pela route. As cópias de passagem
 * saem do Supabase no fim, também quando o pedido é recusado ou falha.
 */
export async function createAssistantVectorStore(auth, input) {
  try {
    return await createStoreWithFiles(auth, input);
  } finally {
    await removeStagedAssistantFiles(input.files, auth.orgId);
  }
}

async function createStoreWithFiles(auth, { storeName, files }) {
  /*
   * Ficheiros por assistente (#185), antes de enviar para a OpenAI: se for
   * recusado, nada é enviado nem pago.
   */
  const orgLimits = await getOrgLimits(auth.orgId);
  if (!hasRoomFor(orgLimits.limits.filesPerAssistant, 0, files.length)) {
    throwHttpResponse(
      limitReachedBody("ASSISTANT_FILE_LIMIT_REACHED", "filesPerAssistant", orgLimits),
      409,
    );
  }

  const { fileIds: uploadedOpenAiIds, fileRows: fileRowsForDb } =
    await uploadOpenAiFilesFromStorage(files, auth.orgId);

  const oaiStore = await createOpenAiVectorStore(storeName, uploadedOpenAiIds);
  if (!oaiStore?.id) {
    throw new Error("OpenAI did not return a vector store ID");
  }

  const dbStore = await createDBStore(
    {
      name: oaiStore.name || storeName,
      open_ai_id: oaiStore.id,
    },
    fileRowsForDb,
  );

  /* A Responses API recebe este store por file_search: basta associá-lo. */
  await associateVectorStoreToDbAssistant(auth.assistantId, dbStore.id);

  await recordAuditEvent(auth, {
    action: AUDIT_ACTIONS.ASSISTANT_FILES_ADDED,
    entityId: auth.assistantId,
    entityLabel: auth.assistant?.name,
    details: {
      storeId: dbStore.id,
      storeName: dbStore.store_name,
      fileCount: fileRowsForDb.length,
      fileNames: fileRowsForDb.map((file) => file.name),
    },
  });

  return dbStore;
}

/** Desfaz o que já foi enviado para a OpenAI quando a edição falha a meio. */
async function cleanupNewOpenAiFiles(vectorStoreId, fileIds = [], attachedFileIds = []) {
  for (const fileId of attachedFileIds) {
    try {
      await detachOpenAiFileFromVectorStore(vectorStoreId, fileId);
    } catch (error) {
      console.error(`[Vector Store PATCH] failed to detach new file ${fileId}:`, error);
    }
  }

  for (const fileId of fileIds) {
    try {
      await deleteOpenAiFile(fileId);
    } catch (error) {
      console.error(`[Vector Store PATCH] failed to clean up new file ${fileId}:`, error);
    }
  }
}

/**
 * Acrescenta e tira ficheiros e muda o nome. `files` e `removedFileIds` já
 * vêm validados como arrays pela route; `storeName` undefined mantém o nome.
 * As cópias de passagem saem do Supabase no fim, como na criação.
 */
export async function updateAssistantStore(auth, target, changes) {
  try {
    return await applyStoreChanges(auth, target, changes);
  } finally {
    await removeStagedAssistantFiles(changes.files, auth.orgId);
  }
}

async function applyStoreChanges(
  auth,
  { storeId, store },
  { files, removedFileIds: rawRemovedFileIds, storeName: rawStoreName },
) {
  const storeFiles = store.file || [];
  const filesById = new Map(storeFiles.map((file) => [Number(file.id), file]));

  const removedFileIds = [...new Set(rawRemovedFileIds.map((fileId) => Number(fileId)))];

  if (
    removedFileIds.some(
      (fileId) => !Number.isInteger(fileId) || fileId <= 0 || !filesById.has(fileId),
    )
  ) {
    throwHttpError("One or more files do not belong to this vector store", 404);
  }

  /*
   * Ficheiros por assistente (#185). Quem já estava acima do limite pode
   * trocar ficheiros sem passar do total que já tinha.
   */
  const orgLimits = await getOrgLimits(auth.orgId);
  const keptFiles = storeFiles.length - removedFileIds.length;
  const filesLimit = limitKeepingCurrent(orgLimits.limits.filesPerAssistant, storeFiles.length);

  if (files.length > 0 && !hasRoomFor(filesLimit, keptFiles, files.length)) {
    throwHttpResponse(
      {
        ...limitReachedBody("ASSISTANT_FILE_LIMIT_REACHED", "filesPerAssistant", orgLimits),
        limit: filesLimit,
      },
      409,
    );
  }

  const storeName =
    rawStoreName === undefined
      ? String(store.store_name || "").trim()
      : typeof rawStoreName === "string"
        ? rawStoreName.trim()
        : "";

  if (!storeName) {
    throwHttpError("Vector store name is required", 400);
  }

  const openAiStoreId = String(store.open_ai_id || "").trim();
  if (!openAiStoreId) {
    throw new Error("Vector store has no OpenAI vector store ID");
  }

  let uploadedOpenAiIds = [];
  const attachedOpenAiIds = [];

  try {
    const uploaded = await uploadOpenAiFilesFromStorage(files, auth.orgId);
    uploadedOpenAiIds = uploaded.fileIds;

    for (const fileId of uploadedOpenAiIds) {
      await attachOpenAiFileToVectorStore(openAiStoreId, fileId);
      attachedOpenAiIds.push(fileId);
    }

    for (const fileId of removedFileIds) {
      const existingFile = filesById.get(fileId);
      // The local row is only removed after the OpenAI resource is detached.
      await detachOpenAiFileFromVectorStore(openAiStoreId, existingFile.open_ai_id);
      await deleteOpenAiFile(existingFile.open_ai_id);
    }

    if (storeName !== String(store.store_name || "").trim()) {
      await updateOpenAiVectorStore(openAiStoreId, { name: storeName });
      await updateStoreName(storeId, storeName);
    }

    if (uploaded.fileRows.length) {
      await createDBFiles(uploaded.fileRows, storeId);
    }

    for (const fileId of removedFileIds) {
      await deleteFileById(fileId);
    }
  } catch (error) {
    await cleanupNewOpenAiFiles(openAiStoreId, uploadedOpenAiIds, attachedOpenAiIds);
    throw error;
  }

  return (await getStoreById(storeId)) || store;
}

/**
 * Apaga o store do assistente: primeiro solta-o do assistente, depois limpa
 * a OpenAI (uma falha aqui não impede o resto) e por fim os registos locais.
 */
export async function deleteAssistantStore(auth, { storeId, store }) {
  const openAiFileIds = (store.file ?? []).map((file) => file.open_ai_id).filter(Boolean);

  await nullifyVectorStoreToDbAssistant(auth.assistantId);

  try {
    await deleteOpenAiVectorStoreAndFiles(store.open_ai_id, openAiFileIds);
  } catch (err) {
    console.error("[Vector Store DELETE] OpenAI cleanup failed:", err);
  }

  for (const file of store.file ?? []) {
    await deleteFileById(file.id);
  }

  await deleteStoreById(storeId);

  await recordAuditEvent(auth, {
    action: AUDIT_ACTIONS.ASSISTANT_FILES_REMOVED,
    entityId: auth.assistantId,
    entityLabel: auth.assistant?.name,
    details: {
      storeId,
      storeName: store.store_name,
      fileCount: (store.file ?? []).length,
      fileNames: (store.file ?? []).map((file) => file.name),
    },
  });
}
