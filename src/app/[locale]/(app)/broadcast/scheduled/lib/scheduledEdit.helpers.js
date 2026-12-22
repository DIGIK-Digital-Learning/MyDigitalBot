/*
 * Regras puras da edição de uma agendada: o payload novo e o corpo do PATCH.
 */

/*
 * O payload com o que mudou. Nas perguntas a mensagem fica vazia e vai a
 * pergunta; os ficheiros que são imagens também vão em `imageUrls`.
 * No WhatsApp os destinatários vão por telefone (sem `userIds`); no Teams
 * vão os `userIds`, e os `recipients` ficam para o modal «Ver». Nas
 * mensagens para grupos do Teams (#166) não há colaboradores.
 */
export function buildEditedPayload({
  previousPayload,
  formData,
  recipients,
  question,
  isGroupMessage,
}) {
  const nextFiles = Array.isArray(formData.files) ? formData.files : [];

  const nextPayload = {
    ...(previousPayload || {}),
    message: question ? "" : formData.message.trim(),
    ...(question ? { question } : {}),
    files: nextFiles,
    imageUrls: nextFiles
      .filter((file) => file?.contentType?.startsWith("image/"))
      .map((file) => file.url),
  };

  if (formData.channel === "whatsapp") {
    nextPayload.recipients = recipients;
    delete nextPayload.userIds;
  } else if (!isGroupMessage) {
    nextPayload.userIds = recipients
      .map((recipient) => recipient.userId)
      .filter(Boolean);

    nextPayload.recipients = recipients;
  }

  return nextPayload;
}

/* No servidor, "agendada" chama-se "queued". */
export function buildEditRequestBody({ scheduledIso, formData, payload }) {
  return {
    scheduled_for: scheduledIso,
    timezone: formData.timezone.trim() || "Europe/Lisbon",
    status: formData.status === "scheduled" ? "queued" : formData.status,
    payload,
  };
}
