"use client";

import { useState } from "react";

import { changeOffer, createOffer } from "@/lib/admin/admin.api";
import { isOpenOffer } from "@/lib/plans/offers";

import { offerBody, offerDraft, onlyDigits } from "../lib/platformAdmin.helpers";

/**
 * Proposta à medida de uma organização (#332): um painel aberto de cada vez.
 * `run`, `afterChange` e `showAlert` são os da página; `emails` diz se a app
 * manda a proposta ao cliente (#333) ou se é a DIGIK a enviá-la à mão.
 */
export default function useOrganizationOffer({
  translation,
  confirm,
  run,
  afterChange,
  showAlert,
  emails,
}) {
  /* { orgId, values } do painel aberto, ou null. */
  const [draft, setDraft] = useState(null);

  function toggle(org, plans) {
    setDraft((prev) =>
      prev?.orgId === org.id ? null : { orgId: org.id, values: offerDraft(org, plans) },
    );
  }

  function setField(name, value) {
    setDraft((prev) => ({ ...prev, values: { ...prev.values, [name]: value } }));
  }

  function setLimit(name, value) {
    setDraft((prev) => ({
      ...prev,
      values: {
        ...prev.values,
        limits: { ...prev.values.limits, [name]: onlyDigits(value).replace(/^0+/, "") },
      },
    }));
  }

  async function showError(error) {
    const key = `Admin.offer.errors.${error.code}`;
    await showAlert({
      title: translation("Common.error"),
      message: error.code && translation.has(key) ? translation(key) : error.message,
      tone: "danger",
    });
  }

  /* Grava o rascunho e deixa o painel aberto, para rever antes de enviar. */
  function save(org) {
    const body = offerBody(draft.values);
    return run(async () => {
      if (isOpenOffer(org.offer)) await changeOffer(org.offer.id, "edit", body);
      else await createOffer(org.id, body);
      await afterChange(org);
    }, showError);
  }

  /* `action`: send, renew ou cancel, sempre com confirmação. */
  async function act(org, action) {
    /* Enviar e renovar escrevem ao cliente quando os emails estão ligados. */
    const mailed = emails && ["send", "renew"].includes(action);
    const key = mailed ? `${action}Email` : action;
    const confirmed = await confirm({
      title: translation(`Admin.offer.${key}Title`),
      message: translation(`Admin.offer.${key}Message`, { org: org.name }),
      confirmText: translation(`Admin.offer.${key}`),
      cancelText: translation("Admin.offer.back"),
    });
    if (!confirmed) return;

    await run(async () => {
      /* O que está nos campos é o que segue: grava antes de enviar. */
      if (action === "send") await changeOffer(org.offer.id, "edit", offerBody(draft.values));
      const result = await changeOffer(org.offer.id, action);
      if (action === "cancel") setDraft(null);
      await afterChange(org);
      if (mailed && result?.email !== "sent") {
        await showAlert({
          title: translation("Admin.offer.emailFailedTitle"),
          message: translation("Admin.offer.emailFailedMessage"),
          tone: "danger",
        });
      }
    }, showError);
  }

  return { draft, emails, toggle, close: () => setDraft(null), setField, setLimit, save, act };
}
