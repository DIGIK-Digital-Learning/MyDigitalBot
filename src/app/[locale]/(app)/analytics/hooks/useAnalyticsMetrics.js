"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";

import useRefreshOnReturn from "@/app/hooks/useRefreshOnReturn";
import { useGlobalLoader } from "@/app/LoadingScreen/GlobalLoaderContext";

import { fetchAnalyticsOverview } from "../lib/analytics.api";

/*
 * Números da organização para o período escolhido. `onFreshLoad` corre depois
 * de um carregamento normal (não ao voltar à página) e tem de ser estável.
 * Enquanto `isExportingRef` estiver ligado, voltar à página não troca os
 * números.
 */
export default function useAnalyticsMetrics({
  orgId,
  ready,
  period,
  isExportingRef,
  onFreshLoad,
}) {
  const t = useTranslations("Analytics");
  const { stopLoading } = useGlobalLoader();

  const [metrics, setMetrics] = useState(null);
  const [metricsOrgId, setMetricsOrgId] = useState(null);
  const [error, setError] = useState("");
  const [isLoadingMetrics, setIsLoadingMetrics] = useState(false);
  const [updatedAt, setUpdatedAt] = useState(null);

  useEffect(() => {
    stopLoading();
  }, [stopLoading]);

  /**
   * Carrega métricas da API para a organização e período atual. `silent`:
   * ao voltar à página (#236) os números trocam sem escurecer o ecrã.
   */
  const loadMetrics = useCallback(async ({ silent = false } = {}) => {
    if (!orgId) return;

    if (!silent) {
      setError("");
      setIsLoadingMetrics(true);
    }

    try {
      const data = await fetchAnalyticsOverview(orgId, period);

      setMetrics(data);
      setMetricsOrgId(orgId);
      setError("");
      if (!silent) onFreshLoad();
      setUpdatedAt(new Date());
    } catch (err) {
      console.warn("[Analytics] load error:", err);
      /* Em silêncio, uma falha deixa ficar os números que já estavam. */
      if (!silent) setError(t("errors.load"));
    } finally {
      if (!silent) setIsLoadingMetrics(false);
    }
  }, [orgId, period, t, onFreshLoad]);

  useEffect(() => {
    if (!ready || !orgId) return;
    loadMetrics();
  }, [ready, orgId, loadMetrics]);

  useRefreshOnReturn(
    useCallback(() => {
      if (!isExportingRef.current) loadMetrics({ silent: true });
    }, [loadMetrics, isExportingRef]),
  );

  return { metrics, metricsOrgId, error, isLoadingMetrics, updatedAt, loadMetrics };
}
