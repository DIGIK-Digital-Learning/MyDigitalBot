import { limitKeepingCurrent } from "@/lib/plans/limitRules";

/* Limite de assistentes do plano atingido: não se cria mais nenhum. */
export function isAssistantsFull(limits, usage) {
  return (
    limits?.assistants != null &&
    usage?.assistants != null &&
    usage.assistants >= limits.assistants
  );
}

/*
 * Limites do plano (#185). As instruções podem ir até ao maior entre o
 * limite e o tamanho guardado: um assistente criado antes do limite (ex.:
 * 7.405 caracteres) fica como está, mas não cresce. Sem limites carregados,
 * nada é bloqueado aqui; o servidor decide na mesma.
 */
export function instructionsLimits(limits, selected, draft) {
  const planLimit = limits?.assistantInstructionChars ?? null;
  const limit = limitKeepingCurrent(
    planLimit,
    String(selected?.instructions ?? "").length,
  );
  const draftLength = String(draft?.instructions ?? "").length;

  return {
    planLimit,
    limit,
    draftLength,
    tooLong: limit !== null && draftLength > limit,
  };
}

/*
 * Contador de ficheiros do assistente ("3 / 5"). O limite segue a regra do
 * servidor: uma coleção antiga acima do limite fica com o tamanho que tem.
 * Na edição conta os que ficam (existentes − marcados para tirar) mais os
 * novos escolhidos, para se ver o resultado antes de guardar.
 */
export function storeFileCounts(limits, vectorStore, removedFileIds, editFiles) {
  const existing = vectorStore?.files?.length ?? 0;

  return {
    existing,
    limit: limitKeepingCurrent(limits?.filesPerAssistant ?? null, existing),
    afterEdit: existing - removedFileIds.length + editFiles.length,
  };
}

/* Coleção nova: o limite de ficheiros de uma coleção vazia. */
export function newStoreFilesLimit(limits) {
  return limitKeepingCurrent(limits?.filesPerAssistant ?? null, 0);
}

/*
 * Quantos ficheiros ainda cabem quando se escolhem `pickedCount` novos,
 * havendo `existing` na coleção e `kept` que ficam. `null` quando cabem.
 */
export function filesOverLimit(limits, pickedCount, existing, kept) {
  const limit = limitKeepingCurrent(limits?.filesPerAssistant ?? null, existing);

  if (limit === null || kept + pickedCount <= limit) return null;

  return { remaining: Math.max(limit - kept, 0), limit };
}
