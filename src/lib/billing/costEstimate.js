/*
 * Quanto custa um cliente à DIGIK por mês, em euros e SEM IVA (#332). É uma
 * estimativa para decidir o preço de uma proposta: não entra em nenhuma conta
 * que o cliente pague.
 *
 * Os valores vêm da folha «Simulação de Custos MyDigitalBot - dez 2026.xlsx»
 * (14/12/2026): pessoas em Portugal e templates de marketing. Quando a folha
 * mudar, mudam-se só estas constantes.
 */
export const COSTS = {
  /* OpenAI (gpt-6-luna) por resposta do assistente: estimado, falta medir. */
  aiReply: 0.0084922917,
  birdMessage: 0.001,
  /* Meta, desde 01/10/2026: resposta/envio normal e template de abertura. */
  metaService: 0.0142,
  metaTemplate: 0.049,
  metaFreeServicePerMonth: 1000,
  /* Número de WhatsApp do cliente e a parte dele nos custos fixos. */
  whatsappNumber: 1,
  platformShare: 7.74,
};

const DAYS = 30;
/* Uso típico de uma pessoa: respostas por dia em cada canal, envios por mês. */
const TYPICAL = { repliesPerDay: 5, templates: 4, serviceSends: 4 };

function monthlyCost(users, { repliesPerDay, templates, serviceSends }) {
  const replies = repliesPerDay * DAYS;
  const service = Math.max(users * (replies + serviceSends) - COSTS.metaFreeServicePerMonth, 0);

  return (
    /* As respostas contam nos dois canais; o Teams só paga a OpenAI. */
    users * replies * 2 * COSTS.aiReply +
    users * (replies + templates + serviceSends) * COSTS.birdMessage +
    service * COSTS.metaService +
    users * templates * COSTS.metaTemplate +
    COSTS.whatsappNumber +
    COSTS.platformShare
  );
}

/**
 * Custo mensal com estes limites, em cêntimos: `typicalCents` (uso normal) e
 * `maxCents` (toda a gente no limite). Um limite vazio é «sem limite»: sem
 * utilizadores não há estimativa, e sem limite de mensagens não há máximo.
 */
export function estimateMonthlyCost({
  users,
  dailyMessagesPerChannel: daily,
  collaboratorWeeklyMessages: weekly,
}) {
  if (!users) return { typicalCents: null, maxCents: null };

  const sends = daily == null ? Infinity : daily * DAYS;
  const repliesMax = weekly == null ? Infinity : weekly / 7;
  /* Com a janela fechada sai no máximo 1 template por dia a cada pessoa. */
  const templatesMax = Math.min(sends, DAYS);

  const templates = Math.min(TYPICAL.templates, sends);
  const typical = monthlyCost(users, {
    repliesPerDay: Math.min(TYPICAL.repliesPerDay, repliesMax),
    templates,
    serviceSends: Math.min(TYPICAL.serviceSends, sends - templates),
  });
  const max =
    daily == null || weekly == null
      ? null
      : monthlyCost(users, {
          repliesPerDay: repliesMax,
          templates: templatesMax,
          serviceSends: sends - templatesMax,
        });

  return {
    typicalCents: Math.round(typical * 100),
    maxCents: max == null ? null : Math.round(max * 100),
  };
}

/**
 * O preço (sem IVA) chega para o custo? "loss" = abaixo do uso típico;
 * "risk" = só dá prejuízo se usarem tudo; "ok"; null = não se sabe.
 */
export function priceVerdict(netCents, { typicalCents, maxCents }) {
  if (netCents == null || typicalCents == null) return null;
  if (netCents < typicalCents) return "loss";
  if (maxCents == null || netCents < maxCents) return "risk";
  return "ok";
}
