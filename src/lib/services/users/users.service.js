/**
 * Utilizadores (pessoas que falam com o bot): criar, editar, apagar e as
 * ações em massa da lista.
 *
 * A route valida o pedido e o acesso (requireOwnedOrg / requireOrgForUser)
 * e passa o orgAuth. As recusas saem com throwHttpError / throwHttpResponse.
 */
import { AUDIT_ACTIONS, providedFields } from "@/lib/audit/auditEvents";
import {
  assertAssistantBelongsToOrg,
  assertAssistantsBelongToOrg,
  assertTagsBelongToOrg,
  assertUsersBelongToOrg,
} from "@/lib/auth/guards";
import { throwHttpError, throwHttpResponse } from "@/lib/http/httpErrors";
import {
  addAssistantToUsers,
  deleteUser,
  getUsersInOrg,
  setOnlyAssistantForUsers,
  updateUser,
} from "@/lib/repos/users/user.repo";
import { lookupAssistantName } from "@/lib/services/audit/auditLookups";
import { recordAuditEvent } from "@/lib/services/audit/recordAuditEvent";
import { createUserWithAutomations } from "@/lib/services/automations/createUserWithAutomations";
import {
  checkPlanActive,
  getOrgLimits,
  limitReachedBody,
} from "@/lib/services/plans/planLimits";
import { resolveAssistantAssignment } from "@/lib/users/assistantAssignment";

export { getUsersInOrg };

/** Os ids pedidos, se vierem; recusa o que não for array. */
async function safeAssistantIdsFor(orgAuth, assistantIds) {
  if (assistantIds !== undefined && !Array.isArray(assistantIds)) {
    throwHttpError("assistantIds must be an array", 400);
  }

  return assistantIds !== undefined
    ? await assertAssistantsBelongToOrg(orgAuth.admin, orgAuth.orgId, assistantIds)
    : undefined;
}

/**
 * Cria um utilizador. `name` já vem validado pela route.
 */
export async function createUserForOrg(
  orgAuth,
  {
    name,
    phoneNumber,
    phoneCountryCode,
    phoneNational,
    assistantId,
    assistantIds,
    email,
    teamsAadObjectId,
    teamsFromId,
  },
) {
  /* A Demo terminou (#209): ver continua, criar e enviar não. */
  const active = await checkPlanActive(orgAuth.orgId);
  if (active.body) throwHttpResponse(active.body, 403);

  const safeAssistantId = await assertAssistantBelongsToOrg(
    orgAuth.admin,
    orgAuth.orgId,
    assistantId,
  );

  const safeAssistantIds = await safeAssistantIdsFor(orgAuth, assistantIds);

  const assignment = resolveAssistantAssignment({
    assistantIds: safeAssistantIds,
    assistantId: safeAssistantId ?? undefined,
  });

  const normalizedNational =
    typeof phoneNational === "string" ? phoneNational.replace(/\s+/g, "") : "";

  const normalizedCode =
    typeof phoneCountryCode === "string" && phoneCountryCode.trim()
      ? phoneCountryCode.trim()
      : null;

  const fullPhone =
    phoneNumber ??
    (normalizedCode && normalizedNational
      ? `${normalizedCode}${normalizedNational.replace(/\D/g, "")}`
      : null);

  let newUser;
  try {
    newUser = await createUserWithAutomations({
      organizationId: orgAuth.orgId,
      name,
      email,
      assistantId: assignment?.activeId ?? null,
      assistantIds: assignment?.ids,
      phoneNumber: fullPhone,
      phoneCountryCode: normalizedCode,
      phoneNational: normalizedNational,
      teamsAadObjectId: teamsAadObjectId ?? null,
      teamsFromId: teamsFromId ?? null,
    });
  } catch (error) {
    if (error.code !== "USER_LIMIT_REACHED") throw error;

    /*
     * Quem recusa é a base de dados (create_user_with_plan_limit). Aqui só
     * se junta o plano e o máximo para o aviso; se não for possível lê-los,
     * o código chega na mesma.
     */
    const orgLimits = await getOrgLimits(orgAuth.orgId).catch(() => null);
    throwHttpResponse(limitReachedBody("USER_LIMIT_REACHED", "users", orgLimits), 409);
  }

  await recordAuditEvent(orgAuth, {
    action: AUDIT_ACTIONS.USER_CREATED,
    entityId: newUser?.id,
    entityLabel: newUser?.name ?? name,
    details: {
      email: newUser?.email ?? email ?? null,
      phone: newUser?.phone_number ?? fullPhone ?? null,
      assistantName: await lookupAssistantName(orgAuth.admin, safeAssistantId),
    },
  });

  return newUser;
}

