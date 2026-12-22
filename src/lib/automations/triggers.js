/*
 * Gatilhos que ainda não disparam: não há nada que os emita (message.read) ou
 * o trabalho que os processa não está agendado no vercel.json
 * (message.unread). Não se podem criar nem ativar regras com eles; as que já
 * existem podem ser pausadas e apagadas.
 *
 * Sem base de dados nem variáveis de ambiente: usado no ecrã e no servidor.
 */
export const UNAVAILABLE_TRIGGERS = ["message.read", "message.unread"];

export const TRIGGER_NOT_AVAILABLE = "TRIGGER_NOT_AVAILABLE";

export function isTriggerAvailable(triggerType) {
  return !UNAVAILABLE_TRIGGERS.includes(triggerType);
}
