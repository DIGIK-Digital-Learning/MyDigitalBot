import { describe, expect, it } from "vitest";

import en from "@/messages/en.json";
import pt from "@/messages/pt.json";
import { jsxTexts, sourceFiles } from "../utils/textScan";

/*
 * Um texto escrito diretamente num componente aparece sempre na mesma língua.
 * Usa useTranslations e junta a chave a messages/pt.json e messages/en.json.
 */

/* Marcas e nomes técnicos: iguais nas duas línguas. */
const SAME_IN_BOTH = [
  /^(Microsoft )?Teams$/,
  /^WhatsApp:?$/,
  /^BSUID:$/,
  /^E-?mail:?$/,
  /^Link:?$/,
  /^DIGIK$/,
  /^min$/,
  /^Europe\/Lisbon$/,
  /^\{\{link\.$/,
  /^Threads$/,
  /^Popular$/,
  /^Enterprise$/,
  /^MyDigitalBot( logo)?$/,
  /^DIGIK - Digital Learning$/,
  /^Teams (Aad Object ID|From Id)$/,
  /^https?:\/\//,
  /^\(max-width/,
  /^[\d-]+:?X*$/,
];

/* Fora da app: modelo do Next e página de testes, sem ligação em lado nenhum. */
const IGNORED_FILES = [
  "src/app/page.js",
  "src/app/[locale]/(app)/private/page.js",
  "src/app/[locale]/(marketing)/components/SocialProof/",
];

const files = sourceFiles("src/app").filter(
  (file) =>
    !file.includes("/api/") &&
    !IGNORED_FILES.some((ignored) => file.startsWith(ignored)),
);

const keys = (node, prefix = "") =>
  Object.entries(node).flatMap(([key, value]) =>
    value && typeof value === "object"
      ? keys(value, `${prefix}${key}.`)
      : [`${prefix}${key}`],
  );

describe("textos dos ecrãs", () => {
  it("nenhum componente tem texto escrito à mão", () => {
    const fixed = files
      .flatMap(jsxTexts)
      .filter(({ text }) => !SAME_IN_BOTH.some((regex) => regex.test(text)))
      .map(({ text, where }) => `${where} «${text}»`);

    expect(fixed).toEqual([]);
  });

  it("português e inglês têm as mesmas chaves", () => {
    expect(keys(en).sort()).toEqual(keys(pt).sort());
  });
});
