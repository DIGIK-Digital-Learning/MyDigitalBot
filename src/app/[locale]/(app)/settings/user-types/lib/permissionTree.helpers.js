/*
 * Regras da árvore de permissões dos tipos de utilizador (#247): sem React.
 */

import { PERMISSION_TREE } from "@/lib/auth/permissions";

/* As chaves dos textos: «users.view» → «users_view». */
export const permissionTextKey = (permission) => permission.replace(/\./g, "_");

export function areaPermissions(area) {
  return area.view ? [area.view, ...area.actions] : [...area.actions];
}

/* Aplica as regras de dependência a uma mudança numa caixa. */
export function togglePermission(selected, permission, checked) {
  const next = new Set(selected);
  const area = PERMISSION_TREE.find((item) =>
    areaPermissions(item).includes(permission),
  );

  if (checked) {
    next.add(permission);
    if (area?.view && permission !== area.view) next.add(area.view);
  } else {
    next.delete(permission);
    if (area?.view === permission)
      area.actions.forEach((action) => next.delete(action));
  }
  return next;
}
