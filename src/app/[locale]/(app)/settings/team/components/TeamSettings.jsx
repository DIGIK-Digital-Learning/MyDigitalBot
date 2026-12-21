"use client";

import { useTranslations } from "next-intl";

import UsageCounter from "@/app/components/UsageCounter/UsageCounter";

import useTeam from "../hooks/useTeam";
import settingsStyles from "../../settings.module.css";
import styles from "../team.module.css";
import TeamInviteForm from "./TeamInviteForm";
import TeamMemberRow from "./TeamMemberRow";

/*
 * Definições → Equipa (#247, parte 3/4): quem entra na app da organização.
 * Cada conta ocupa um lugar de colaborador e há um máximo de contas por
 * plano; o dono é sempre Administrador.
 */
export default function TeamSettings() {
  const settingsT = useTranslations("Settings");
  const team = useTeam();
  const { t, team: data } = team;

  return (
    <main className={settingsStyles.page}>
      <header className={settingsStyles.header}>
        <h1 className={settingsStyles.pageTitle}>{settingsT("title")}</h1>
        <p className={settingsStyles.pageDescription}>{settingsT("description")}</p>
      </header>

      <section className={settingsStyles.section} aria-labelledby="team-title">
        <div className={styles.headingRow}>
          <div className={settingsStyles.sectionHeading}>
            <h2 id="team-title">{t("title")}</h2>
            <p>{t("description")}</p>
          </div>
          {data ? (
            <div className={styles.counters}>
              <UsageCounter
                used={data.usage.teamMembers}
                limit={data.limits.teamMembers}
                label={t("usage.accounts")}
                hint={t("usage.accountsHint")}
              />
              <UsageCounter
                used={data.usage.users}
                limit={data.limits.users}
                label={t("usage.seats")}
                hint={t("usage.seatsHint")}
              />
            </div>
          ) : null}
        </div>

        <TeamInviteForm team={team} />

        {team.loadError ? (
          <div className={settingsStyles.errorBox} role="alert">
            <span>{t("errors.load")}</span>
            <button type="button" className={settingsStyles.secondaryButton} onClick={team.load}>
              {settingsT("retry")}
            </button>
          </div>
        ) : null}

        {data ? (
          <div className={settingsStyles.tableCard}>
            <div className={settingsStyles.tableWrap}>
              <table className={settingsStyles.table}>
                <thead>
                  <tr>
                    <th>{t("table.email")}</th>
                    <th>{t("table.type")}</th>
                    <th>{t("table.status")}</th>
                    <th>{t("table.lastSignIn")}</th>
                    <th aria-label={t("table.actions")} />
                  </tr>
                </thead>
                <tbody>
                  {data.members.map((member) => (
                    <TeamMemberRow key={member.id} member={member} team={team} />
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </section>
    </main>
  );
}
