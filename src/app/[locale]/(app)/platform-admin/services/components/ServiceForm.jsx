import styles from "../services.module.css";
import FreePlanFields from "./FreePlanFields";

/* Campo → tamanho máximo, os mesmos do servidor. */
const FIELDS = [
  ["name", 80],
  ["planName", 80],
  ["ownerName", 80],
  ["purpose", 200],
  ["panelUrl", 300],
];

/* Acrescentar um serviço (sem `service`) ou editar os dados de um. */
export default function ServiceForm({ page, service = null }) {
  const { t, form, busy, setField } = page;
  const { draft, error } = form;
  const title = service ? t("editFor", { service: service.name }) : t("add");

  return (
    <div className={service ? styles.panel : undefined}>
      <form
        className={styles.form}
        aria-label={title}
        onSubmit={(event) => {
          event.preventDefault();
          page.submitService();
        }}
      >
        <h3>{title}</h3>
        <div className={styles.fields}>
          {FIELDS.map(([field, max]) => (
            <label key={field} className={styles.field}>
              <span>{t(`fields.${field}`)}</span>
              <input
                autoFocus={field === "name"}
                autoComplete="off"
                maxLength={max}
                placeholder={field === "panelUrl" ? "https://" : undefined}
                value={draft[field]}
                disabled={busy}
                onChange={(event) => setField(field, event.target.value)}
              />
            </label>
          ))}
          <FreePlanFields page={page} />
          <label className={`${styles.field} ${styles.wide}`}>
            <span>{t("fields.notes")}</span>
            <textarea
              rows={2}
              maxLength={1000}
              value={draft.notes}
              disabled={busy}
              onChange={(event) => setField("notes", event.target.value)}
            />
            <small>{t("notesHint")}</small>
          </label>
        </div>

        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}

        <div className={styles.formActions}>
          <button type="submit" className={styles.primary} disabled={busy || !draft.name.trim()}>
            {t(busy ? "saving" : "save")}
          </button>
          <button
            type="button"
            className={styles.secondary}
            disabled={busy}
            onClick={() => page.toggleForm("service", service)}
          >
            {t("cancel")}
          </button>
          {service ? (
            <>
              <button
                type="button"
                className={styles.secondary}
                disabled={busy}
                onClick={() => page.setServiceActive(service, !service.isActive)}
              >
                {t(service.isActive ? "deactivate" : "activate")}
              </button>
              <button
                type="button"
                className={styles.dangerButton}
                disabled={busy}
                onClick={() => page.removeService(service)}
              >
                {t("delete")}
              </button>
            </>
          ) : null}
        </div>
      </form>
    </div>
  );
}
