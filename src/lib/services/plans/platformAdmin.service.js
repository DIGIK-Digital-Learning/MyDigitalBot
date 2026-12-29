import {
  getPlanById,
  getPlanByName,
  listOrganizationsWithPlan,
  listOwnerEmails,
  listPlans,
  setOrganizationLimits,
  setOrganizationPlan,
  setOrganizationPlanStart,
  updatePlan,
} from "@/lib/repos/plans/plans.repo";
import { platformAdminOrgIds } from "@/lib/auth/platformAdmin";
/* Colaboradores + contas da Equipa: partilham os lugares do plano (#247). */
import { countSeatsByOrg } from "@/lib/repos/users/user.repo";
import { countMembers } from "@/lib/repos/organizations/organizationMembers.repo";
import { countCustomTypes } from "@/lib/repos/organizations/userTypes.repo";
import { countAssistantsByOrg } from "@/lib/repos/assistants/assistants.repo";
import { countAutomationRulesByOrg } from "@/lib/repos/automations/automationRules.repo";
import { countManualQueuedBroadcasts } from "@/lib/repos/broadcast/scheduledBroadcasts.repo";
import { countAdminDailySends } from "@/lib/repos/plans/adminDailySends.repo";
import { countSavedTrackedLinks } from "@/lib/repos/broadcast/trackedLinkSaved.repo";
import {
  dailySendsDayStart,
  lisbonParts,
  lisbonWallTime,
} from "@/lib/plans/dailySends";
import { latestOffersByOrg } from "@/lib/repos/plans/organizationOffers.repo";
import { offerView } from "@/lib/plans/offers";
import { offerEmailsEnabled } from "@/lib/services/plans/offerNotices.service";
import { recordSystemAuditEvent } from "@/lib/services/audit/recordAuditEvent";
import { AUDIT_ACTIONS } from "@/lib/audit/auditEvents";
import {
  getOrganizationChannels,
  setOrganizationTeamsEnabled,
  setOrganizationWhatsappChannel,
} from "@/lib/repos/organizations/organizations.repo";
import {
  TEAMS_TENANT_MISSING,
  hasTeamsChannel,
  hasWhatsappChannel,
  isTeamsDisabled,
  isTeamsTenantMissing,
} from "@/lib/whatsapp/channel";

import {
  LIMIT_COLUMNS,
  LIMIT_OVERRIDE_COLUMNS,
  withOrgOverrides,
} from "./planLimits";

/*
 * Área de administração dos planos (#208), só para a equipa DIGIK: os planos
 * com os limites, e as organizações com o plano e o que já gastaram.
 */

export const INTERNAL_PLAN_NAME = "Interno";

const DAY_MS = 24 * 60 * 60 * 1000;

/*
 * Máximos técnicos, que nenhum plano pode passar: a base de dados só aceita
 * correntes até 10 passos e o Storage ficheiros até 50 MB.
 */
const TECHNICAL_MAX = { chainMessages: 10, fileSizeMb: 50 };

/* Um plano com os limites pelos nomes do código ("users", "trackedLinks"…). */
function toPlanView(row, orgCount = 0) {
  const limits = {};
  for (const [name, column] of Object.entries(LIMIT_COLUMNS)) {
    limits[name] = row[column] ?? null;
  }

  return {
    id: row.id,
    name: row.name,
    level: row.level,
    isPublic: row.is_public !== false,
    durationDays: row.duration_days ?? null,
    limits,
    orgCount,
  };
}

async function organizationUsage(orgId, now) {
  const [
    users,
    teamMembers,
    customUserTypes,
    assistants,
    automations,
    scheduledMessages,
    dailySends,
    trackedLinks,
  ] = await Promise.all([
    countSeatsByOrg(orgId),
    countMembers(orgId),
    countCustomTypes(orgId),
    countAssistantsByOrg(orgId),
    countAutomationRulesByOrg(orgId),
    countManualQueuedBroadcasts(orgId),
    countAdminDailySends(orgId, dailySendsDayStart(now)),
    countSavedTrackedLinks(orgId),
  ]);

  return {
    users,
    teamMembers,
    customUserTypes,
    assistants,
    automations,
    scheduledMessages,
    dailySends,
    trackedLinks,
  };
}

/* Os limites que a organização já passou (por exemplo, 4 utilizadores com 3). */
const OVER_LIMIT_CHECKS = [
  "users",
  "teamMembers",
  "customUserTypes",
  "assistants",
  "automations",
  "scheduledMessages",
  "trackedLinks",
];

