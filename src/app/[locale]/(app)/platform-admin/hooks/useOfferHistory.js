"use client";

import { useCallback, useEffect, useState } from "react";

import { fetchOfferHistory } from "@/lib/admin/admin.api";

/**
 * Histórico de propostas de uma organização (#358). Só se pede com o painel
 * aberto, e outra vez quando a proposta atual muda (`offer`).
 */
export default function useOfferHistory(orgId, offer) {
  const [state, setState] = useState({ status: "loading", items: [] });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    fetchOfferHistory(orgId)
      .then(({ items }) => {
        if (current) setState({ status: "ready", items });
      })
      .catch(() => {
        if (current) setState({ status: "error", items: [] });
      });
    return () => {
      current = false;
    };
  }, [orgId, offer, attempt]);

  const retry = useCallback(() => {
    setState({ status: "loading", items: [] });
    setAttempt((value) => value + 1);
  }, []);

  return { ...state, retry };
}
