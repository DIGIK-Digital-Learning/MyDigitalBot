"use client";

import { useCallback, useEffect, useState } from "react";

import { fetchCosts, fetchServices } from "../lib/services.api";

/*
 * Os serviços e os custos dos meses que se podem escolher.
 * `status`: loading | ready | forbidden | failed. `costsStatus` é só dos
 * custos: enquanto não estiver «ready», não se sabe o que falta registar.
 */
export default function useServicesData({ firstMonth, latestMonth }) {
  const [status, setStatus] = useState("loading");
  const [services, setServices] = useState([]);
  const [costs, setCosts] = useState({ status: "loading", byMonth: {} });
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

  /* Vêm os meses todos de uma vez: servem à lista, à comparação e ao gráfico. */
  useEffect(() => {
    let current = true;
    fetchCosts(firstMonth, latestMonth)
      .then(({ items }) => {
        if (!current) return;
        const byMonth = {};
        for (const item of items) {
          byMonth[item.month] = { ...byMonth[item.month], [item.serviceId]: item };
        }
        setCosts({ status: "ready", byMonth });
      })
      .catch(() => {
        if (current) setCosts({ status: "failed", byMonth: {} });
      });
    return () => {
      current = false;
    };
  }, [firstMonth, latestMonth, attempt]);

  const retryCosts = useCallback(() => {
    setCosts({ status: "loading", byMonth: {} });
    setAttempt((value) => value + 1);
  }, []);

  /* `cost` a null retira o valor. */
  const putCost = useCallback((serviceId, month, cost) => {
    setCosts((prev) => {
      const byService = { ...prev.byMonth[month] };
      if (cost) byService[serviceId] = cost;
      else delete byService[serviceId];
      return { ...prev, byMonth: { ...prev.byMonth, [month]: byService } };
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
    costsByMonth: costs.byMonth,
    costsStatus: costs.status,
    retryCosts,
    putCost,
    putService,
    dropService,
  };
}
