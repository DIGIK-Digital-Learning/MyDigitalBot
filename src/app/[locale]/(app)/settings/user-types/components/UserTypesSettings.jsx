"use client";

import { useTranslations } from "next-intl";
import { Plus } from "lucide-react";

import UsageCounter from "@/app/components/UsageCounter/UsageCounter";

import useUserTypes from "../hooks/useUserTypes";
import settingsStyles from "../../settings.module.css";
import styles from "../userTypes.module.css";
import UserTypeEditor from "./UserTypeEditor";
import UserTypeRow from "./UserTypeRow";

/*
 * Definições → Tipos de utilizador (#247, parte 4/4), como na TalentLMS:
 * a lista dos tipos e, para cada um, uma árvore de caixas com o que pode
 * fazer. O Administrador, o Editor e o Leitor não se editam; o Editor e o
 * Leitor duplicam-se para criar um parecido.
 */
export default function UserTypesSettings() {
  const settingsT = useTranslations("Settings");
  const userTypes = useUserTypes();
  const { t, data, limitReached } = userTypes;
  const { editing } = userTypes.editor;

  return (
    <main className={settingsStyles.page}>
      <header className={settingsStyles.header}>
        <h1 className={settingsStyles.pageTitle}>{settingsT("title")}</h1>
        <p className={settingsStyles.pageDescription}>{settingsT("description")}</p>
      </header>

      <section className={settingsStyles.section} aria-labelledby="user-types-title">
        <div className={styles.headingRow}>
          <div className={settingsStyles.sectionHeading}>
            <h2 id="user-types-title">{t("title")}</h2>
            <p>{t("description")}</p>
          </div>
          <div className={styles.headingActions}>
            {data ? (
              <UsageCounter
                used={data.used}
                limit={data.limit}
                label={t("usage.label")}
                hint={t("usage.hint")}
              />
            ) : null}
            <button
              type="button"
              className={settingsStyles.primaryButton}
              onClick={userTypes.openNew}
              disabled={!data || limitReached || Boolean(editing && !editing.readOnly)}
              title={limitReached ? t("errors.TYPE_LIMIT_REACHED") : undefined}
            >
              <Plus size={16} aria-hidden />
              <span>{t("add")}</span>
            </button>
          </div>
        </div>

        {userTypes.loadError ? (
          <div className={settingsStyles.errorBox} role="alert">
            <span>{t("errors.load")}</span>
            <button type="button" className={settingsStyles.secondaryButton} onClick={userTypes.load}>
              {settingsT("retry")}
            </button>
          </div>
        ) : null}

        {editing ? (
          <UserTypeEditor t={t} editor={userTypes.editor} allowed={userTypes.allowed} />
        ) : null}

        {data ? (
          <div className={settingsStyles.tableCard}>
            <div className={settingsStyles.tableWrap}>
              <table className={settingsStyles.table}>
                <thead>
                  <tr>
                    <th>{t("table.name")}</th>
                    <th>{t("table.permissions")}</th>
                    <th>{t("table.people")}</th>
                    <th aria-label={t("table.actions")} />
                  </tr>
                </thead>
                <tbody>
                  {data.types.map((type) => (
                    <UserTypeRow key={type.id} type={type} userTypes={userTypes} />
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
