"use client";

import { useMemo, useState } from "react";

import {
  buildInitialScheduledDate,
  formatHour,
  formatMinute,
} from "../lib/helpers";

/* «Enviar agora» ou «Agendar», e a data e hora escolhidas. */
export default function useBroadcastSchedule({ locale, translation }) {
  const [deliveryMode, setDeliveryMode] = useState("now");

  const initialScheduledDate = useMemo(() => buildInitialScheduledDate(), []);
  const [scheduledFor, setScheduledFor] = useState(initialScheduledDate);

  const browserTimeZone = useMemo(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    [],
  );

  /*
   * A hora proposta é calculada ao abrir a página. Quem escreve a mensagem
   * durante uns minutos e só depois carrega em «Agendar» encontrava uma hora
   * já passada e o erro a vermelho: nesse caso, propõe-se a próxima válida.
   */
  function chooseDeliveryMode(mode) {
    if (mode === "schedule" && scheduledFor.getTime() <= Date.now()) {
      setScheduledFor(buildInitialScheduledDate());
    }
    setDeliveryMode(mode);
  }

  const scheduleInvalid =
    deliveryMode === "schedule" &&
    (!scheduledFor || scheduledFor.getTime() <= Date.now());

  const scheduleDateLabel = scheduledFor.toLocaleDateString(locale, {
    day: "2-digit",
    month: "2-digit",
  });
  const scheduleTimeLabel = `${formatHour(scheduledFor)}:${formatMinute(
    scheduledFor,
  )}`;
  const scheduleActionLabel = translation("Broadcast.scheduleFor", {
    date: scheduleDateLabel,
    time: scheduleTimeLabel,
  });

  return {
    deliveryMode,
    setDeliveryMode,
    chooseDeliveryMode,
    scheduledFor,
    setScheduledFor,
    scheduleInvalid,
    scheduleActionLabel,
    browserTimeZone,
  };
}
