/*
 * Regras puras comuns aos webhooks do WhatsApp e do Teams.
 */

export function normalizeId(value) {
  if (value === undefined || value === null) {
    return null;
  }

  const str = String(value).trim();

  return str.length > 0 ? str : null;
}

/*
 * Convert local DB message history into initial
 * OpenAI Conversation items.
 *
 * Used only when lazily migrating an existing
 * Assistants API thread to Conversations.
 */
export function buildConversationHistoryItems(messages = []) {
  if (!Array.isArray(messages)) {
    return [];
  }

  return messages
    .filter((message) => {
      const role = message?.role;

      const content = message?.content;

      return (
        (role === "user" || role === "assistant") &&
        typeof content === "string" &&
        content.trim()
      );
    })
    .slice(-20)
    .map((message) => ({
      type: "message",
      role: message.role,
      content: message.content.trim(),
    }));
}
