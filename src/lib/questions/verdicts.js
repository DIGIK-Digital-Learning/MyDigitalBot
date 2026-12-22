/**
 * Veredictos das respostas a perguntas abertas.
 *
 * Código puro, partilhado entre o browser (página de resultados) e o
 * servidor (avaliação pela IA, correção manual, relatórios). Por isso vive
 * aqui e não em services: um componente "use client" não pode importar
 * services.
 */

export const VERDICTS = ["completa", "parcial", "incompleta"];

/**
 * Veredicto que conta: o do administrador, quando corrigiu, senão o da IA.
 */
export function effectiveVerdict(answer) {
  return answer?.admin_verdict || answer?.verdict || null;
}