function limitsOver(usage, limits) {
  if (!limits) return [];
  return OVER_LIMIT_CHECKS.filter(
    (name) => limits[name] != null && usage[name] > limits[name],
  );
}

/* Os limites próprios de uma organização (#331); null = vale o do plano. */
function ownLimits(org) {
  return Object.fromEntries(
    Object.entries(LIMIT_OVERRIDE_COLUMNS).map(([name, column]) => [
      name,
      org[column] ?? null,
    ]),
  );
}

/* Quando acaba um plano com prazo (a Demo). */
function planExpiry(startedAt, durationDays) {
  return startedAt && durationDays
    ? new Date(startedAt.getTime() + durationDays * DAY_MS)
    : null;
}

/* As organizações da DIGIK (1 e 2): só elas podem ter o plano Interno. */
function isPlatformOrg(orgId) {
  return platformAdminOrgIds().includes(Number(orgId));
}
/**
 * Tudo o que a página de administração mostra: os planos e cada organização
 * com o plano, os dias que faltam (num plano com prazo, como a Demo) e o uso
 * de cada limite.
 */
export async function getAdminOverview({ now = new Date() } = {}) {
  const [planRows, orgRows, offers] = await Promise.all([
    listPlans(),
    listOrganizationsWithPlan(),
    latestOffersByOrg(),
  ]);
  /* O email do dono é só informação: se falhar, a página mostra o resto. */
  const ownerEmails = await listOwnerEmails(
    orgRows.map((org) => org.owner_user_id),
  ).catch((error) => {
    console.warn("[Admin] owner emails unavailable", error?.message);
    return {};
  });

  const orgCountByPlan = {};
  for (const org of orgRows) {
    orgCountByPlan[org.plan_id] = (orgCountByPlan[org.plan_id] || 0) + 1;
  }

  const plans = planRows.map((row) =>
    toPlanView(row, orgCountByPlan[row.id] || 0),
  );
  const planById = new Map(plans.map((plan) => [plan.id, plan]));

  const organizations = await Promise.all(
    orgRows.map(async (org) => {
      const plan = planById.get(org.plan_id) || null;
      const startedAt = org.plan_started_at
        ? new Date(org.plan_started_at)
        : null;
      const expiresAt = planExpiry(startedAt, plan?.durationDays);
      const limits = plan ? withOrgOverrides(plan.limits, org) : null;
      const usage = await organizationUsage(org.id, now);

      return {
        id: org.id,
        name: org.name,
        ownerEmail: ownerEmails[org.owner_user_id] ?? null,
        /* À espera de ligação do WhatsApp (#301). */
        whatsappConnected: hasWhatsappChannel(org),
        teamsConnected: hasTeamsChannel(org),
        /* O que falta no Teams: a DIGIK ligá-lo ou o Tenant ID (#344). */
        teamsDisabled: isTeamsDisabled(org),
        teamsTenantMissing: isTeamsTenantMissing(org),
        isPlatformOrg: isPlatformOrg(org.id),
        overLimits: limitsOver(usage, limits),
        plan: plan ? { id: plan.id, name: plan.name } : null,
        startedAt,
        expiresAt,
        expired: Boolean(expiresAt) && now >= expiresAt,
        daysLeft: expiresAt
          ? Math.max(
              Math.ceil((expiresAt.getTime() - now.getTime()) / DAY_MS),
              0,
            )
          : null,
        limits,
        ownLimits: ownLimits(org),
        /* A proposta à medida mais recente (#332). */
        offer: offerView(offers.get(org.id), now),
        usage,
      };
    }),
  );

  return {
    plans,
    organizations,
    /* Se «Enviar proposta» manda mesmo o email ao cliente (#333). */
    offerEmails: offerEmailsEnabled(),
    internalPlanId:
      plans.find((plan) => plan.name === INTERNAL_PLAN_NAME)?.id ?? null,
  };
}

/**
 * Muda o plano de uma organização. O início passa a ser agora (a Demo conta
 * 7 dias a partir daqui). Fica no histórico do cliente como "Sistema", menos
 * quando é a própria organização do administrador a experimentar um plano.
 */
