import { applyPeriod } from "@/lib/helpers/analytics.helpers";
import { OUTBOUND_ROLES } from "@/lib/repos/conversations/messages.repo";
import { countRows, fetchAllRows } from "./analyticsBase.repo";

/**
 * Conversas de grupo do Teams da organização.
 *
 * Num grupo, a resposta do bot fica registada com a pessoa que perguntou, por
 * isso só a conversa diz que é de grupo. A conversa não guarda a organização:
 * chega-se a ela pelos assistentes.
 */
async function getGroupThreadIds(orgId) {
  const assistants = await fetchAllRows("assistant", "id", (q) =>
    q.eq("organization_id", orgId).order("id"),
  );
  if (!assistants.length) return [];

  const threads = await fetchAllRows("thread", "id", (q) =>
    q
      .eq("scope", "group")
      .in(
        "assistant_id",
        assistants.map((assistant) => assistant.id),
      )
      .order("id"),
  );

  return threads.map((thread) => thread.id);
}

/**
 * Só as mensagens que a plataforma tentou enviar a uma pessoa (#339).
 *
 * É a base das taxas de leitura e de falha: ficam de fora as mensagens
 * escritas pelos colaboradores e as dos grupos do Teams, que não têm leitura
 * por pessoa.
 */
function applySentToPerson(query, orgId, groupThreadIds) {
  const outbound = query
    .eq("organization_id", orgId)
    .in("role", OUTBOUND_ROLES)
    .not("user_id", "is", null);

  /* `not.in` deixa de fora as linhas sem conversa, por isso vão à parte. */
  return groupThreadIds.length
    ? outbound.or(
        `thread_id.is.null,thread_id.not.in.(${groupThreadIds.join(",")})`,
      )
    : outbound;
}

/**
 * Vai buscar métricas das mensagens da organização.
 *
 * Devolve:
 * - total de mensagens;
 * - mensagens por canal;
 * - mensagens por role;
 * - mensagens enviadas a uma pessoa, sem as falhadas (`sent`);
 * - dessas, as lidas (`read`);
 * - tentativas de envio que falharam (`failed`).
 *
 * Não devolve as entregues: `delivered_at` só é preenchido quando a mensagem é
 * lida, por isso o número seria sempre igual ao das lidas.
 */
export async function getMessageMetrics(orgId, periodStart) {
  const groupThreadIds = await getGroupThreadIds(orgId);

  /**
   * Executa todas as contagens em paralelo.
   *
   * Isto evita fazer uma query de cada vez
   * e melhora a performance da API.
   */
  const [
    total,
    whatsapp,
    teams,
    userMessages,
    assistantMessages,
    sent,
    read,
    failed,
  ] = await Promise.all([
    /**
     * Conta todas as mensagens da organização dentro do período selecionado.
     */
    countRows("message", (q) =>
      applyPeriod(q.eq("organization_id", orgId), periodStart)
    ),

    /**
     * Conta mensagens enviadas ou recebidas pelo canal WhatsApp.
     */
    countRows("message", (q) =>
      applyPeriod(
        q.eq("organization_id", orgId).eq("channel", "whatsapp"),
        periodStart
      )
    ),

    /**
     * Conta mensagens enviadas ou recebidas pelo canal Teams.
     */
    countRows("message", (q) =>
      applyPeriod(
        q.eq("organization_id", orgId).eq("channel", "teams"),
        periodStart
      )
    ),

    /**
     * Conta mensagens criadas por utilizadores.
     */
    countRows("message", (q) =>
      applyPeriod(
        q.eq("organization_id", orgId).eq("role", "user"),
        periodStart
      )
    ),

    /**
     * Conta mensagens criadas pelo assistente.
     */
    countRows("message", (q) =>
      applyPeriod(
        q.eq("organization_id", orgId).eq("role", "assistant"),
        periodStart
      )
    ),

    /**
     * Conta mensagens enviadas a uma pessoa e que não falharam.
     */
    countRows("message", (q) =>
      applyPeriod(
        applySentToPerson(q, orgId, groupThreadIds).is("failed_at", null),
        periodStart
      )
    ),

    /**
     * Conta, das enviadas, as que foram lidas (read_at preenchido).
     *
     * As falhadas ficam de fora também aqui: a leitura no Teams marca tudo o
     * que está para trás, incluindo mensagens que não chegaram a sair.
     */
    countRows("message", (q) =>
      applyPeriod(
        applySentToPerson(q, orgId, groupThreadIds)
          .is("failed_at", null)
          .not("read_at", "is", null),
        periodStart
      )
    ),

    /**
     * Conta as tentativas de envio que falharam (failed_at preenchido).
     */
    countRows("message", (q) =>
      applyPeriod(
        applySentToPerson(q, orgId, groupThreadIds).not("failed_at", "is", null),
        periodStart
      )
    ),
  ]);

  /**
   * Devolve as métricas no formato usado pela dashboard.
   */
  return {
    total,
    whatsapp,
    teams,
    userMessages,
    assistantMessages,
    sent,
    read,
    failed,
  };
}