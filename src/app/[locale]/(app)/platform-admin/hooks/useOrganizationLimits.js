"use client";

import { useState } from "react";

import { updateOrganizationLimits } from "@/lib/admin/admin.api";

import {
  limitsBelowUsage,
  onlyDigits,
  ownLimitsBody,
  ownLimitsDraft,
} from "../lib/platformAdmin.helpers";

/**
 * Limites próprios de uma organização (#331): um painel aberto de cada vez,
 * com os campos por gravar. `run` e `afterChange` são os da página.
 */
export default function useOrganizationLimits({ translation, confirm, run, afterChange }) {
  /* { orgId, values } do painel aberto, ou null. */
  const [draft, setDraft] = useState(null);

  function toggle(org) {
    setDraft((prev) =>
      prev?.orgId === org.id ? null : { orgId: org.id, values: ownLimitsDraft(org) },
    );
  }

  function setValue(name, value) {
    setDraft((prev) => ({
      ...prev,
      /* Sem zeros à esquerda: um limite de 0 não existe. */
      values: { ...prev.values, [name]: onlyDigits(value).replace(/^0+/, "") },
    }));
  }

  async function apply(org, values, texts) {
    const confirmed = await confirm({ ...texts, cancelText: translation("Admin.cancel") });
    if (!confirmed) return;

    await run(async () => {
      await updateOrganizationLimits(org.id, ownLimitsBody(values));
      setDraft(null);
      await afterChange(org);
    });
  }

  function save(org, planLimits) {
    const below = limitsBelowUsage(org, planLimits, draft.values);
    return apply(org, draft.values, {
      title: translation("Admin.ownLimits.confirmTitle"),
      message: translation(
        below.length ? "Admin.ownLimits.confirmBelow" : "Admin.ownLimits.confirmMessage",
        { org: org.name },
      ),
      confirmText: translation("Admin.ownLimits.save"),
    });
  }

  /* Tira todos os limites próprios: volta a valer o plano. */
  function reset(org) {
    return apply(org, ownLimitsDraft({}), {
      title: translation("Admin.ownLimits.resetTitle"),
      message: translation("Admin.ownLimits.resetMessage", {
        org: org.name,
        plan: org.plan?.name ?? "",
      }),
      confirmText: translation("Admin.ownLimits.reset"),
    });
  }

  return { draft, toggle, close: () => setDraft(null), setValue, save, reset };
}
