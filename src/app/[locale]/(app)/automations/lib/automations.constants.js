import { isTriggerAvailable } from "@/lib/automations/triggers";

/* Gatilhos que se podem escolher numa regra. Os ícones estão em components/. */
export const TRIGGER_OPTIONS = [
  {
    value: "user.created",
    labelKey: "userCreated",
    descriptionKey: "triggerDescriptions.userCreated",
  },
  {
    value: "user.inactive",
    labelKey: "userInactive",
    descriptionKey: "triggerDescriptions.userInactive",
  },
  {
    value: "message.read",
    labelKey: "messageRead",
    descriptionKey: "triggerDescriptions.messageRead",
  },
  {
    value: "message.unread",
    labelKey: "messageUnread",
    descriptionKey: "triggerDescriptions.messageUnread",
  },
].map((option) => ({
  ...option,
  disabled: !isTriggerAvailable(option.value),
}));

/* Estados da fila que ainda não chegaram a um envio agendado concluído. */
export const IN_FLIGHT_QUEUE_STATUSES = new Set([
  "queued",
  "materialized",
  "processing",
]);

/* Separadores do ecrã. */
export const AUTOMATION_TABS = ["rules", "queue", "deliveries"];
