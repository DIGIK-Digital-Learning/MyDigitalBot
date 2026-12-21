"use client";

import { ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";

import styles from "../analytics.module.css";
import Breakdown from "./Breakdown";
import LinksTable from "./LinksTable";
import Section from "./Section";
import TrendPanel from "./TrendPanel";

/* Distribuições, ranking de links, tendências diárias e resumo. */
export default function DetailSections({
  groups,
  rates,
  trends,
  locale,
  format,
  visibleSections,
  sectionProps,
  onShowAllLinks,
  onExpandTrend,
}) {
  const t = useTranslations("Analytics");
  const { users, templates, messages, automations, scheduledBroadcasts, rankings } = groups;
  const topTrackedLinks = rankings.topTrackedLinks ?? [];
  const { activeIssues } = rates;

  return (
    <>
      <div className={styles.columnsWide} data-pdf-section={visibleSections.distribution || visibleSections.rankings ? "" : undefined}>
        <Section
          title={t("charts.sectionTitle")}
          description={t("charts.sectionDescription")}
          {...sectionProps("distribution")}
        >
          <div className={styles.breakdowns}>
            <Breakdown
              title={t("charts.messagesTitle")}
              format={format}
              emptyMessage={t("charts.empty")}
              items={[
                { key: "whatsapp", label: t("charts.whatsapp"), value: messages.whatsapp, tone: "ink" },
                { key: "teams", label: t("charts.teams"), value: messages.teams, tone: "brand" },
              ]}
            />
            <Breakdown
              title={t("charts.templatesTitle")}
              format={format}
              emptyMessage={t("charts.empty")}
              items={[
                { key: "active", label: t("charts.active"), value: templates.active, tone: "brand" },
                { key: "pending", label: t("charts.pending"), value: templates.pending, tone: "muted" },
                { key: "rejected", label: t("charts.rejected"), value: templates.rejected, tone: "danger" },
              ]}
            />
          </div>
        </Section>

        <Section
          title={t("rankings.topLinksTitle")}
          description={t("rankings.topLinksDescription")}
          {...sectionProps("rankings")}
        >
          {topTrackedLinks.length ? (
            <div className={styles.rankingPanel}>
              <LinksTable rows={topTrackedLinks.slice(0, 5)} format={format} />
              {topTrackedLinks.length > 5 ? (
                <button
                  type="button"
                  className={styles.rankingMore}
                  onClick={onShowAllLinks}
                >
                  {t("rankings.viewAllLinks", { count: format(topTrackedLinks.length) })}
                  {/* A seta só diz que é clicável: no PDF o html2canvas punha-a na linha de baixo. */}
                  <ChevronRight size={15} aria-hidden="true" data-html2canvas-ignore />
                </button>
              ) : null}
            </div>
          ) : (
            <p className={styles.emptyState}>{t("rankings.empty")}</p>
          )}
        </Section>
      </div>

      <Section
        title={t("trends.title")}
        description={t("trends.description")}
        {...sectionProps("trends")}
      >
        <div className={styles.trendGrid}>
          {trends.map((trend) => (
            <TrendPanel
              key={trend.key}
              trend={trend}
              locale={locale}
              format={format}
              onExpand={() => onExpandTrend(trend.key)}
            />
          ))}
        </div>
      </Section>

      <Section
        title={t("sections.breakdownTitle")}
        description={t("sections.breakdownDescription")}
        {...sectionProps("summary")}
      >
        <div className={styles.summaryGrid}>
          <div className={styles.summaryItem}>
            <span className={styles.summaryLabel}>{t("sections.users.title")}</span>
            <strong className={styles.summaryValue}>
              {t("sections.users.value", {
                total: format(users.total),
                withAssistant: format(users.withAssistant),
              })}
            </strong>
            <p>
              {t("sections.users.text", {
                email: format(users.withEmail),
                phone: format(users.withPhone),
                teams: format(users.withTeams),
                whatsapp: format(users.withWhatsapp),
              })}
            </p>
          </div>

          <div className={styles.summaryItem}>
            <span className={styles.summaryLabel}>{t("sections.messages.title")}</span>
            <strong className={styles.summaryValue}>
              {t("sections.messages.value", { total: format(messages.total) })}
            </strong>
            <p>
              {t("sections.messages.text", {
                userMessages: format(messages.userMessages),
                assistantMessages: format(messages.assistantMessages),
                read: format(messages.read),
                failed: format(messages.failed),
              })}
            </p>
          </div>

          <div
            className={`${styles.summaryItem} ${
              activeIssues > 0 ? styles.summaryAttention : ""
            }`}
          >
            <span className={styles.summaryLabel}>{t("sections.attention.title")}</span>
            <strong className={styles.summaryValue}>
              {activeIssues > 0
                ? t("sections.attention.value", { total: format(activeIssues) })
                : t("health.ok")}
            </strong>
            <p>
              {activeIssues > 0
                ? t("sections.attention.text", {
                    automationFailures: format(automations.runsFailed),
                    scheduledFailures: format(scheduledBroadcasts.failed),
                    rejectedTemplates: format(templates.rejected),
                  })
                : t("health.noErrors")}
            </p>
          </div>
        </div>
      </Section>
    </>
  );
}
