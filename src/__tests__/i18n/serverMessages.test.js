import { describe, expect, it } from "vitest";

import en from "@/messages/en.json";
import pt from "@/messages/pt.json";
import { SERVER_MESSAGES } from "@/lib/i18n/serverMessages";
import {
  isKnownServerMessage,
  translateServerMessage,
} from "@/lib/i18n/translateServerMessage";
import { errorPhrases, sourceFiles } from "../utils/textScan";

/* O que daqui sai nunca chega a um ecrã da app: registos, crons, bot e emails. */
const NEVER_ON_SCREEN = [
  /* Webhook do Stripe: respostas ao Stripe, erros internos e motivos gravados na compra. */
  "src/app/api/billing/webhook/",
  "src/app/api/billing/gestix/",
  "src/lib/billing/stripeEvent.js",
  "src/lib/billing/stripeProvider.js",
  "src/lib/services/billing/stripeWebhook.service.js",
  "src/app/api/cron/",
  "src/app/api/messagebird/",
  "src/app/api/teams/messages/",
  "src/lib/audit/auditEvents.js",
  "src/lib/bot/",
  "src/lib/email/",
  "src/lib/repos/",
  "src/lib/services/openai/",
  "src/lib/services/teams/webhook/",
  "src/lib/services/whatsapp/webhook/",
];

/* Estes repos lançam erros que a route devolve tal como estão. */
const REPOS_ON_SCREEN = [
  "src/lib/repos/automations/automationRules.repo.js",
  "src/lib/repos/organizations/",
  "src/lib/repos/users/",
  "src/lib/repos/assistants/store.repo.js",
  "src/lib/repos/broadcast/messageChain.repo.js",
];

/* Campos com o mesmo nome, mas que não são mensagens. */
const NOT_MESSAGES = new Set([
  // Instrução para a IA (suggestMessageText.js).
  "É uma mensagem de microlearning: uma ideia só, clara e útil, que se lê em menos de um minuto.",
]);

const startsWithAny = (file, list) => list.some((item) => file.startsWith(item));

const files = [
  ...sourceFiles("src/lib"),
  ...sourceFiles("src/app").filter(
    (file) => file.includes("/api/") || /\/(lib|hooks)\//.test(file),
  ),
].filter(
  (file) =>
    !startsWithAny(file, NEVER_ON_SCREEN) || startsWithAny(file, REPOS_ON_SCREEN),
);

describe("frases do servidor", () => {
  it("todas têm tradução no catálogo", () => {
    const missing = files
      .flatMap(errorPhrases)
      .filter(({ text }) => !NOT_MESSAGES.has(text))
      .filter(({ text }) => !isKnownServerMessage(text.replaceAll("${}", "7")))
      .map(({ text, where }) => `${where} «${text}»`);

    expect(missing).toEqual([]);
  });

  /*
   * O aviso não sabe se o texto já vem traduzido. Se um texto das traduções
   * (ou do catálogo) se parecesse com uma frase do servidor, era trocado.
   */
  it("não troca textos que já estão traduzidos", () => {
    const values = (node) =>
      typeof node === "string"
        ? [node]
        : Object.values(node ?? {}).flatMap(values);
    const changed = (texts, locale) =>
      texts.filter((text) => translateServerMessage(text, locale) !== text);

    expect(changed(values(en), "en")).toEqual([]);
    expect(changed(values(pt), "pt")).toEqual([]);
    expect(changed(SERVER_MESSAGES.map((entry) => entry.en), "en")).toEqual([]);
    expect(changed(SERVER_MESSAGES.map((entry) => entry.pt), "pt")).toEqual([]);
  });

  it("cada entrada tem as duas línguas e só usa valores que existem", () => {
    const names = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);

    for (const entry of SERVER_MESSAGES) {
      expect(entry.pt, entry.from[0]).toBeTruthy();
      expect(entry.en, entry.from[0]).toBeTruthy();
      expect(new Set(names(entry.pt))).toEqual(new Set(names(entry.en)));
      for (const phrase of entry.from) {
        expect(names(phrase)).toEqual(expect.arrayContaining(names(entry.pt)));
      }
    }
  });
});

describe("translateServerMessage", () => {
  const WAITING =
    "Some messages are waiting for the opening template's Quick Reply. They will be delivered after the contact taps its button.";

  it("traduz para a língua escolhida", () => {
    expect(translateServerMessage(WAITING, "pt")).toContain("mensagem de abertura");
    expect(translateServerMessage(WAITING, "en")).toContain("opening message");
  });

  it("também passa para inglês o que o servidor escreve em português", () => {
    expect(translateServerMessage("A imagem não foi gerada.", "en")).toBe(
      "Couldn't create the image.",
    );
  });

  it("mantém os valores da frase", () => {
    expect(
      translateServerMessage("A quiz needs between 2 and 10 options", "pt"),
    ).toBe("Junta entre 2 e 10 opções.");
  });

  it("traduz a frase que vem dentro de outra", () => {
    expect(
      translateServerMessage("Message 2: Every quiz option needs a label", "pt"),
    ).toBe("Mensagem 2: Todas as opções têm de ter texto.");
  });

  it("a frase específica ganha à geral", () => {
    expect(translateServerMessage("Invalid timezone", "pt")).toBe(
      "O fuso horário não é válido.",
    );
  });

  it("deixa igual o que não conhece", () => {
    expect(translateServerMessage("Motivo da Meta 131026", "pt")).toBe(
      "Motivo da Meta 131026",
    );
    expect(translateServerMessage(null, "pt")).toBe(null);
  });
});
