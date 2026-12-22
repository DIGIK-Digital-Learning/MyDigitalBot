import { INTERNAL_PLAN_NAME, LIMIT_ORDER } from "../lib/platformAdmin.constants";
import styles from "../admin.module.css";

const ROWS = ["durationDays", ...LIMIT_ORDER];

/* Os limites de cada plano, editáveis (o Interno, sem limites, não). */
export default function PlanLimitsSection({ translation, plans, drafts, busy, onDraft, onSave }) {
  return (
    <section className={styles.section}>
      <div className={styles.sectionHeading}>
        <h2>{translation("Admin.plans.title")}</h2>
        <p>{translation("Admin.plans.description")}</p>
      </div>

      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>{translation("Admin.plans.limit")}</th>
              {plans.map((plan) => (
                <th key={plan.id}>
                  {plan.name}
                  <span className={styles.muted}>
                    {translation("Admin.plans.orgCount", {
                      count: plan.orgCount,
                    })}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((name) => (
              <tr key={name}>
                <th scope="row">{translation(`Admin.limits.${name}`)}</th>
                {plans.map((plan) => (
                  <td key={plan.id}>
                    <input
                      className={styles.input}
                      inputMode="numeric"
                      /* O Interno (sem limites) não se edita. */
                      disabled={plan.name === INTERNAL_PLAN_NAME}
                      value={drafts[plan.id]?.[name] ?? ""}
                      placeholder={translation("Admin.plans.unlimited")}
                      aria-label={`${plan.name}: ${translation(`Admin.limits.${name}`)}`}
                      onChange={(e) => onDraft(plan.id, name, e.target.value)}
                    />
                  </td>
                ))}
              </tr>
            ))}
            <tr>
              <td />
              {plans.map((plan) => (
                <td key={plan.id}>
                  {plan.name === INTERNAL_PLAN_NAME ? (
                    <span className={styles.muted}>
                      {translation("Admin.plans.locked")}
                    </span>
                  ) : (
                    <button
                      type="button"
                      className={styles.button}
                      disabled={busy}
                      onClick={() => onSave(plan)}
                    >
                      {translation("Admin.plans.save")}
                    </button>
                  )}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <p className={styles.muted}>{translation("Admin.plans.hint")}</p>
    </section>
  );
}
