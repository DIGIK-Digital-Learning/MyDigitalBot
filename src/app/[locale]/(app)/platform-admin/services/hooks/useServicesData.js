"use client";

import { useCallback, useEffect, useState } from "react";

import { fetchMonthCosts, fetchServices } from "../lib/services.api";

/*
 * Os serviços e os custos do mês escolhido.
 * `status`: loading | ready | forbidden | failed. `costsStatus` é só do mês:
 * enquanto não estiver «ready», não se sabe o que falta registar.
 */
export default function useServicesData(month) {
  const [status, setStatus] = useState("loading");
  const [services, setServices] = useState([]);
  const [costs, setCosts] = useState({ month: null, status: "loading", byService: {} });
  const [attempt, setAttempt] = useState(0);

  const load = useCallback(async () => {
    setStatus("loading");
    try {
      setServices((await fetchServices()).items);
      setStatus("ready");
    } catch (error) {
      setStatus(error.status === 403 || error.status === 401 ? "forbidden" : "failed");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    let current = true;
    fetchMonthCosts(month)
      .then(({ items }) => {
        if (!current) return;
        const byService = Object.fromEntries(items.map((item) => [item.serviceId, item]));
        setCosts({ month, status: "ready", byService });
      })
      .catch(() => {
        if (current) setCosts({ month, status: "failed", byService: {} });
      });
    return () => {
      current = false;
    };
  }, [month, attempt]);

  /* Os valores do mês anterior nunca aparecem como sendo deste. */
  const loaded = costs.month === month;

  const retryCosts = useCallback(() => {
    setCosts({ month: null, status: "loading", byService: {} });
    setAttempt((value) => value + 1);
  }, []);

  /* `cost` a null retira o valor. */
  const putCost = useCallback((serviceId, costMonth, cost) => {
    setCosts((prev) => {
      if (prev.month !== costMonth) return prev;
      const byService = { ...prev.byService };
      if (cost) byService[serviceId] = cost;
      else delete byService[serviceId];
      return { ...prev, byService };
    });
  }, []);

  const putService = useCallback((service) => {
    setServices((prev) =>
      prev.some((item) => item.id === service.id)
        ? prev.map((item) => (item.id === service.id ? service : item))
        : [...prev, service],
    );
  }, []);

  const dropService = useCallback((serviceId) => {
    setServices((prev) => prev.filter((item) => item.id !== serviceId));
  }, []);

  return {
    status,
    load,
    services,
    costs: loaded ? costs.byService : {},
    costsStatus: loaded ? costs.status : "loading",
    retryCosts,
    putCost,
    putService,
    dropService,
  };
}
