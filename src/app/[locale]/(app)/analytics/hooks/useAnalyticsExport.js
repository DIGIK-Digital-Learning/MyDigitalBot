"use client";

import { useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { fetchAnalyticsExportDetail } from "../lib/analytics.api";
import { exportAnalyticsExcel } from "../lib/analytics.excel";
import { exportAnalyticsPdf } from "../lib/analytics.export";
import { buildExcelFileName, buildExcelLabels } from "../lib/analytics.helpers";
import { metricGroups } from "../lib/analytics.metrics";

/*
 * Exportar para PDF e Excel. Só se exporta quando os números no ecrã são os
 * da organização e do período escolhidos; uma exportação de cada vez.
 */
export default function useAnalyticsExport({
  data,
  orgId,
  orgName,
  period,
  periodLabel,
  exportRef,
  exportClassName,
  setExportNotice,
}) {
  const t = useTranslations("Analytics");
  const locale = useLocale();
  const { metrics, metricsOrgId, isLoadingMetrics, error } = data;

  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const exportInProgress = useRef(false);
  const isExporting = isExportingPdf || isExportingExcel;
  const canExport = Boolean(metrics && metricsOrgId === orgId && metrics.period?.value === period && !isLoadingMetrics && !error);

  async function handleExportPdf() {
    if (!canExport || !exportRef.current || exportInProgress.current) return;
    exportInProgress.current = true;
    setIsExportingPdf(true);
    setExportNotice(null);
    try {
      await exportAnalyticsPdf({
        exportElement: exportRef.current,
        period,
        exportClassName,
        footerLabel: [t("title"), orgName, periodLabel].filter(Boolean).join(" - "),
      });
    } catch (err) {
      console.error("[analytics] PDF export failed", err);
      setExportNotice({ tone: "error", message: t("errors.exportPdf") });
    } finally {
      exportInProgress.current = false;
      setIsExportingPdf(false);
    }
  }

  async function handleExportExcel() {
    if (!canExport || exportInProgress.current) return;
    exportInProgress.current = true;
    setIsExportingExcel(true);
    setExportNotice(null);
    try {
      const exportedAt = new Date();
      const {
        users,
        assistants,
        templates,
        messages,
        automations,
        scheduledBroadcasts,
        trackedLinks,
        pendingOutreach,
        daily,
      } = metricGroups(metrics);
      let detail = null;
      try {
        const payload = await fetchAnalyticsExportDetail(orgId, period);
        if (payload) detail = { ...payload, daily };
      } catch (err) {
        console.warn("[analytics] Export detail unavailable", err);
      }
      await exportAnalyticsExcel({
        detail,
        data: { users, assistants, templates, messages, automations, scheduledBroadcasts, trackedLinks, pendingOutreach },
        meta: {
          organizationName: orgName ?? "",
          periodLabel,
          exportedAt,
          exportedAtLabel: new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "short" }).format(exportedAt),
          fileName: buildExcelFileName(period, exportedAt),
          labels: buildExcelLabels(t),
        },
      });
      if (!detail) setExportNotice({ tone: "warning", message: t("errors.exportPartial") });
    } catch (err) {
      console.error("[analytics] Excel export failed", err);
      setExportNotice({ tone: "error", message: t("errors.export") });
    } finally {
      exportInProgress.current = false;
      setIsExportingExcel(false);
    }
  }

  return {
    isExportingPdf,
    isExportingExcel,
    isExporting,
    canExport,
    handleExportPdf,
    handleExportExcel,
  };
}
