/* Constantes da administração da plataforma. */

/* Os limites pela ordem em que aparecem na tabela dos planos. */
export const LIMIT_ORDER = [
  "users",
  /* Contas com login e tipos de utilizador personalizados (#247). */
  "teamMembers",
  "customUserTypes",
  "assistants",
  "assistantInstructionChars",
  "filesPerAssistant",
  "automations",
  "scheduledMessages",
  "trackedLinks",
  "dailyMessagesPerChannel",
  "collaboratorWeeklyMessages",
  "messageChars",
  "filesPerMessage",
  "fileSizeMb",
  "chainMessages",
];

/* O uso que se mostra de cada organização, com o limite correspondente. */
export const USAGE_COLUMNS = [
  ["users", "users"],
  ["teamMembers", "teamMembers"],
  ["customUserTypes", "customUserTypes"],
  ["assistants", "assistants"],
  ["automations", "automations"],
  ["scheduledMessages", "scheduledMessages"],
  ["trackedLinks", "trackedLinks"],
];

/*
 * Os limites que se podem trocar só para uma organização (#331), com o uso
 * correspondente quando se conta (os outros mudam todos os dias).
 */
export const OWN_LIMITS = [
  ["users", "users"],
  ["teamMembers", "teamMembers"],
  ["assistants", "assistants"],
  ["automations", "automations"],
  ["dailyMessagesPerChannel", null],
  ["collaboratorWeeklyMessages", null],
];

export const INTERNAL_PLAN_NAME = "Interno";

/* Até onde se pode levar uma Demo de uma vez (o servidor valida o mesmo). */
export const MAX_END_DAYS_AHEAD = 90;

export const SEND_CHANNELS = ["whatsapp", "teams"];
