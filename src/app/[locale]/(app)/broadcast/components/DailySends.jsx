import UsageCounter from "@/app/components/UsageCounter/UsageCounter";

import styles from "../broadcast.module.css";

/* Envios de hoje no canal escolhido (#188); nada se o plano não tem limite. */
export default function DailySends({ dailySends, translation }) {
  if (!dailySends || dailySends.limit === null || dailySends.used === null) {
    return null;
  }

  return (
    <div className={styles.selectedLabel} data-testid="daily-sends">
      {translation("Plans.usage.dailyShort")}{" "}
      <UsageCounter
        used={dailySends.used}
        limit={dailySends.limit}
        label={translation("Plans.usage.dailyLabel")}
        hint={translation("Plans.usage.dailyHint", {
          time: dailySends.resetTime,
        })}
      />
    </div>
  );
}
