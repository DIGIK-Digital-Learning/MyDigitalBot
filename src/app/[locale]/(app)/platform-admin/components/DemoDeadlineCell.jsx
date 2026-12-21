import { MAX_END_DAYS_AHEAD } from "../lib/platformAdmin.constants";
import { lisbonDate } from "../lib/platformAdmin.helpers";
import styles from "../admin.module.css";

const DAY_MS = 24 * 60 * 60 * 1000;

/* Dias que faltam (ou «terminou»), calendário, «Aplicar», «+7 dias» e «Desfazer». */
export default function DemoDeadlineCell({ translation, org, busy, deadlines }) {
  if (!org.expiresAt) return "—";

  const { endDrafts, endHistory } = deadlines;
  const current = lisbonDate(org.expiresAt);
  const history = endHistory[org.id];

  return (
    <span className={styles.deadline}>
      {org.expired ? (
        <span className={styles.danger}>{translation("Admin.organizations.ended")}</span>
      ) : (
        translation("Admin.organizations.daysLeft", {
          days: org.daysLeft,
        })
      )}
      <input
        type="date"
        className={styles.dateInput}
        value={endDrafts[org.id] ?? current}
        min={lisbonDate(Date.now())}
        max={lisbonDate(Date.now() + MAX_END_DAYS_AHEAD * DAY_MS)}
        disabled={busy}
        aria-label={translation("Admin.organizations.endsOn", {
          org: org.name,
        })}
        title={translation("Admin.organizations.endsOn", {
          org: org.name,
        })}
        onChange={(e) => deadlines.setEndDraft(org.id, e.target.value)}
      />
      {/* Só com uma data nova escolhida. */}
      {endDrafts[org.id] && endDrafts[org.id] !== current ? (
        <button
          type="button"
          className={styles.applyButton}
          disabled={busy}
          onClick={() => deadlines.applyPlanEnd(org)}
        >
          {translation("Admin.organizations.apply")}
        </button>
      ) : null}
      <button
        type="button"
        className={styles.linkButton}
        disabled={busy}
        onClick={() => deadlines.extendPlan(org)}
      >
        {translation("Admin.organizations.extendShort")}
      </button>
      {/* Depois de uma mudança nesta visita à página. */}
      {history?.length ? (
        <button
          type="button"
          className={styles.linkButton}
          disabled={busy}
          title={translation("Admin.organizations.undoHint", {
            date: history[history.length - 1].split("-").reverse().join("/"),
          })}
          onClick={() => deadlines.undoPlanEnd(org)}
        >
          {translation("Admin.organizations.undo")}
        </button>
      ) : null}
    </span>
  );
}
