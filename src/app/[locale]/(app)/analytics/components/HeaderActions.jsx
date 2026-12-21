"use client";

import { useTranslations } from "next-intl";

import usePermissions from "@/app/PermissionsContext";
import { PERMISSIONS } from "@/lib/auth/permissions";

import { PERIOD_OPTIONS } from "../lib/analytics.constants";
import styles from "../analytics.module.css";

/* Hora da última atualização, períodos e botões de exportar. */
export default function HeaderActions({
  updatedLabel,
  period,
  onPeriodChange,
  isLoadingMetrics,
  exporter,
}) {
  const t = useTranslations("Analytics");
  const { can, lock } = usePermissions();
  const { canExport, isExporting, isExportingPdf, isExportingExcel } = exporter;

  return (
    <div className={styles.headerActions} data-html2canvas-ignore="true">
      {updatedLabel ? <span className={styles.updatedAt}>{updatedLabel}</span> : null}
      <div className={styles.periodTabs} role="group" aria-label={t("periods.label")}>
        {PERIOD_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            className={`${styles.periodButton} ${
              period === option.value ? styles.periodButtonActive : ""
            }`}
            onClick={() => onPeriodChange(option.value)}
            disabled={isLoadingMetrics || isExporting}
            aria-pressed={period === option.value}
          >
            {t(option.labelKey)}
          </button>
        ))}
      </div>
      <button
        type="button"
        className={styles.secondaryButton}
        onClick={exporter.handleExportPdf}
        disabled={
          !canExport || isExporting || !can(PERMISSIONS.ANALYTICS_EXPORT)
        }
        {...lock(PERMISSIONS.ANALYTICS_EXPORT)}
      >
        {isExportingPdf ? t("customization.exporting") : t("customization.exportPdf")}
      </button>
      <button
        type="button"
        className={styles.secondaryButton}
        onClick={exporter.handleExportExcel}
        disabled={
          !canExport || isExporting || !can(PERMISSIONS.ANALYTICS_EXPORT)
        }
        {...lock(PERMISSIONS.ANALYTICS_EXPORT)}
      >
        {isExportingExcel ? t("customization.exporting") : t("customization.exportExcel")}
      </button>
    </div>
  );
}
