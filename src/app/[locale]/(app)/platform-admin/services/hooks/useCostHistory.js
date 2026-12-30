"use client";

import { useCallback, useEffect, useState } from "react";

import { fetchCostHistory } from "../lib/services.api";

/* As alterações ao valor de um serviço num mês; só se pede com o formulário aberto. */
export default function useCostHistory(serviceId, month) {
  const [state, setState] = useState({ status: "loading", items: [] });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    fetchCostHistory(serviceId, month)
      .then(({ items }) => {
        if (current) setState({ status: "ready", items });
      })
      .catch(() => {
        if (current) setState({ status: "failed", items: [] });
      });
    return () => {
      current = false;
    };
  }, [serviceId, month, attempt]);

  const retry = useCallback(() => {
    setState({ status: "loading", items: [] });
    setAttempt((value) => value + 1);
  }, []);

  return { ...state, retry };
}
