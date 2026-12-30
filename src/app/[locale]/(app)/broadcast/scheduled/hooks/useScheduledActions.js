"use client";

import { useState } from "react";

import { parseQuestionOptions } from "@/lib/questions/questionOptions";
import { whatsappUnsupportedFile } from "@/lib/uploads/broadcastMedia";

import {
  closeMessageChain,
  deleteScheduledBroadcast,
  removeChainStep,
  updateChainStep,
  updateScheduledBroadcast,
} from "../lib/scheduled.api";
import { uniqueRecipients } from "../lib/recipient.helpers";
import {
  buildScheduledIso,
  canDeleteItem,
  getScheduledGroups,
  normalizeBroadcast,
} from "../lib/scheduled.helpers";
import {
  buildEditRequestBody,
  buildEditedPayload,
} from "../lib/scheduledEdit.helpers";

/*
 * O que se faz a partir da tabela e das janelas: guardar a edição, eliminar,
 * cancelar ou parar uma sequência, e tirar ou editar uma mensagem dela.
 */
export default function useScheduledActions({
  orgId,
  translation,
  showAlert,
  confirm,
  list,
  modals,
  reloadPlanUsage,
}) {
  const t = translation;
  const { setItems, setError, loadItems } = list;
  const { editingItem, closeEditModal, editingStep, closeStepModal } = modals;

  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [closingChainId, setClosingChainId] = useState(null);
  const [removingStepKey, setRemovingStepKey] = useState(null);
  const [savingStep, setSavingStep] = useState(false);

  async function showInvalidForm(message) {
    setError(t("Errors.invalidForm"));

    await showAlert({
      title: t("Alerts.invalidForm.title"),
      message,
      tone: "warning",
    });
  }

  async function handleSaveEdit(formData) {
    if (!editingItem) return;

    const scheduledIso = buildScheduledIso(
      formData.date,
      formData.hour,
      formData.minute,
    );

    const recipients = uniqueRecipients(formData.recipients, formData.channel);

    /*
     * Nas perguntas valida-se a pergunta (as mesmas regras do envio) e a
     * mensagem fica vazia; nas outras mensagens, o texto é obrigatório.
     */
    const questionResult = formData.question
      ? parseQuestionOptions({ question: formData.question })
      : null;

    if (questionResult?.error) {
      await showInvalidForm(questionResult.error);
      return;
    }

    if ((!questionResult && !formData.message.trim()) || !scheduledIso) {
      await showInvalidForm(t("Alerts.invalidForm.message"));
      return;
    }

    /* Nas mensagens para grupos do Teams (#166) não há colaboradores. */
    const groupItems = getScheduledGroups(editingItem);

    if (!groupItems && !recipients.length) {
      await showInvalidForm(t("Alerts.invalidForm.noRecipients"));
      return;
    }

    /* Vídeo ou documento no WhatsApp (#338): tira-se para guardar. */
    const unsupportedFile =
      formData.channel === "whatsapp" && formData.status !== "cancelled"
        ? whatsappUnsupportedFile(formData.files)
        : null;

    if (unsupportedFile) {
      await showAlert({
        title: t("Alerts.saveError.title"),
        message: t("Alerts.saveError.whatsappFile", {
          name: unsupportedFile.name,
        }),
        tone: "warning",
      });
      return;
    }

    setSaving(true);
    setError("");

    try {
      const payload = buildEditedPayload({
        previousPayload: editingItem.payload,
        formData,
        recipients,
        question: questionResult?.question ?? null,
        isGroupMessage: Boolean(groupItems),
      });

      const { status, ok, data } = await updateScheduledBroadcast(
        editingItem.id,
        buildEditRequestBody({ scheduledIso, formData, payload }),
      );

      /* Entretanto a mensagem foi enviada (ou está a ser): já não se edita. */
      if (status === 409) {
        closeEditModal();
        loadItems();

        await showAlert({
          title: t("Alerts.saveConflict.title"),
          message: t("Alerts.saveConflict.message"),
          tone: "warning",
        });

        return;
      }

      if (!ok) {
        throw new Error(data?.error || "Failed to update scheduled broadcast.");
      }

      const normalized = normalizeBroadcast(data.item);

      setItems((prev) =>
        prev.map((item) =>
          item.id === normalized.id
            ? /* A resposta da edição não traz o email de quem criou. */
              { ...normalized, createdBy: item.createdBy }
            : item,
        ),
      );

      closeEditModal();

      await showAlert({
        title: t("Alerts.saveSuccess.title"),
        message: t("Alerts.saveSuccess.message"),
        tone: "success",
      });
    } catch (err) {
      console.warn("[Scheduled] save edit error:", err);

      setError(t("Errors.save"));

      await showAlert({
        title: t("Alerts.saveError.title"),
        message: t("Alerts.saveError.message"),
        tone: "danger",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item) {
    if (!canDeleteItem(item)) return;

    const confirmed = await confirm({
      title: t("Delete.title"),
      message: t("Delete.deleteMessage"),
      confirmText: t("Delete.delete"),
      cancelText: t("Delete.cancel"),
      tone: "danger",
    });

    if (!confirmed) return;

    setDeletingId(item.id);
    setError("");

    try {
      const { ok, data } = await deleteScheduledBroadcast(item.id);

      if (!ok) {
        throw new Error(data?.error || "Failed to delete scheduled broadcast");
      }

      setItems((prev) => prev.filter((row) => row.id !== item.id));
      modals.forgetItem(item.id);

      await showAlert({
        title: t("Alerts.deleteSuccess.title"),
        message: t("Alerts.deleteSuccess.message"),
        tone: "success",
      });
    } catch (err) {
      console.warn("[Scheduled] delete error:", err);

      setError(t("Errors.delete"));

      await showAlert({
        title: t("Alerts.deleteError.title"),
        message: t("Alerts.deleteError.message"),
        tone: "danger",
      });
    } finally {
      setDeletingId(null);
    }
  }

  async function showChainError() {
    await showAlert({
      title: t("Chain.error.title"),
      message: t("Chain.error.message"),
      tone: "danger",
    });
  }

  /*
   * Cancela uma corrente agendada (os envios de hoje voltam se foi criada
   * hoje) ou para uma corrente a decorrer.
   */
  async function handleCloseChain(item) {
    const stopping = item.status === "running";
    const texts = stopping ? "Chain.confirmStop" : "Chain.confirmCancel";

    const confirmed = await confirm({
      title: t(`${texts}.title`),
      message: t(`${texts}.message`),
      confirmText: t(`${texts}.confirm`),
      /* "Cancelar" ao lado de "Cancelar corrente" confundia. */
      cancelText: t("Chain.keep"),
      tone: "danger",
    });

    if (!confirmed) return;

    setClosingChainId(item.id);

    try {
      const { ok, data } = await closeMessageChain(item.id, orgId);

      /* O envio começou entretanto: mostra o estado novo. */
      if (data?.code === "CHAIN_SENDING") {
        await showAlert({
          title: t("Chain.sending.title"),
          message: t("Chain.sending.message"),
          tone: "warning",
        });
        loadItems();
        return;
      }

      if (!ok) {
        throw new Error(data?.error || "Failed to close chain");
      }

      /* Sai das abertas; a leitura seguinte trá-la já como acabou (#355). */
      setItems((prev) => prev.filter((row) => row.id !== item.id));
      loadItems({ silent: true });

      const done = data.action === "stopped" ? "stopped" : "cancelled";
      await showAlert({
        title: t(`Chain.${done}.title`),
        message: t(`Chain.${done}.message`),
        tone: "success",
      });
    } catch (err) {
      console.warn("[Scheduled] close chain error:", err);
      await showChainError();
    } finally {
      setClosingChainId(null);
    }
  }

  /*
   * Tira uma mensagem da corrente. A lista volta a ser lida para mostrar a
   * numeração nova; a corrente continua aberta.
   */
  async function handleRemoveStep(item, step) {
    const running = item.status === "running";

    const confirmed = await confirm({
      title: t("Chain.confirmRemove.title", { index: step.index }),
      message: running
        ? t("Chain.confirmRemove.running")
        : t("Chain.confirmRemove.scheduled", {
            count: item.chain.stepCount - 1,
          }),
      confirmText: t("Chain.confirmRemove.confirm"),
      cancelText: t("Chain.keep"),
      tone: "danger",
    });

    if (!confirmed) return;

    setRemovingStepKey(`${item.id}:${step.index}`);

    try {
      const { status, ok, data } = await removeChainStep(
        item.id,
        step.index,
        orgId,
      );

      /* Entretanto alguém chegou a esta mensagem (ou a corrente mudou). */
      if (status === 409) {
        await showAlert({
          title: t("Chain.stepGone.title"),
          message: t("Chain.stepGone.message"),
          tone: "warning",
        });
        await loadItems();
        return;
      }

      if (!ok) {
        throw new Error(data?.error || "Failed to remove the message");
      }

      await loadItems();

      await showAlert({
        title: t("Chain.stepRemoved.title"),
        message: t("Chain.stepRemoved.message"),
        tone: "success",
      });
    } catch (err) {
      console.warn("[Scheduled] remove chain step error:", err);
      await showChainError();
    } finally {
      setRemovingStepKey(null);
    }
  }

  /* Grava o texto novo de uma mensagem da corrente e volta a ler a lista. */
  async function handleSaveStep(message) {
    if (!editingStep) return;

    const { item, step } = editingStep;
    setSavingStep(true);

    try {
      const { status, ok, data } = await updateChainStep(
        item.id,
        step.index,
        orgId,
        message,
      );

      /* Entretanto alguém chegou a esta mensagem (ou a corrente mudou). */
      if (status === 409) {
        closeStepModal();
        await loadItems();

        await showAlert({
          title: t("Chain.stepEditGone.title"),
          message: t("Chain.stepEditGone.message"),
          tone: "warning",
        });
        return;
      }

      if (!ok) {
        throw new Error(data?.error || "Failed to edit the message");
      }

      closeStepModal();
      await loadItems();

      if (data.changed) {
        await showAlert({
          title: t("Chain.stepSaved.title"),
          message: t("Chain.stepSaved.message"),
          tone: "success",
        });
      }
    } catch (err) {
      console.warn("[Scheduled] edit chain step error:", err);
      await showChainError();
    } finally {
      setSavingStep(false);
    }
  }

  return {
    saving,
    deletingId,
    closingChainId,
    removingStepKey,
    savingStep,
    handleSaveEdit,
    handleDelete,
    handleCloseChain,
    handleRemoveStep,
    handleSaveStep,
  };
}
