"use client";

import { useLocale, useTranslations } from "next-intl";

import { formatDateTime } from "../../lib/teamsGroups.helpers";
import styles from "../../teams-groups.module.css";

/* Últimas mensagens trocadas com o bot no grupo. */
export default function GroupConversation({ messages }) {
  const locale = useLocale();
  const translation = useTranslations();

  function authorLabel(message) {
    if (message.author?.kind === "platform") {
      return translation("TeamsGroups.detail.platform");
    }

    if (message.author?.kind === "user") {
      return (
        message.author.name || translation("TeamsGroups.detail.unknownUser")
      );
    }

    return message.author?.name || "MyDigitalBot";
  }

  return (
    <section className={styles.card}>
      <h2 className={styles.cardTitle}>
        {translation("TeamsGroups.detail.conversation")}
      </h2>
      <p className={styles.cardHint}>
        {translation("TeamsGroups.detail.conversationHint")}
      </p>

      {messages.length === 0 ? (
        <p className={styles.muted}>
          {translation("TeamsGroups.detail.noMessages")}
        </p>
      ) : (
        <ol className={styles.messageList}>
          {messages.map((message) => (
            <li
              key={message.id}
              className={`${styles.message} ${
                message.role === "user" ? "" : styles.messageBot
              }`}
            >
              <div className={styles.messageHead}>
                <span className={styles.messageAuthor}>
                  {authorLabel(message)}
                </span>
                <span className={styles.meta}>
                  {formatDateTime(message.createdAt, locale)}
                </span>
              </div>
              <div className={styles.messageBody}>{message.content}</div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
