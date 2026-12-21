/* Regras puras dos tipos de utilizador (sem React nem pedidos). */

import { ALL_PERMISSIONS } from "@/lib/auth/permissions";

export const TYPE_NAME_MAX_LENGTH = 80;

/* O máximo vem do plano; sem limite (null), nunca se chega a ele. */
export function isTypeLimitReached(data) {
  return data ? data.limit != null && data.used >= data.limit : false;
}

/* Pela ordem do catálogo, para a base de dados ficar arrumada. */
export function permissionsInCatalogOrder(selected) {
  return ALL_PERMISSIONS.filter((permission) => selected.has(permission));
}

/* Ao duplicar, só fica o que quem duplica pode dar. */
export function duplicablePermissions(type, allowed) {
  return new Set(type.permissions.filter((permission) => allowed.has(permission)));
}

/* «Todas» ou «3 de 25». */
export function hasAllPermissions(type) {
  return type.permissions.length >= ALL_PERMISSIONS.length;
}