/** Edita orgAuth.userId (requireOrgForUser). Só muda o que vier no pedido. */
export async function updateUserForOrg(
  orgAuth,
  {
    name,
    phoneNumber,
    phoneCountryCode,
    phoneNational,
    email,
    teamsAadObjectId,
    teamsFromId,
    assistantId,
    assistantIds,
    tagIds,
  },
) {
  const safeAssistantId =
    assistantId !== undefined
      ? await assertAssistantBelongsToOrg(orgAuth.admin, orgAuth.orgId, assistantId)
      : undefined;

  const safeAssistantIds = await safeAssistantIdsFor(orgAuth, assistantIds);

  let safeTagIds = undefined;

  if (tagIds !== undefined) {
    if (!Array.isArray(tagIds)) {
      throwHttpError("tagIds must be an array", 400);
    }

    safeTagIds = await assertTagsBelongToOrg(orgAuth.admin, orgAuth.orgId, tagIds);
  }

  const normalizedNational =
    typeof phoneNational === "string" ? phoneNational.replace(/\s+/g, "") : undefined;

  const normalizedCode =
    typeof phoneCountryCode === "string" && phoneCountryCode.trim()
      ? phoneCountryCode.trim()
      : typeof phoneCountryCode === "string"
        ? ""
        : undefined;

  const fullPhone =
    typeof phoneNumber === "string" && phoneNumber.trim()
      ? phoneNumber.trim()
      : normalizedCode && normalizedNational
        ? `${normalizedCode}${normalizedNational.replace(/\D/g, "")}`
        : undefined;

  const updatedUser = await updateUser(orgAuth.userId, {
    name,
    email,
    assistantId: safeAssistantId,
    assistantIds: safeAssistantIds,
    tagIds: safeTagIds,
    phoneNumber: fullPhone,
    phoneCountryCode: normalizedCode,
    phoneNational: normalizedNational,
    teamsAadObjectId,
    teamsFromId,
  });

  await recordAuditEvent(orgAuth, {
    action: AUDIT_ACTIONS.USER_UPDATED,
    entityId: orgAuth.userId,
    entityLabel: updatedUser?.name ?? orgAuth.targetUser?.name,
    details: {
      fields: providedFields({
        name,
        phoneNumber,
        phoneCountryCode,
        phoneNational,
        email,
        teamsAadObjectId,
        teamsFromId,
        assistantId,
        tagIds,
      }),
    },
  });

  return updatedUser;
}

/** Apaga orgAuth.userId (requireOrgForUser) e regista no histórico. */
export async function deleteUserForOrg(orgAuth) {
  await deleteUser(orgAuth.userId);

  await recordAuditEvent(orgAuth, {
    action: AUDIT_ACTIONS.USER_DELETED,
    entityId: orgAuth.userId,
    entityLabel: orgAuth.targetUser?.name,
    details: {
      email: orgAuth.targetUser?.email ?? null,
      phone: orgAuth.targetUser?.phone_number ?? null,
    },
  });
}

/**
 * Atribuir um assistente a vários utilizadores.
 * "add": junta o assistente aos já atribuídos e só o torna ativo em quem
 * não tinha nenhum. Sem modo: os utilizadores ficam só com este (#131).
 */
export async function setAssistantForUsers(orgAuth, { userIds, assistantId, mode }) {
  const safeUserIds = await assertUsersBelongToOrg(orgAuth.admin, orgAuth.orgId, userIds);

  const safeAssistantId = await assertAssistantBelongsToOrg(
    orgAuth.admin,
    orgAuth.orgId,
    assistantId,
  );

  if (mode === "add" && safeAssistantId) {
    await addAssistantToUsers(orgAuth.admin, {
      orgId: orgAuth.orgId,
      userIds: safeUserIds,
      assistantId: safeAssistantId,
    });
    // Tal como antes: o modo "add" não fica no histórico.
    return;
  }

  await setOnlyAssistantForUsers(orgAuth.admin, {
    orgId: orgAuth.orgId,
    userIds: safeUserIds,
    assistantId: safeAssistantId,
  });

  await recordAuditEvent(orgAuth, {
    action: AUDIT_ACTIONS.USER_BULK_UPDATED,
    details: {
      count: safeUserIds.length,
      userIds: safeUserIds,
      assistantId: safeAssistantId,
      assistantName: await lookupAssistantName(orgAuth.admin, safeAssistantId),
    },
  });
}

/**
 * Apaga vários utilizadores. Cada um é apagado à parte: as falhas vêm na
 * resposta e não impedem os outros.
 */
export async function deleteUsersForOrg(orgAuth, userIds) {
  const safeUserIds = await assertUsersBelongToOrg(orgAuth.admin, orgAuth.orgId, userIds);

  const results = await Promise.allSettled(safeUserIds.map((id) => deleteUser(id)));

  const failed = results
    .map((result, index) => ({ result, id: safeUserIds[index] }))
    .filter(({ result }) => result.status === "rejected")
    .map(({ result, id }) => ({
      id,
      error: result.reason?.message || "Failed to delete user",
    }));

  if (failed.length < safeUserIds.length) {
    const failedIds = new Set(failed.map((item) => item.id));
    await recordAuditEvent(orgAuth, {
      action: AUDIT_ACTIONS.USER_BULK_DELETED,
      details: {
        count: safeUserIds.length - failed.length,
        userIds: safeUserIds.filter((id) => !failedIds.has(id)),
        failedCount: failed.length,
      },
    });
  }

  return {
    ok: failed.length === 0,
    deleted: safeUserIds.length - failed.length,
    failedCount: failed.length,
    failed,
  };
}
