/**
 * Histórico de atividade da organização (Definições → Atividade).
 *
 * Hoje não há regra de negócio entre a route e o repo: o service só
 * delega. Existe para a route nunca importar o repo, e para a próxima
 * regra (ex.: esconder áreas a certos tipos de utilizador) ter onde ficar.
 */
export { getOrgAuditLog } from "@/lib/repos/audit/auditLog.repo";