export async function changeOrganizationPlan({
  orgId,
  planId,
  adminOrgId,
  now = new Date(),
}) {
  const plan = await getPlanById(planId);
  if (!plan) return { error: "PLAN_NOT_FOUND" };

  /* O Interno (sem limites) é só da DIGIK: um clique por engano não o dá. */
  if (plan.name === INTERNAL_PLAN_NAME && !isPlatformOrg(orgId)) {
    return { error: "INTERNAL_PLAN_RESERVED" };
  }

  const previous = (await listOrganizationsWithPlan()).find(
    (org) => Number(org.id) === Number(orgId),
  );
  if (!previous) return { error: "ORG_NOT_FOUND" };

  const updated = await setOrganizationPlan(orgId, planId, { now });

  if (Number(orgId) !== Number(adminOrgId)) {
    const previousPlan = previous.plan_id
      ? await getPlanById(previous.plan_id)
      : null;

    await recordSystemAuditEvent(orgId, {
      action: AUDIT_ACTIONS.ORGANIZATION_PLAN_CHANGED,
      entityType: "organization",
      entityId: orgId,
      details: { from: previousPlan?.name ?? null, to: plan.name },
    });
  }

  return { organization: updated, plan: toPlanView(plan) };
}

/**
 * Valida os limites editados: um número inteiro positivo, ou null para "sem
 * limite". Devolve `{ patch }` com os nomes das colunas, ou `{ error }`.
 */
export function planLimitsPatch(input = {}) {
  const patch = {};

  for (const [name, value] of Object.entries(input.limits || {})) {
    const column = LIMIT_COLUMNS[name];
    if (!column) return { error: `Unknown limit: ${name}` };

    if (value === null || value === "") {
      patch[column] = null;
      continue;
    }

    const number = Number(value);
    if (!Number.isInteger(number) || number <= 0) {
      return { error: `Invalid value for ${name}` };
    }
    if (TECHNICAL_MAX[name] && number > TECHNICAL_MAX[name]) {
      return { error: `${name} cannot be above ${TECHNICAL_MAX[name]}` };
    }
    patch[column] = number;
  }

  if ("durationDays" in input) {
    const value = input.durationDays;
    if (value === null || value === "") {
      patch.duration_days = null;
    } else if (Number.isInteger(Number(value)) && Number(value) > 0) {
      patch.duration_days = Number(value);
    } else {
      return { error: "Invalid value for durationDays" };
    }
  }

  return { patch };
}

/* Acima disto é engano ao escrever, e não um limite combinado. */
const MAX_OWN_LIMIT = 1_000_000;

/**
 * Valida os limites próprios de uma organização (#331): um número inteiro
 * positivo, ou null para voltar ao limite do plano. Só os de
 * LIMIT_OVERRIDE_COLUMNS. Devolve `{ patch }` ou `{ error }`.
 */
export function ownLimitsPatch(limits) {
  const entries =
    limits && typeof limits === "object" && !Array.isArray(limits)
      ? Object.entries(limits)
      : [];
  if (!entries.length) return { error: "INVALID_LIMITS" };

  const patch = {};
  for (const [name, value] of entries) {
    const column = Object.hasOwn(LIMIT_OVERRIDE_COLUMNS, name)
      ? LIMIT_OVERRIDE_COLUMNS[name]
      : null;
    if (!column) return { error: "INVALID_LIMITS" };

    if (value !== null && !(Number.isInteger(value) && value > 0 && value <= MAX_OWN_LIMIT)) {
      return { error: "INVALID_LIMITS" };
    }
    patch[column] = value;
  }

  return { patch };
}

/**
 * Muda os limites próprios de uma organização, sem mudar de plano. Valem
 * logo. Fica no histórico do cliente o que mudou, de quanto para quanto.
 */
export async function changeOrganizationLimits({ orgId, limits, adminOrgId }) {
  const { patch, error } = ownLimitsPatch(limits);
  if (error) return { error };

  const org = (await listOrganizationsWithPlan()).find(
    (row) => Number(row.id) === Number(orgId),
  );
  if (!org) return { error: "ORG_NOT_FOUND" };

  const plan = org.plan_id ? await getPlanById(org.plan_id) : null;
  const planLimits = plan ? toPlanView(plan).limits : {};
  const before = withOrgOverrides(planLimits, org);

  const updated = await setOrganizationLimits(orgId, patch);
  if (!updated) return { error: "ORG_NOT_FOUND" };
  const after = withOrgOverrides(planLimits, updated);

  const changes = {};
  for (const name of Object.keys(LIMIT_OVERRIDE_COLUMNS)) {
    if (before[name] !== after[name]) {
      changes[name] = { from: before[name], to: after[name] };
    }
  }

  if (Object.keys(changes).length && Number(orgId) !== Number(adminOrgId)) {
    await recordSystemAuditEvent(orgId, {
      action: AUDIT_ACTIONS.ORGANIZATION_LIMITS_CHANGED,
      entityType: "organization",
      entityId: orgId,
      details: { limits: changes },
    });
  }

  return { limits: after, ownLimits: ownLimits(updated) };
}

