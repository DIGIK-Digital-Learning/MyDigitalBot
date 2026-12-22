import { useTranslations } from "next-intl";

import styles from "../automations.module.css";

const STATUS_META = {
  queued: { className: styles.chipDark },
  materialized: { className: styles.chip },
  processing: { className: styles.chip },
  sent: { className: styles.chipSuccess || styles.chip },
  partial: { className: styles.chip },
  failed: { className: styles.rowActBtnDanger },
  cancelled: { className: styles.chipDark },
  skipped: { className: styles.chipDark },
};

export default function RunStatusChip({ status }) {
  const translation = useTranslations("Automations.statuses");
  const meta = STATUS_META[status] || { className: styles.chipDark };

  return (
    <span className={`${styles.chip} ${meta.className || ""}`}>
      {status && translation.has(status) ? translation(status) : status || "-"}
    </span>
  );
}
