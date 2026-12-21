import styles from "../admin.module.css";

/* Experimentar a app como outro plano, na própria organização. */
export default function TryPlanSection({ translation, ownOrg, plans, busy, onSwitch }) {
  return (
    <section className={styles.section}>
      <div className={styles.sectionHeading}>
        <h2>{translation("Admin.try.title")}</h2>
        <p>{translation("Admin.try.description", { org: ownOrg.name })}</p>
      </div>

      <label className={styles.tryRow}>
        <span>{translation("Admin.try.label")}</span>
        <select
          className={styles.select}
          value={ownOrg.plan?.id ?? ""}
          disabled={busy}
          onChange={(e) => onSwitch(ownOrg, e.target.value)}
        >
          {plans.map((plan) => (
            <option key={plan.id} value={plan.id}>
              {plan.name}
            </option>
          ))}
        </select>
      </label>
    </section>
  );
}
