"use client";

import { useCallback, useState } from "react";
import { useTranslations } from "next-intl";

import { useConfirm } from "@/app/components/Confirm/ConfirmProvider";
import { useGlobalLoader } from "@/app/LoadingScreen/GlobalLoaderContext";

import {
  createAssistantStore,
  deleteAssistantStore,
  updateAssistantStore,
} from "../lib/assistants.api";
import { stageAssistantFiles } from "../lib/assistants.storage";

/*
 * Rascunho da coleção de ficheiros: a coleção nova (nome e ficheiros) e a
 * edição da existente. `resetEdit` é estável, para o detalhe a chamar
 * sempre que volta a carregar.
 */
export function useVectorStoreDraft() {
  const [vsName, setVsName] = useState("");
  const [vsFiles, setVsFiles] = useState([]);
  const [isEditing, setIsEditing] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [editFiles, setEditFiles] = useState([]);
  const [removedFileIds, setRemovedFileIds] = useState([]);

  const resetEdit = useCallback(() => {
    setIsEditing(false);
    setDraftName("");
    setEditFiles([]);
    setRemovedFileIds([]);
  }, []);

  return {
    vsName,
    setVsName,
    vsFiles,
    setVsFiles,
    isEditing,
    setIsEditing,
    draftName,
    setDraftName,
    editFiles,
    setEditFiles,
    removedFileIds,
    setRemovedFileIds,
    resetEdit,
  };
}

/* Criar, editar e apagar a coleção de ficheiros do assistente escolhido. */
export function useVectorStoreActions({ draft, selection, orgId, supabase, alerts }) {
  const translation = useTranslations();
  const confirm = useConfirm();
  const { startLoading, stopLoading } = useGlobalLoader();
  const { selected, vectorStore, fetchOne } = selection;

  const [isSaving, setIsSaving] = useState(false);

  /* Envia para o Storage e traduz os erros do envio. */
  async function stageFiles(files) {
    try {
      return await stageAssistantFiles(supabase, {
        orgId,
        assistantId: selected.id,
        files,
      });
    } catch (error) {
      if (error?.code === "fileType") {
        throw new Error(translation("Assistants.errors.fileType"));
      }
      if (error?.code === "upload") {
        throw new Error(
          translation("Assistants.errors.upload", { detail: error.detail }),
        );
      }
      throw error;
    }
  }

  async function handleCreate() {
    if (!selected) return;
    if (!draft.vsName.trim() || draft.vsFiles.length === 0) return;

    startLoading();
    try {
      const uploaded = await stageFiles(draft.vsFiles);

      const { ok, error } = await createAssistantStore(selected.id, {
        storeName: draft.vsName,
        files: uploaded,
      });
      if (!ok) {
        if (await alerts.showLimitAlert(error)) return;
        await alerts.showError("createCollection", error.error);
        return;
      }
      draft.setVsName("");
      draft.setVsFiles([]);
      await fetchOne(selected.id);
    } catch (error) {
      await alerts.showError("loadFiles", error?.message);
    } finally {
      stopLoading();
    }
  }

  function beginEdit() {
    if (!vectorStore) return;

    draft.setDraftName(vectorStore.storeName || "");
    draft.setEditFiles([]);
    draft.setRemovedFileIds([]);
    draft.setIsEditing(true);
  }

  function toggleFileRemoval(fileId) {
    const normalizedId = Number(fileId);

    draft.setRemovedFileIds((previous) =>
      previous.includes(normalizedId)
        ? previous.filter((id) => id !== normalizedId)
        : [...previous, normalizedId],
    );
  }

  async function handleUpdate() {
    if (!selected || !vectorStore || !selected.vectorStoreId) return;

    if (!draft.draftName.trim()) return;

    setIsSaving(true);
    startLoading();

    try {
      const uploaded = await stageFiles(draft.editFiles);
      const { ok, error } = await updateAssistantStore(
        selected.id,
        selected.vectorStoreId,
        {
          storeName: draft.draftName.trim(),
          files: uploaded,
          removedFileIds: draft.removedFileIds,
        },
      );

      if (!ok) {
        if (await alerts.showLimitAlert(error)) return;
        await alerts.showError("updateCollection", error.error);
        return;
      }

      draft.resetEdit();
      await fetchOne(selected.id);
    } catch (error) {
      await alerts.showError("updateCollection", error?.message);
    } finally {
      setIsSaving(false);
      stopLoading();
    }
  }

  async function handleDelete() {
    if (!selected || !selected.vectorStoreId) return;
    const ok = await confirm({
      title: translation("Delete.title"),
      message: translation("Delete.deleteMessage"),
      confirmText: translation("Common.delete"),
      cancelText: translation("Common.cancel"),
      tone: "danger",
    });

    if (!ok) return;
    startLoading();
    try {
      const result = await deleteAssistantStore(selected.id, selected.vectorStoreId);
      if (!result.ok) {
        await alerts.showError(
          "deleteCollection",
          result.error.message || result.statusText,
        );
        return;
      }
      await fetchOne(selected.id);
    } finally {
      stopLoading();
    }
  }

  return {
    isSaving,
    handleCreate,
    beginEdit,
    toggleFileRemoval,
    cancelEdit: draft.resetEdit,
    handleUpdate,
    handleDelete,
  };
}
