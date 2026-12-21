"use client";

import { useEffect, useRef, useState } from "react";

import { fetchThreadMessages, fetchUserThreads } from "../lib/users.api";
import { normalizeMessage, normalizeThread } from "../lib/userConversation.helpers";

/**
 * Conversas de um utilizador e as mensagens da conversa escolhida, para o
 * modal de ver. Ao abrir escolhe a primeira; ao fechar limpa tudo. Uma
 * resposta que chega depois de outro pedido (ou de fechar) é ignorada.
 *
 * `errorText(kind)` dá o texto quando o servidor não devolve nenhum.
 */
export default function useUserConversations({ open, userId, errorText }) {
  const [threads, setThreads] = useState([]);
  const [threadsLoading, setThreadsLoading] = useState(false);
  const [threadsError, setThreadsError] = useState("");

  const [selectedThreadId, setSelectedThreadId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [messagesError, setMessagesError] = useState("");

  const threadsReqId = useRef(0);
  const messagesReqId = useRef(0);
  const errorTextRef = useRef(errorText);

  useEffect(() => {
    errorTextRef.current = errorText;
  }, [errorText]);

  useEffect(() => {
    if (open) return;

    threadsReqId.current++;
    messagesReqId.current++;

    setThreads([]);
    setSelectedThreadId(null);
    setMessages([]);
    setThreadsError("");
    setMessagesError("");
  }, [open]);

  useEffect(() => {
    if (!open || !userId) return;

    setThreads([]);
    setSelectedThreadId(null);
    setMessages([]);
    setThreadsError("");
    setMessagesError("");

    const reqId = ++threadsReqId.current;

    (async () => {
      try {
        setThreadsLoading(true);
        setThreadsError("");

        const normalized = (await fetchUserThreads(userId)).map(normalizeThread);

        if (reqId !== threadsReqId.current) return;

        setThreads(normalized);
        setSelectedThreadId(normalized.length ? normalized[0].id : null);
      } catch (err) {
        if (reqId !== threadsReqId.current) return;
        setThreadsError(err?.message || errorTextRef.current("threads"));
      } finally {
        if (reqId === threadsReqId.current) setThreadsLoading(false);
      }
    })();
  }, [open, userId]);

  useEffect(() => {
    if (!open || !selectedThreadId) {
      setMessages([]);
      return;
    }

    const reqId = ++messagesReqId.current;

    (async () => {
      try {
        setMessagesLoading(true);
        setMessagesError("");

        const normalized = (await fetchThreadMessages(selectedThreadId)).map(
          normalizeMessage,
        );

        if (reqId !== messagesReqId.current) return;

        setMessages(normalized);
      } catch (err) {
        if (reqId !== messagesReqId.current) return;

        setMessagesError(err?.message || errorTextRef.current("messages"));
        setMessages([]);
      } finally {
        if (reqId === messagesReqId.current) setMessagesLoading(false);
      }
    })();
  }, [open, selectedThreadId]);

  return {
    threads,
    threadsLoading,
    threadsError,
    selectedThreadId,
    selectThread: setSelectedThreadId,
    messages,
    messagesLoading,
    messagesError,
  };
}
