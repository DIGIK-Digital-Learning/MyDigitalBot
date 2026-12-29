/* Contas puras da administração da plataforma (sem React nem pedidos). */

import { INTERNAL_PLAN_NAME, LIMIT_ORDER, OWN_LIMITS } from "./platformAdmin.constants";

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
  if (org.whatsappConnected === false) return 1;
  /* Com o Teams ativo e sem Tenant ID (#344), quem age é o cliente. */
  if (org.teamsConnected === false && org.teamsDisabled !== false) return 1;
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

/* A organização tem algum limite próprio (#331)? */
export function hasOwnLimits(org) {
  return Object.values(org.ownLimits || {}).some((value) => value != null);
}

/* Os limites próprios como texto, para os campos ("" = igual ao plano). */
export function ownLimitsDraft(org) {
  return Object.fromEntries(
    OWN_LIMITS.map(([name]) => [name, String(org.ownLimits?.[name] ?? "")]),
  );
}

/* Campos → o corpo a gravar ("" passa a null = igual ao plano). */
export function ownLimitsBody(draft) {
  return Object.fromEntries(
    OWN_LIMITS.map(([name]) => [name, draft[name] === "" ? null : Number(draft[name])]),
  );
}

/*
 * Os limites que ficam abaixo do que a organização já usa. Não se apaga
 * nada: só não pode criar mais até baixar o uso.
 */
export function limitsBelowUsage(org, planLimits, draft) {
  return OWN_LIMITS.filter(([name, usage]) => {
    if (!usage) return false;
    const limit = draft[name] === "" ? (planLimits?.[name] ?? null) : Number(draft[name]);
    return limit != null && org.usage[usage] > limit;
  }).map(([name]) => name);
}

/* Cêntimos → "299 €" ou "243,09 €". */
export function euros(cents, locale) {
  return new Intl.NumberFormat(locale === "en" ? "en-GB" : "pt-PT", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
    useGrouping: "always",
  }).format(cents / 100);
}

/* Planos que servem de ponto de partida a uma proposta: sem Demo nem Interno. */
export function offerPlans(plans) {
  return plans.filter((plan) => !plan.durationDays && plan.name !== INTERNAL_PLAN_NAME);
}

/*
 * Os campos da proposta (#332). Já havendo uma (mesmo cancelada), parte dos
 * valores dela; senão, do plano do cliente ou do primeiro que sirva.
 */
export function offerDraft(org, plans) {
  const choices = offerPlans(plans);
  const last = org.offer;
  const wanted = last?.planId ?? org.plan?.id;
  const plan = choices.find((item) => item.id === wanted) ?? choices[0];

  return {
    name: last?.name ?? "",
    planId: String(plan?.id ?? ""),
    amount: last ? (last.amountCents / 100).toFixed(2).replace(".", ",") : "",
    limits: ownLimitsDraft({ ownLimits: last?.limits }),
  };
}

export function offerBody(values) {
  return {
    name: values.name.trim(),
    planId: Number(values.planId),
    amount: values.amount,
    limits: ownLimitsBody(values.limits),
  };
}

/* Os limites com que o cliente fica: os da proposta e, onde vazio, os do plano. */
export function offerLimits(values, plan) {
  return Object.fromEntries(
    Object.entries(ownLimitsBody(values.limits)).map(([name, value]) => [
      name,
      value ?? plan?.limits[name] ?? null,
    ]),
  );
}
