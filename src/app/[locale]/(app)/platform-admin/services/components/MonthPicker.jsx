import { ChevronLeft, ChevronRight } from "lucide-react";

import { addMonths } from "@/lib/platform/serviceCosts";

import { formatMonth, monthOptions } from "../lib/services.helpers";
import styles from "../services.module.css";

/* O mês a ver: setas para o anterior e o seguinte, ou a lista. */
export default function MonthPicker({ page }) {
  const { t, locale, month, latestMonth, changeMonth, busy } = page;
  const options = monthOptions(latestMonth);

  return (
    <div className={styles.months}>
      <button
        type="button"
        className={styles.arrow}
        aria-label={t("previousMonth")}
        disabled={busy || month === options.at(-1)}
        onClick={() => changeMonth(addMonths(month, -1))}
      >
        <ChevronLeft aria-hidden size={18} />
      </button>
      <select
        className={styles.monthSelect}
        aria-label={t("month")}
        value={month}
        disabled={busy}
        onChange={(event) => changeMonth(event.target.value)}
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {formatMonth(option, locale)}
          </option>
        ))}
      </select>
      <button
        type="button"
        className={styles.arrow}
        aria-label={t("nextMonth")}
        disabled={busy || month === latestMonth}
        onClick={() => changeMonth(addMonths(month, 1))}
      >
        <ChevronRight aria-hidden size={18} />
      </button>
    </div>
  );
}
