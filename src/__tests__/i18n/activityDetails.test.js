import { createTranslator } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import { detailEntries } from "@/app/[locale]/(app)/settings/lib/activity.helpers";
import en from "@/messages/en.json";
import pt from "@/messages/pt.json";

vi.unmock("next-intl");

const show = (messages, locale, details) =>
  detailEntries(
    { details },
    createTranslator({ locale, messages, namespace: "ActivityLog" }),
    locale,
  ).map(({ label, value }) => `${label}: ${value}`);

describe("detalhes do histórico", () => {
  it("mostra nomes legíveis em vez das chaves guardadas", () => {
    const details = {
      typeKey: "viewer",
      existingAccount: false,
      stepIndex: 2,
      via: "purchase",
      error: "Missing recipients",
    };

    const texts = show(pt, "pt", details);
    expect(texts).toEqual(
      expect.arrayContaining([
        "Tipo de utilizador: Leitor",
        "Já tinha conta: Não",
        "N.º da mensagem: 2",
        "Motivo: Compra",
      ]),
    );
    expect(texts.join()).not.toMatch(/Missing|existingAccount/);

    expect(show(en, "en", details)).toEqual(
      expect.arrayContaining(["User type: Viewer", "Reason: Purchase"]),
    );
  });
});
