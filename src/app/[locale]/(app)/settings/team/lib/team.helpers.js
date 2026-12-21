/* Regras puras da página da Equipa (sem React nem pedidos). */

import { hasRoomFor } from "@/lib/plans/limitRules";

/* Os tipos que quem está na página pode dar. */
export function assignableTypes(team) {
  return (team?.types ?? []).filter((type) => type.canAssign);
}

/* Por omissão, o Editor (ou o primeiro que se pode dar). */
export function defaultInviteTypeId(types) {
  const fallback = types.find((type) => type.key === "editor") ?? types[0] ?? null;
  return fallback?.id ?? null;
}

/* O tipo de uma pessoa, mesmo que já não esteja na lista dos tipos. */
export function memberType(team, member) {
  return (
    (team?.types ?? []).find((type) => type.id === member.typeId) ?? {
      isSystem: Boolean(member.typeKey),
      key: member.typeKey,
      name: member.typeName,
    }
  );
}

/*
 * Porque é que uma pessoa não se pode mudar: o dono, a própria pessoa ou
 * alguém com mais poder. `null` quando se pode.
 */
export function memberLockReason(member) {
  if (member.isOwner) return "ownerLocked";
  if (member.isYou) return "selfLocked";
  if (!member.canManage) return "strongerLocked";
  return null;
}

/*
 * Limites do plano para convidar: contas da equipa e lugares de colaborador.
 * `fullKey` é o erro a mostrar no botão quando um deles está cheio.
 */
export function inviteLimits(team) {
  const teamFull = Boolean(team) && !hasRoomFor(team.limits.teamMembers, team.usage.teamMembers);
  const seatsFull = Boolean(team) && !hasRoomFor(team.limits.users, team.usage.users);
  const fullKey = teamFull
    ? "errors.TEAM_LIMIT_REACHED"
    : seatsFull
      ? "errors.USER_LIMIT_REACHED"
      : null;
  return { teamFull, seatsFull, fullKey };
}
