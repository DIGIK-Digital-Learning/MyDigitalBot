/* Contas puras da administração da plataforma (sem React nem pedidos). */

import { INTERNAL_PLAN_NAME, LIMIT_ORDER } from "./platformAdmin.constants";

/* O dia de uma data em Lisboa, no formato dos campos de data ("2026-11-04"). */
export function lisbonDate(value) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Lisbon",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(value));
}

/* "2026-11-04" → "04/11/2026". */
export function dayMonthYear(isoDay) {
  const [year, month, day] = isoDay.split("-");
  return `${day}/${month}/${year}`;
}

/*
 * Ordem da lista: primeiro o que pede atenção (Demos terminadas, depois as que
 * acabam mais cedo, depois as que passaram algum limite) e o resto por nome.
 */
export function attentionRank(org) {
  if (org.expired) return 0;
  /* Canais à espera de ligação (#301): a DIGIK tem de agir. */
  if (org.whatsappConnected === false || org.teamsConnected === false) return 1;
  if (org.expiresAt) return 2;
  if (org.overLimits?.length) return 3;
  return 4;
}

export function compareOrganizations(a, b) {
  const rank = attentionRank(a) - attentionRank(b);
  if (rank) return rank;
  if (a.expiresAt && b.expiresAt) return (a.daysLeft ?? 0) - (b.daysLeft ?? 0);
  return String(a.name).localeCompare(String(b.name), "pt");
}

/* Pesquisa pelo nome ou pelo email do dono, com o que pede atenção no topo. */
export function filterOrganizations(organizations, query) {
  const term = query.trim().toLowerCase();
  return (organizations || [])
    .filter(
      (org) =>
        !term ||
        String(org.name).toLowerCase().includes(term) ||
        String(org.ownerEmail || "")
          .toLowerCase()
          .includes(term),
    )
    .sort(compareOrganizations);
}

/* Planos que se podem escolher para uma organização: o Interno só às da DIGIK. */
export function selectablePlans(org, plans) {
  return plans.filter(
    (plan) =>
      org.isPlatformOrg ||
      plan.name !== INTERNAL_PLAN_NAME ||
      plan.id === org.plan?.id,
  );
}

/* Os valores de um plano como texto, para os campos ("" = sem limite). */
export function planDraft(plan) {
  const draft = { durationDays: plan.durationDays ?? "" };
  for (const name of LIMIT_ORDER) draft[name] = plan.limits[name] ?? "";
  return draft;
}

/* Campos do plano → o corpo a gravar ("" passa a null = sem limite). */
export function planLimitsBody(draft) {
  const limits = {};
  for (const name of LIMIT_ORDER) {
    limits[name] = draft[name] === "" ? null : Number(draft[name]);
  }
  return {
    limits,
    durationDays: draft.durationDays === "" ? null : Number(draft.durationDays),
  };
}

/* Só dígitos nos campos dos limites. */
export function onlyDigits(value) {
  return value.replace(/[^\d]/g, "");
}
