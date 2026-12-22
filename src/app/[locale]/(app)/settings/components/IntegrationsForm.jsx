import styles from "../settings.module.css";
import SettingsFormFooter from "./SettingsFormFooter";

/* Contas da Meta (WhatsApp) e do Microsoft Teams. */
export default function IntegrationsForm({ t, settings }) {
  const { form, saving, setField } = settings;

  return (
    <form className={styles.form} onSubmit={settings.save}>
      <section className={styles.section}>
        <div className={styles.sectionHeading}>
          <h2>{t("integrations.title")}</h2>
          <p>{t("integrations.description")}</p>
        </div>

        <div className={styles.integrationBlock}>
          <h3>{t("integrations.whatsappTitle")}</h3>
          <div className={styles.formGrid}>
            <label className={styles.field}>
              <span>{t("integrations.wabaId")}</span>
              <input
                value={form.waba_id}
                onChange={(event) => setField("waba_id", event.target.value)}
                disabled={saving}
              />
            </label>
            <label className={styles.field}>
              <span>
                {t("integrations.namespace")}
                <small className={styles.optionalLabel}>
                  · {t("integrations.namespaceOptional")}
                </small>
              </span>
              <input
                value={form.waba_namespace}
                onChange={(event) => setField("waba_namespace", event.target.value)}
                disabled={saving}
              />
            </label>
          </div>
        </div>

        <div className={styles.integrationBlock}>
          <h3>{t("integrations.teamsTitle")}</h3>
          <label className={styles.field}>
            <span>{t("integrations.tenantId")}</span>
            <input
              value={form.teams_tenant_id}
              onChange={(event) => setField("teams_tenant_id", event.target.value)}
              disabled={saving}
            />
            <small>{t("integrations.tenantIdHelp")}</small>
          </label>
        </div>
      </section>

      <SettingsFormFooter t={t} feedback={settings.feedback} saving={saving} />
    </form>
  );
}