/**
 * Prolonga um plano com prazo (a Demo) sem mudar de plano: mais `days` dias
 * a partir do fim atual, ou de hoje se já tiver terminado. Fica no histórico
 * do cliente.
 */
export async function extendOrganizationPlan({
  orgId,
  days = 7,
  adminOrgId,
  now = new Date(),
}) {
  if (!Number.isInteger(days) || days < 1 || days > 90) {
    return { error: "INVALID_DAYS" };
  }

  const org = (await listOrganizationsWithPlan()).find(
    (row) => Number(row.id) === Number(orgId),
  );
  if (!org) return { error: "ORG_NOT_FOUND" };

  const plan = org.plan_id ? await getPlanById(org.plan_id) : null;
  if (!plan?.duration_days) return { error: "PLAN_HAS_NO_DURATION" };

  const startedAt = org.plan_started_at ? new Date(org.plan_started_at) : now;
  const currentEnd = planExpiry(startedAt, plan.duration_days);
  const from = currentEnd > now ? currentEnd : now;
  const newEnd = new Date(from.getTime() + days * DAY_MS);
  const newStart = new Date(newEnd.getTime() - plan.duration_days * DAY_MS);

  await setOrganizationPlanStart(orgId, newStart);

  if (Number(orgId) !== Number(adminOrgId)) {
    await recordSystemAuditEvent(orgId, {
      action: AUDIT_ACTIONS.ORGANIZATION_PLAN_EXTENDED,
      entityType: "organization",
      entityId: orgId,
      details: { plan: plan.name, days, until: newEnd.toISOString() },
    });
  }

  return { expiresAt: newEnd };
}

/* O máximo que se pode dar de uma vez a uma Demo. */
const MAX_END_DAYS_AHEAD = 90;

/* "2026-11-04" → o fim desse dia em Lisboa (23:59), ou null se inválida. */
function endOfLisbonDay(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ""));
  if (!match) return null;

  const [year, month, day] = match.slice(1).map(Number);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day)
    return null;

  return lisbonWallTime(year, month, day, 23, 59);
}

/**
 * Escolhe o dia em que um plano com prazo (a Demo) termina: corrige um
 * "+7 dias" a mais ou dá um prazo à medida. O dia escolhido conta até às
 * 23:59 de Lisboa; não pode ser antes de hoje nem mais de 90 dias à frente.
 * Fica no histórico do cliente.
 */
export async function setOrganizationPlanEnd({
  orgId,
  endsOn,
  adminOrgId,
  now = new Date(),
}) {
  const endsAt = endOfLisbonDay(endsOn);
  if (!endsAt) return { error: "INVALID_DATE" };

  const today = lisbonParts(now);
  const todayEnd = lisbonWallTime(today.year, today.month, today.day, 23, 59);
  if (endsAt < todayEnd) return { error: "DATE_IN_THE_PAST" };
  if (endsAt.getTime() - now.getTime() > MAX_END_DAYS_AHEAD * DAY_MS) {
    return { error: "DATE_TOO_FAR" };
  }

  const org = (await listOrganizationsWithPlan()).find(
    (row) => Number(row.id) === Number(orgId),
  );
  if (!org) return { error: "ORG_NOT_FOUND" };

  const plan = org.plan_id ? await getPlanById(org.plan_id) : null;
  if (!plan?.duration_days) return { error: "PLAN_HAS_NO_DURATION" };

  const newStart = new Date(endsAt.getTime() - plan.duration_days * DAY_MS);
  await setOrganizationPlanStart(orgId, newStart);

  if (Number(orgId) !== Number(adminOrgId)) {
    await recordSystemAuditEvent(orgId, {
      action: AUDIT_ACTIONS.ORGANIZATION_PLAN_END_CHANGED,
      entityType: "organization",
      entityId: orgId,
      details: { plan: plan.name, until: endsAt.toISOString() },
    });
  }

  return { expiresAt: endsAt };
}

