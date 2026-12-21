/**
 * Conversas de um colaborador com o bot (página de Utilizadores → ver
 * mensagens).
 *
 * Sem regra de negócio por agora: o acesso é verificado na route pelos
 * guards (requireOrgForUser / requireOrgForThread) e o service delega no
 * repo, para a route não o importar.
 */
export { getThreadsForUser } from "@/lib/repos/conversations/threads.repo";
export { getMessagesInThread } from "@/lib/repos/conversations/messages.repo";
