import { OWN_LIMITS } from "../lib/platformAdmin.constants";
import { hasOwnLimits, limitsBelowUsage } from "../lib/platformAdmin.helpers";
import styles from "../admin.module.css";

/*
 * Limites próprios de uma organização (#331): o do plano, o que já usa e o
 * valor só para este cliente. Campo vazio = igual ao plano.
 */
export default function OrganizationLimitsPanel({ translation, org, plan, busy, ownLimits }) {
  const { values } = ownLimits.draft;
  const below = limitsBelowUsage(org, plan?.limits, values);
  const titleId = `own-limits-${org.id}`;

  return (
    <form
      className={styles.limitsPanel}
      aria-labelledby={titleId}
      onSubmit={(e) => {
        e.preventDefault();
        ownLimits.save(org, plan?.limits);
      }}
    >
      <div>
        <h3 id={titleId} className={styles.limitsTitle}>
          {translation("Admin.ownLimits.title", { org: org.name })}
        </h3>
        <p className={styles.limitsHint}>{translation("Admin.ownLimits.hint")}</p>
      </div>

      <div className={styles.limitsGrid}>
        {OWN_LIMITS.map(([name, usage]) => {
          const custom = values[name] !== "";
          return (
            <div
              key={name}
              className={`${styles.limitCard} ${custom ? styles.limitCardOwn : ""}`}
            >
              <span className={styles.limitName}>{translation(`Admin.limits.${name}`)}</span>
              <span className={styles.limitFacts}>
                {translation("Admin.ownLimits.inPlan", {
                  limit: plan?.limits[name] ?? translation("Admin.plans.unlimited"),
                })}
                {usage
                  ? ` · ${translation("Admin.ownLimits.inUse", { used: org.usage[usage] })}`
                  : ""}
              </span>
              <input
                className={styles.input}
                inputMode="numeric"
                maxLength={6}
                disabled={busy}
                value={values[name]}
                placeholder={translation("Admin.ownLimits.samePlaceholder")}
                aria-label={translation("Admin.ownLimits.fieldLabel", {
                  limit: translation(`Admin.limits.${name}`),
                  org: org.name,
                })}
                onChange={(e) => ownLimits.setValue(name, e.target.value)}
              />
              {below.includes(name) ? (
                <span className={styles.limitsWarning}>
                  {translation("Admin.ownLimits.belowUsage", { used: org.usage[usage] })}
                </span>
              ) : null}
            </div>
          );
        })}
      </div>

      <div className={styles.limitsActions}>
        <button type="submit" className={styles.button} disabled={busy}>
          {translation("Admin.ownLimits.save")}
        </button>
        {hasOwnLimits(org) ? (
          <button
            type="button"
            className={styles.linkButton}
            disabled={busy}
            onClick={() => ownLimits.reset(org)}
          >
            {translation("Admin.ownLimits.reset")}
          </button>
        ) : null}
        <button type="button" className={styles.linkButton} disabled={busy} onClick={ownLimits.close}>
          {translation("Admin.cancel")}
        </button>
      </div>
    </form>
  );
}
