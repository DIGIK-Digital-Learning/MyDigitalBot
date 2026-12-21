import styles from "../automations.module.css";

const STATUS_META = {
  queued: { label: "Queued", className: styles.chipDark },
  materialized: { label: "Materialized", className: styles.chip },
  processing: { label: "Processing", className: styles.chip },
  sent: { label: "Sent", className: styles.chipSuccess || styles.chip },
  partial: { label: "Partial", className: styles.chip },
  failed: { label: "Failed", className: styles.rowActBtnDanger },
  cancelled: { label: "Cancelled", className: styles.chipDark },
  skipped: { label: "Skipped", className: styles.chipDark },
};

export default function RunStatusChip({ status }) {
  const meta = STATUS_META[status] || {
    label: status || "-",
    className: styles.chipDark,
  };

  return (
    <span className={`${styles.chip} ${meta.className || ""}`}>
      {meta.label}
    </span>
  );
}
