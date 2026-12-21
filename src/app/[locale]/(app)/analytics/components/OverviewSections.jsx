"use client";

import { useTranslations } from "next-intl";

import { safeNumber } from "../lib/analytics.metrics";
import styles from "../analytics.module.css";
import Section from "./Section";
import Stat from "./Stat";

/* Visão geral, atividade, automações e envolvimento. */
export default function OverviewSections({
  groups,
  rates,
  format,
  decimalFormat,
  periodLabel,
  visibleSections,
  sectionProps,
}) {
  const t = useTranslations("Analytics");
  const {
    users,
    assistants,
    templates,
    messages,
    automations,
    scheduledBroadcasts,
    trackedLinks,
    pendingOutreach,
  } = groups;

  return (
    <>
      <Section
        title={t("groups.overview.title")}
        description={t("groups.overview.description")}
        linkHref="/users"
        linkLabel={t("actions.viewUsers")}
        {...sectionProps("overview")}
      >
        <div className={`${styles.stats} ${styles.statsFour}`}>
          <Stat
            label={t("cards.users")}
            value={format(users.total)}
            meta={t("cards.usersHelper", {
              withAssistant: format(users.withAssistant),
              withoutAssistant: format(users.withoutAssistant),
            })}
            href="/users"
          />
          <Stat
            label={t("cards.assistantCoverage")}
            value={`${rates.assistantCoverageRate}%`}
            percent={rates.assistantCoverageRate}
            meta={t("cards.assistantCoverageHelper", {
              withAssistant: format(users.withAssistant),
              total: format(users.total),
            })}
            href="/users"
          />
          <Stat
            label={t("cards.assistants")}
            value={format(assistants.total)}
            meta={t("cards.assistantsHelper", {
              withoutOpenAiId: format(assistants.withoutOpenAiId),
            })}
            attention={safeNumber(assistants.withoutOpenAiId) > 0}
            href="/assistants"
          />
          <Stat
            label={t("cards.templates")}
            value={format(templates.total)}
            meta={t("cards.templatesHelper", {
              active: format(templates.active),
              pending: format(templates.pending),
              rejected: format(templates.rejected),
            })}
            attention={safeNumber(templates.rejected) > 0}
            href="/templates"
          />
        </div>
      </Section>

      <Section
        title={t("groups.activity.title")}
        description={t("groups.activity.description", { period: periodLabel })}
        {...sectionProps("activity")}
      >
        <div className={`${styles.stats} ${styles.statsFive}`}>
          <Stat
            label={t("cards.messages")}
            value={format(messages.total)}
            meta={t("cards.messagesHelper", {
              whatsapp: format(messages.whatsapp),
              teams: format(messages.teams),
            })}
          />
          <Stat
            label={t("cards.delivery")}
            value={format(messages.delivered)}
            meta={t("cards.deliveryHelper", {
              read: format(messages.read),
              failed: format(messages.failed),
            })}
            attention={safeNumber(messages.failed) > 0}
          />
          <Stat
            label={t("cards.readRate")}
            value={`${rates.readRate}%`}
            percent={rates.readRate}
            meta={t("cards.readRateHelper", {
              read: format(messages.read),
              total: format(messages.total),
            })}
          />
          <Stat
            label={t("cards.failureRate")}
            value={`${rates.failedMessageRate}%`}
            percent={rates.failedMessageRate}
            meta={t("cards.failureRateHelper", {
              failed: format(messages.failed),
              total: format(messages.total),
            })}
            attention={rates.failedMessageRate > 0}
          />
          <Stat
            label={t("cards.pendingOutreach")}
            value={format(pendingOutreach.total)}
            meta={t("cards.pendingOutreachHelper", {
              active: format(pendingOutreach.active),
            })}
          />
        </div>
      </Section>

      <div className={styles.columns} data-pdf-section={visibleSections.automations || visibleSections.engagement ? "" : undefined}>
        <Section
          title={t("groups.automations.title")}
          description={t("groups.automations.description")}
          linkHref="/automations"
          linkLabel={t("actions.viewAutomations")}
          {...sectionProps("automations")}
        >
          <div className={`${styles.stats} ${styles.statsThree}`}>
            <Stat
              label={t("cards.automations")}
              value={format(automations.rulesTotal)}
              meta={t("cards.automationsHelper", {
                active: format(automations.rulesActive),
                paused: format(automations.rulesPaused),
              })}
              href="/automations"
            />
            <Stat
              label={t("cards.automationRuns")}
              value={format(automations.runsTotal)}
              meta={t("cards.automationRunsHelper", {
                processed: format(automations.runsProcessed),
                failed: format(automations.runsFailed),
              })}
              attention={safeNumber(automations.runsFailed) > 0}
              href="/automations"
            />
            <Stat
              label={t("cards.scheduledBroadcasts")}
              value={format(scheduledBroadcasts.total)}
              meta={t("cards.scheduledBroadcastsHelper", {
                queued: format(scheduledBroadcasts.queued),
                completed: format(scheduledBroadcasts.completed),
                failed: format(scheduledBroadcasts.failed),
                recipients: format(scheduledBroadcasts.recipientCount),
              })}
              attention={safeNumber(scheduledBroadcasts.failed) > 0}
              href="/broadcast/scheduled"
            />
          </div>
        </Section>

        <Section
          title={t("groups.engagement.title")}
          description={t("groups.engagement.description")}
          {...sectionProps("engagement")}
        >
          <div className={`${styles.stats} ${styles.statsTwo}`}>
            <Stat
              label={t("cards.trackedLinks")}
              value={format(trackedLinks.totalClicks)}
              meta={t("cards.trackedLinksHelper", {
                links: format(trackedLinks.totalLinks),
              })}
            />
            <Stat
              label={t("cards.clickDensity")}
              value={decimalFormat(rates.clicksPerLink)}
              meta={t("cards.clickDensityHelper", {
                clicks: format(trackedLinks.totalClicks),
                links: format(trackedLinks.totalLinks),
              })}
            />
          </div>
        </Section>
      </div>
    </>
  );
}
