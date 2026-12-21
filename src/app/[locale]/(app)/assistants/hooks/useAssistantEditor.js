"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

import { useConfirm } from "@/app/components/Confirm/ConfirmProvider";
import { useGlobalLoader } from "@/app/LoadingScreen/GlobalLoaderContext";

import { deleteAssistant, updateAssistant } from "../lib/assistants.api";

/* Editar e apagar o assistente escolhido. */
export default function useAssistantEditor({ selection, alerts, reloadPlanUsage }) {
  const translation = useTranslations();
  const confirm = useConfirm();
  const { startLoading, stopLoading } = useGlobalLoader();
  const { selected, setSelected, fetchOne, removeFromList } = selection;

  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  function startEdit() {
    setDraft(selected ? { ...selected } : null);
    setIsEditing(true);
  }

  function cancelEdit() {
    setIsEditing(false);
    setDraft(null);
  }

  // unified field changer — writes to draft while editing
  function handleChange(field, value) {
    if (isEditing) {
      setDraft((prev) => ({ ...(prev || {}), [field]: value }));
    } else {
      setSelected((prev) => ({ ...(prev || {}), [field]: value }));
    }
  }

  // save applies the draft
  async function handleSave() {
    if (!selected || !draft) return;
    setIsSaving(true);
    try {
      const { ok, error, statusText } = await updateAssistant(selected.id, {
        name: draft.name,
        description: draft.description,
        instructions: draft.instructions,
      });
      if (!ok) {
        if (await alerts.showLimitAlert(error)) return;
        await alerts.showError("save", error.error || statusText);
        return;
      }
      setIsEditing(false);
      setDraft(null);
      await fetchOne(selected.id);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete() {
    if (!selected) return;
    const ok = await confirm({
      title: translation("Delete.namedTitle", { name: selected.name }),
      message: translation("Delete.deleteMessage"),
      confirmText: translation("Common.delete"),
      cancelText: translation("Common.cancel"),
      tone: "danger",
    });
    if (!ok) return;
    startLoading();
    try {
      const result = await deleteAssistant(selected.id);
      if (!result.ok) {
        await alerts.showError("delete", result.error.error || result.statusText);
        return;
      }
      removeFromList(selected.id);
      reloadPlanUsage();
    } finally {
      stopLoading();
    }
  }

  return {
    isEditing,
    draft,
    isSaving,
    startEdit,
    cancelEdit,
    handleChange,
    handleSave,
    handleDelete,
  };
}
