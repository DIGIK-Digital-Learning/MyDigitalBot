"use client";

import { useTranslations } from "next-intl";

import { useAlert } from "@/app/components/Alert/AlertProvider";

import { filesOverLimit } from "../lib/assistants.helpers";

/* Avisos do ecrã dos assistentes: limites do plano e erros traduzidos. */
export default function useAssistantAlerts(limits) {
  const translation = useTranslations();
  const showAlert = useAlert();

  /* Avisos simples (só OK) dos limites de instruções e ficheiros. */
  async function showLimitAlert(error) {
    if (error?.code === "INSTRUCTIONS_TOO_LONG") {
      await showAlert({
        title: translation("Plans.limits.instructionsTitle"),
        message: translation("Plans.limits.instructions", { limit: error.limit }),
        tone: "warning",
      });
      return true;
    }

    if (error?.code === "ASSISTANT_FILE_LIMIT_REACHED") {
      await showAlert({
        title: translation("Plans.limits.filesTitle"),
        message: translation("Plans.limits.files", { limit: error.limit }),
        tone: "warning",
      });
      return true;
    }

    return false;
  }

  /*
   * Erros da página num aviso da app, traduzido. `detail` é o motivo que o
   * servidor deu (quando deu algum).
   */
  async function showError(key, detail = "") {
    await showAlert({
      title: translation("Common.error"),
      message: translation(`Assistants.errors.${key}`, {
        detail: detail || "",
      }).trim(),
      tone: "danger",
    });
  }

  /*
   * Ficheiros (#185): a escolha é verificada logo ao escolher, antes de
   * qualquer envio, porque guardar envia primeiro os ficheiros para o
   * armazenamento e só depois pergunta ao servidor. Se passar do limite, é
   * recusada inteira e o campo fica limpo.
   */
  async function acceptFilesWithinLimit(picked, existing, kept) {
    const over = filesOverLimit(limits, picked.length, existing, kept);

    if (!over) return true;

    await showAlert({
      title: translation("Plans.limits.filesTitle"),
      message: translation("Plans.limits.filesRemaining", over),
      tone: "warning",
    });
    return false;
  }

  return { showLimitAlert, showError, acceptFilesWithinLimit };
}