export async function updatePlanLimits(planId, input) {
  /* O Interno é o plano sem limites da DIGIK: não se edita. */
  const current = await getPlanById(planId);
  if (!current) return { error: "PLAN_NOT_FOUND" };
  if (current.name === INTERNAL_PLAN_NAME)
    return { error: "INTERNAL_PLAN_LOCKED" };

  const { patch, error } = planLimitsPatch(input);
  if (error) return { error };
  if (!Object.keys(patch).length) return { error: "Nothing to update" };

  const row = await updatePlan(planId, patch);
  if (!row) return { error: "PLAN_NOT_FOUND" };

  return { plan: toPlanView(row) };
}

/* Os canais do Bird são UUID; o WABA é um número. */
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const WABA_RE = /^\d{5,30}$/;

/**
 * A DIGIK liga o WhatsApp de uma organização à espera (#301): o canal do
 * Bird e, se o tiver, o WABA. O canal não pode estar noutra organização.
 * Fica no histórico do cliente.
 */
export async function connectOrganizationWhatsapp({
  orgId,
  channelId,
  wabaId,
  adminOrgId,
  deps = { setOrganizationWhatsappChannel, recordSystemAuditEvent },
}) {
  const channel = String(channelId ?? "").trim().toLowerCase();
  if (!UUID_RE.test(channel)) return { error: "INVALID_CHANNEL" };

  const waba = String(wabaId ?? "").trim();
  if (waba && !WABA_RE.test(waba)) return { error: "INVALID_WABA" };

  let org;
  try {
    org = await deps.setOrganizationWhatsappChannel(orgId, {
      channelId: channel,
      ...(waba ? { wabaId: waba } : {}),
    });
  } catch (error) {
    if (error?.code === "CHANNEL_TAKEN") return { error: "CHANNEL_TAKEN" };
    throw error;
  }
  if (!org) return { error: "ORG_NOT_FOUND" };

  if (Number(orgId) !== Number(adminOrgId)) {
    await deps.recordSystemAuditEvent(orgId, {
      action: AUDIT_ACTIONS.ORGANIZATION_WHATSAPP_CONNECTED,
      entityType: "organization",
      entityId: orgId,
      details: { wabaId: waba || null },
    });
  }

  return { channelId: org.channel_id, wabaId: org.waba_id ?? null };
}

/**
 * A DIGIK liga o Teams de uma organização à espera (#301). Fica no
 * histórico do cliente. Sem o Tenant ID não se liga (#344): o bot não
 * reconheceria ninguém dessa empresa.
 */
export async function connectOrganizationTeams({
  orgId,
  adminOrgId,
  deps = {
    getOrganizationChannels,
    setOrganizationTeamsEnabled,
    recordSystemAuditEvent,
  },
}) {
  const current = await deps.getOrganizationChannels(orgId);
  if (!current) return { error: "ORG_NOT_FOUND" };
  if (isTeamsTenantMissing(current)) return { error: TEAMS_TENANT_MISSING };

  const org = await deps.setOrganizationTeamsEnabled(orgId, true);
  if (!org) return { error: "ORG_NOT_FOUND" };

  if (Number(orgId) !== Number(adminOrgId)) {
    await deps.recordSystemAuditEvent(orgId, {
      action: AUDIT_ACTIONS.ORGANIZATION_TEAMS_CONNECTED,
      entityType: "organization",
      entityId: orgId,
      details: {},
    });
  }

  return { teamsEnabled: org.teams_enabled === true };
}

/*
 * Plano da organização do administrador da plataforma (#208), para o menu
 * mostrar "Administração" e para a faixa "Estás a experimentar o plano…".
 *
 * "A experimentar" é estar fora do Interno. Sem o plano Interno na base de
 * dados (a migração ainda não correu), não há para onde voltar: não conta
 * como estar a experimentar.
 */
export async function getAdminPlanStatus(org) {
  const [plan, internalPlan] = await Promise.all([
    org.plan_id ? getPlanById(org.plan_id) : null,
    getPlanByName(INTERNAL_PLAN_NAME),
  ]);

  return {
    plan: plan ? { id: plan.id, name: plan.name } : null,
    internalPlanId: internalPlan?.id ?? null,
    trying:
      Boolean(plan) &&
      Boolean(internalPlan) &&
      plan.name !== INTERNAL_PLAN_NAME,
  };
}
