import { useLocale } from "next-intl";
import { Check, CheckCheck, CircleAlert } from "lucide-react";

import {
  formatWhen,
  getReceiptState,
  isOutgoingMessage,
} from "../lib/userConversation.helpers";
import styles from "../users.module.css";

function getDisplayRole(role, translation) {
  if (["assistant", "system", "user"].includes(role)) {
    return translation(`roles.${role}`);
  }
  return role || "";
}

function getReceiptTitle(state, translation) {
  if (state === "read") return translation("read");
  if (state === "delivered") return translation("delivered");
  if (state === "sent") return translation("sent");
  if (state === "failed") return translation("failed");
  return "";
}

function MessageReceipt({ message, translation }) {
  const state = getReceiptState(message);

  if (!state) return null;

  const title = getReceiptTitle(state, translation);

  if (state === "failed") {
    return (
      <span
        className={styles.msgReceiptFailed}
        title={title}
        aria-label={title}
      >
        <CircleAlert size={14} strokeWidth={2.4} />
      </span>
    );
  }

  if (state === "read") {
    return (
      <span className={styles.msgReceiptRead} title={title} aria-label={title}>
        <CheckCheck size={16} strokeWidth={2.4} />
      </span>
    );
  }

  if (state === "delivered") {
    return (
      <span
        className={styles.msgReceiptDelivered}
        title={title}
        aria-label={title}
      >
        <CheckCheck size={16} strokeWidth={2.4} />
      </span>
    );
  }

  if (state === "sent") {
    return (
      <span className={styles.msgReceiptSent} title={title} aria-label={title}>
        <Check size={16} strokeWidth={2.4} />
      </span>
    );
  }

  return null;
}

export default function UserMessageBubble({ message, translation }) {
  const locale = useLocale();
  const outgoing = isOutgoingMessage(message);

  return (
    <div
      className={`${styles.msgRow} ${
        outgoing ? styles.msgMine : styles.msgTheirs
      }`}
    >
      <div className={styles.msgBubble}>
        <div className={styles.msgText}>
          {message?.text || translation("noText")}
        </div>

        <div className={styles.msgMeta}>
          <span className={styles.msgRole}>
            {getDisplayRole(message?.role, translation)}
          </span>
          <span>·</span>
          <span className={styles.msgWhen}>
            {formatWhen(message?.createdAt, locale)}
          </span>
          <MessageReceipt message={message} translation={translation} />
        </div>
      </div>
    </div>
  );
}
