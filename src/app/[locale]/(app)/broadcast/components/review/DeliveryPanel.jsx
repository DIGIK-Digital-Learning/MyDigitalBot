import UsageCounter from "@/app/components/UsageCounter/UsageCounter";

import styles from "../../broadcast.module.css";
import SchedulePanel from "../panels/SchedulePanel";

/**
 * «Enviar agora» ou «Agendar», com o calendário por baixo. O calendário está
 * sempre à vista (#282): em «Enviar agora» fica cinzento e sem dar para mexer.
 */
export default function DeliveryPanel({
  schedule,
  sending,
  isChain,
  planLimits,
  planUsage,
  scheduledFull,
  translation,
}) {
  const scheduling = schedule.deliveryMode === "schedule";

  const modes = [
    ["now", "Broadcast.sendnow"],
    ["schedule", "Broadcast.scheduleBtn"],
  ];

  return (
    <>
      <div
        className={styles.deliveryModeSwitch}
        role="group"
        aria-label={translation("Broadcast.deliveryMode")}
      >
        {modes.map(([mode, label]) => (
          <button
            key={mode}
            type="button"
            className={`${styles.deliveryModeBtn} ${
              schedule.deliveryMode === mode ? styles.deliveryModeBtnActive : ""
            }`}
            aria-pressed={schedule.deliveryMode === mode}
            disabled={sending}
            onClick={() => schedule.chooseDeliveryMode(mode)}
          >
            {translation(label)}
          </button>
        ))}
      </div>

      {/*
        `inert` tira o calendário do clique, do teclado e dos leitores de ecrã
        enquanto não se escolhe «Agendar»; o cinzento é só do CSS.
      */}
      <section
        className={`${styles.reviewSchedule} ${
          scheduling ? "" : styles.reviewScheduleInactive
        }`}
        aria-label={translation("Broadcast.scheduleBtn")}
        data-testid="schedule-side"
        inert={!scheduling}
      >
        <SchedulePanel
          scheduledFor={schedule.scheduledFor}
          setScheduledFor={schedule.setScheduledFor}
          scheduleInvalid={schedule.scheduleInvalid}
          browserTimeZone={schedule.browserTimeZone}
          translation={translation}
          usage={
            isChain ? null : (
              <UsageCounter
                used={planUsage?.scheduledMessages}
                limit={planLimits?.scheduledMessages}
                label={translation("Plans.usage.scheduledLabel")}
                hint={translation("Plans.usage.scheduledHint")}
              />
            )
          }
          limitWarning={
            scheduledFull
              ? translation("Plans.limits.scheduled", {
                  limit: planLimits.scheduledMessages,
                })
              : null
          }
        />
      </section>
    </>
  );
}
