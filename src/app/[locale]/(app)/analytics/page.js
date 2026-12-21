"use client";

import { useTranslations } from "next-intl";

import AnalyticsSkeleton from "./components/AnalyticsSkeleton";
import DetailSections from "./components/DetailSections";
import HeaderActions from "./components/HeaderActions";
import LinksModal from "./components/LinksModal";
import OverviewSections from "./components/OverviewSections";
import PageHeader from "./components/PageHeader";
import TrendModal from "./components/TrendModal";
import useAnalyticsDashboard from "./hooks/useAnalyticsDashboard";
import { buildTrends, metricGroups, metricRates } from "./lib/analytics.metrics";
import styles from "./analytics.module.css";

/**
 * Página principal de métricas.
 * Carrega dados da API e apresenta os painéis.
 */
export default function AnalyticsPage() {
  const t = useTranslations("Analytics");
  const dashboard = useAnalyticsDashboard({ exportClassName: styles.exportingPdf });
  const { data, sections, exporter, format } = dashboard;
  const { metrics, error, isLoadingMetrics } = data;
  const { isExporting } = exporter;

  const groups = metricGroups(metrics);
  const rates = metricRates(groups);
  const trends = buildTrends(groups.daily, t);
  const expandedTrendData =
    trends.find((trend) => trend.key === dashboard.trendModal.key) || null;

  const toggleLabels = {
    show: t("customization.show"),
    hide: t("customization.hide"),
  };
  const sectionProps = (key) => ({
    visible: sections.visibleSections[key],
    onToggle: () => sections.toggleSection(key),
    toggleLabels,
  });

  if (
    dashboard.authLoading ||
    dashboard.orgLoading ||
    (dashboard.orgId && !metrics && !error)
  ) {
    return (
      <main className={styles.page}>
        <PageHeader />
        <AnalyticsSkeleton />
      </main>
    );
  }

  if (!dashboard.orgId) {
    return (
      <main className={styles.page}>
        <PageHeader />
        <div className={styles.errorBox}>
          <p>{t("errors.noOrg")}</p>
        </div>
      </main>
    );
  }

  const { exportNotice } = dashboard;

  return (
    <main ref={dashboard.exportRef} data-analytics-pdf-root="true" className={styles.page}>
      <PageHeader>
        <HeaderActions
          updatedLabel={dashboard.updatedLabel}
          period={dashboard.period}
          onPeriodChange={dashboard.setPeriod}
          isLoadingMetrics={isLoadingMetrics}
          exporter={exporter}
        />
      </PageHeader>

      {exportNotice ? (
        <div className={exportNotice.tone === "error" ? styles.errorBox : styles.exportWarning} role={exportNotice.tone === "error" ? "alert" : "status"}>
          <p>{exportNotice.message}</p>
        </div>
      ) : null}

      {sections.hasHiddenSections ? (
        <div className={styles.hiddenNotice}>
          <span>{t("customization.hiddenNotice")}</span>
          <button type="button" onClick={sections.resetSections} disabled={isExporting}>
            {t("customization.resetDashboard")}
          </button>
        </div>
      ) : null}

      {error ? (
        <div className={styles.errorBox} role="alert">
          <p>{error}</p>
          <button type="button" onClick={() => data.loadMetrics()} disabled={isLoadingMetrics || isExporting}>
            {t("retry")}
          </button>
        </div>
      ) : null}

      {metrics ? (
        <div className={`${styles.content} ${isLoadingMetrics ? styles.contentLoading : ""} ${isExporting ? styles.exportBusy : ""}`} aria-busy={isExporting} inert={isExporting ? true : undefined}>
          <OverviewSections
            groups={groups}
            rates={rates}
            format={format}
            decimalFormat={dashboard.decimalFormat}
            periodLabel={dashboard.periodLabel}
            visibleSections={sections.visibleSections}
            sectionProps={sectionProps}
          />
          <DetailSections
            groups={groups}
            rates={rates}
            trends={trends}
            locale={dashboard.locale}
            format={format}
            visibleSections={sections.visibleSections}
            sectionProps={sectionProps}
            onShowAllLinks={dashboard.linksModal.show}
            onExpandTrend={dashboard.trendModal.show}
          />
        </div>
      ) : null}

      {dashboard.linksModal.open ? (
        <LinksModal
          links={groups.rankings.topTrackedLinks ?? []}
          format={format}
          onClose={dashboard.linksModal.close}
        />
      ) : null}

      {expandedTrendData ? (
        <TrendModal
          trend={expandedTrendData}
          locale={dashboard.locale}
          format={format}
          decimalFormat={dashboard.decimalFormat}
          onClose={dashboard.trendModal.close}
        />
      ) : null}
    </main>
  );
}
