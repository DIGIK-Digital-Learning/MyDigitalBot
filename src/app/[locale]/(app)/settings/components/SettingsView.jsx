"use client";

import { useTranslations } from "next-intl";

import useServerMessage from "@/app/hooks/useServerMessage";
import useOrganizationSettings from "../hooks/useOrganizationSettings";
import styles from "../settings.module.css";
import ActivityLog from "./ActivityLog";
import IntegrationsForm from "./IntegrationsForm";
import OpeningMessageSettings from "./OpeningMessageSettings";
import OrganizationForm from "./OrganizationForm";
import SettingsSkeleton from "./SettingsSkeleton";

/*
 * Uma das três páginas das Definições (`section`: organization, integrations
 * ou activity). Cada página tem o seu link no submenu da barra lateral.
 */
export default function SettingsView({ section }) {
  const t = useTranslations("Settings");
  const activityTranslation = useTranslations("ActivityLog");
  const openingTranslation = useTranslations("OpeningMessage");
  const settings = useOrganizationSettings({ section });
  const { org, orgId } = settings;
  const serverMessage = useServerMessage();

  if (settings.loading) {
    return <SettingsSkeleton section={section} />;
  }

  if (settings.loadError) {
    return (
      <main className={styles.page}>
        <h1 className={styles.pageTitle}>{t("title")}</h1>
        <div className={styles.errorBox} role="alert">
          <p>{serverMessage(settings.loadError)}</p>
          {orgId && (
            <button className={styles.secondaryButton} onClick={settings.loadSettings}>
              {t("retry")}
            </button>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.pageTitle}>{t("title")}</h1>
        <p className={styles.pageDescription}>{t("description")}</p>
      </header>

      {section === "organization" ? <OrganizationForm t={t} settings={settings} /> : null}

      {section === "integrations" ? (
        <div className={styles.form}>
          <IntegrationsForm t={t} settings={settings} />

          <section className={styles.section} aria-labelledby="opening-title">
            <div className={styles.sectionHeading}>
              <h2 id="opening-title">{openingTranslation("title")}</h2>
              <p>{openingTranslation("subtitle")}</p>
            </div>

            {org?.id ? (
              <OpeningMessageSettings orgId={org.id} orgName={org.name} />
            ) : null}
          </section>
        </div>
      ) : null}

      {section === "activity" ? (
        <section className={styles.section} aria-labelledby="activity-title">
          <div className={styles.sectionHeading}>
            <h2 id="activity-title">{activityTranslation("Title")}</h2>
            <p>{activityTranslation("Subtitle")}</p>
          </div>

          {org?.id ? <ActivityLog orgId={org.id} /> : null}
        </section>
      ) : null}
    </main>
  );
}
