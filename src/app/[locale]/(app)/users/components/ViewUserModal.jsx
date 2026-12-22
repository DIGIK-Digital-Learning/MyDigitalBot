"use client";

import { useCallback, useEffect, useState } from "react";
import { Pencil, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import useServerMessage from "@/app/hooks/useServerMessage";
import usePermissions from "@/app/PermissionsContext";
import { PERMISSIONS } from "@/lib/auth/permissions";

import useUserConversations from "../hooks/useUserConversations";
import { formatWhen, shortId } from "../lib/userConversation.helpers";
import { formatPhoneDisplay, initial } from "../lib/users.helpers";
import styles from "../users.module.css";
import UserMessageBubble from "./UserMessageBubble";

/**
 * Detalhe de um utilizador: dados, conversas e mensagens de cada conversa.
 */
export default function ViewUserModal({
  open,
  onClose,
  user,
  orgId,
  onEdit,
  assistantsById,
}) {
  const locale = useLocale();
  const serverMessage = useServerMessage();
  const translation = useTranslations("ViewUserModal");
  const conversationErrorText = useCallback(
    (kind) => translation(kind === "threads" ? "threadsFailed" : "messagesFailed"),
    [translation],
  );
  const { can, lock } = usePermissions();
  const [render, setRender] = useState(open);

  const {
    threads,
    threadsLoading,
    threadsError,
    selectedThreadId,
    selectThread,
    messages,
    messagesLoading,
    messagesError,
  } = useUserConversations({
    open,
    userId: user?.id,
    errorText: conversationErrorText,
  });

  useEffect(() => {
    if (open) setRender(true);
  }, [open]);

  useEffect(() => {
    if (!render) return;

    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };

    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [render, onClose]);

  const getAssistantName = (id) =>
    (id == null ? null : assistantsById?.get(String(id))?.name) || "_";

  const stateClass = open ? styles.open : styles.closing;

  if (!render || !user) return null;

  return (
    <div
      className={`${styles.modalOverlay} ${stateClass}`}
      role="dialog"
      aria-modal="true"
      onAnimationEnd={(e) => {
        if (!open && e.target === e.currentTarget) setRender(false);
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        key={user?.id ?? "none"}
        className={`${styles.modalContent} ${styles.modalContentWide} ${stateClass}`}
      >
        <div className={styles.viewHead}>
          <div className={styles.viewHeadLeft}>
            <div className={styles.avatarLg}>{initial(user.name || "")}</div>

            <div className={styles.viewTitleBlock}>
              <div className={styles.viewTitle}>{user.name || "—"}</div>

              <div className={styles.viewSubtitle}>
                {user.email || "—"} &middot; {formatPhoneDisplay(user)}
              </div>

              {!!(user.tags && user.tags.length) && (
                <div className={styles.viewTagsRow}>
                  {user.tags.map((t) => (
                    <span key={t} className={styles.chip}>
                      {t}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className={styles.viewHeadRight}>
            {!!onEdit && (
              <button
                className={styles.iconBtn}
                title={translation("edit")}
                onClick={onEdit}
                disabled={!can(PERMISSIONS.USERS_EDIT)}
                {...lock(PERMISSIONS.USERS_EDIT)}
              >
                <Pencil size={18} />
              </button>
            )}

            <button className={styles.iconBtn} title={translation("close")} onClick={onClose}>
              <X size={18} />
            </button>
          </div>
        </div>

        <div className={styles.viewLayout}>
          <section className={styles.panelWide}>
            <div className={styles.threadsLayout}>
              <div className={styles.panel}>
                <div className={styles.panelHead}>Threads</div>

                <div className={`${styles.panelBody} ${styles.threadList}`}>
                  {threadsLoading && (
                    <div className={styles.emptyNote}>{translation("loading")}</div>
                  )}

                  {!threadsLoading && threadsError && (
                    <div className={styles.errorNote}>{serverMessage(threadsError)}</div>
                  )}

                  {!threadsLoading && !threadsError && !threads.length && (
                    <div className={styles.emptyNote}>
                      {translation("noThreads")}
                    </div>
                  )}

                  {!threadsLoading &&
                    !threadsError &&
                    threads.map((t) => {
                      const active = selectedThreadId === t.id;

                      return (
                        <button
                          key={t.id}
                          className={`${styles.threadItem} ${
                            active ? styles.threadItemActive : ""
                          }`}
                          onClick={() => selectThread(t.id)}
                          title={
                            t.conversationId ||
                            t.legacyThreadId ||
                            translation("threadTitle", { id: t.id })
                          }
                        >
                          <div className={styles.threadTitleRow}>
                            <span className={styles.threadTitle}>
                              {getAssistantName(t.assistantId)}
                            </span>

                            {/* Canal da conversa (#167). */}
                            {t.channel ? (
                              <span className={styles.threadChannel}>
                                {t.channel === "whatsapp" ? "WhatsApp" : "Teams"}
                              </span>
                            ) : null}
                          </div>

                          <div className={styles.threadMeta}>
                            {formatWhen(t.createdAt, locale)}
                          </div>

                          <div className={styles.threadIdMono}>
                            {shortId(
                              t.conversationId ||
                                t.legacyThreadId ||
                                `#${t.id}`,
                            )}
                          </div>
                        </button>
                      );
                    })}
                </div>
              </div>

              <div className={styles.panel}>
                <div className={styles.panelHead}>{translation("messages")}</div>

                <div className={`${styles.panelBody} ${styles.messagesPane}`}>
                  {messagesLoading && (
                    <div className={styles.emptyNote}>{translation("loading")}</div>
                  )}

                  {!messagesLoading && messagesError && (
                    <div className={styles.errorNote}>{serverMessage(messagesError)}</div>
                  )}

                  {!messagesLoading && !messagesError && !messages.length && (
                    <div className={styles.emptyNote}>{translation("noMessages")}</div>
                  )}

                  {!messagesLoading && !messagesError && !!messages.length && (
                    <div className={styles.messagesScroll}>
                      {messages.map((message) => (
                        <UserMessageBubble
                          key={message.id}
                          message={message}
                          translation={translation}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
