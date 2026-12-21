"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { useAuth } from "@/app/AuthContext";
import useOrganization from "@/app/hooks/useOrganization";

import { periodLabelKey, safeNumber } from "../lib/analytics.metrics";
import useAnalyticsExport from "./useAnalyticsExport";
import useAnalyticsMetrics from "./useAnalyticsMetrics";
import useVisibleSections from "./useVisibleSections";

/*
 * Junta o estado do ecrã das métricas: período, números, secções visíveis,
 * exportações, modais e formatação dos números.
 */
export default function useAnalyticsDashboard({ exportClassName }) {
  const t = useTranslations("Analytics");
  const locale = useLocale();

  const { user, loading: authLoading } = useAuth();
  const { org, loading: orgLoading } = useOrganization(user);
  const orgId = org?.id;

  const [period, setPeriod] = useState("all");
  const [isFullLinksListOpen, setIsFullLinksListOpen] = useState(false);
  const [expandedTrend, setExpandedTrend] = useState(null);
  const [exportNotice, setExportNotice] = useState(null);
  const exportRef = useRef(null);
  /* Ao voltar à página não se trocam os números a meio de uma exportação. */
  const isExportingRef = useRef(false);

  const sections = useVisibleSections();
  const clearExportNotice = useCallback(() => setExportNotice(null), []);
  const data = useAnalyticsMetrics({
    orgId,
    ready: !authLoading && !orgLoading,
    period,
    isExportingRef,
    onFreshLoad: clearExportNotice,
  });

  const periodLabel = t(periodLabelKey(period));

  const exporter = useAnalyticsExport({
    data,
    orgId,
    orgName: org?.name,
    period,
    periodLabel,
    exportRef,
    exportClassName,
    setExportNotice,
  });
  isExportingRef.current = exporter.isExporting;

  /**
   * Fecha os modais com a tecla Escape.
   */
  useEffect(() => {
    if (!isFullLinksListOpen && !expandedTrend) return undefined;

    function handleKey(event) {
      if (event.key === "Escape") {
        setIsFullLinksListOpen(false);
        setExpandedTrend(null);
      }
    }

    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isFullLinksListOpen, expandedTrend]);

  const formatter = useMemo(() => new Intl.NumberFormat(locale || "pt-PT"), [locale]);
  const decimalFormatter = useMemo(
    () => new Intl.NumberFormat(locale || "pt-PT", { maximumFractionDigits: 1 }),
    [locale]
  );

  const format = useCallback((value) => formatter.format(safeNumber(value)), [formatter]);
  const decimalFormat = useCallback(
    (value) => decimalFormatter.format(safeNumber(value)),
    [decimalFormatter]
  );

  const updatedLabel = data.updatedAt
    ? t("updatedAt", {
        time: data.updatedAt.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" }),
      })
    : null;

  return {
    locale,
    orgId,
    authLoading,
    orgLoading,
    period,
    setPeriod,
    periodLabel,
    updatedLabel,
    data,
    sections,
    exporter,
    exportRef,
    exportNotice,
    format,
    decimalFormat,
    linksModal: {
      open: isFullLinksListOpen,
      show: () => setIsFullLinksListOpen(true),
      close: () => setIsFullLinksListOpen(false),
    },
    trendModal: {
      key: expandedTrend,
      show: setExpandedTrend,
      close: () => setExpandedTrend(null),
    },
  };
}
