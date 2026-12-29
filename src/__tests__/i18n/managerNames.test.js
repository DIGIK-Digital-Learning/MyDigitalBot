// @vitest-environment node

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import en from "@/messages/en.json";
import pt from "@/messages/pt.json";

/*
 * #341: quem entra na app é «Gestor» («Manager») e a página das respostas é
 * «Tabelas de perguntas» («Question tables»). Só mudam os textos: as
 * permissões, os endereços e as chaves do histórico continuam iguais.
 */

/* O site público tem o plano «Equipa» e fala da equipa de cada cliente. */
const SITE = [
  "LandingPage",
  "SolutionsPage",
  "ProductPage",
  "PricingPage",
  "HowItWorksPage",
  "Public",
  "HomeV2",
  "Pages",
];

function texts(value, path = "") {
  if (typeof value === "string") return [[path, value]];
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, child]) =>
    texts(child, path ? `${path}.${key}` : key),
  );
}

const appTexts = (messages) =>
  texts(messages).filter(([path]) => !SITE.includes(path.split(".")[0]));

const read = (path) => readFileSync(join(process.cwd(), path), "utf8");

describe("nomes de quem entra na app", () => {
  it("não sobra nenhum nome antigo nos ecrãs", () => {
    /* «Canal de equipa» é uma equipa do Teams, não a dos gestores. */
    const old = (messages, pattern) =>
      appTexts(messages).filter(
        ([path, text]) => !path.startsWith("TeamsGroups.") && pattern.test(text),
      );

    expect(
      old(pt, /\bEquipa\b|[Tt]ipos? de utilizador|[Cc]ontas com login/),
    ).toEqual([]);
    expect(
      old(en, /\bTeam\b|[Uu]ser types?|[Aa]ccounts with login|team accounts?/),
    ).toEqual([]);
  });

  it("as Definições, as páginas e o Histórico usam o mesmo nome", () => {
    for (const [messages, managers, types] of [
      [pt, "Gestores", "Tipos de gestor"],
      [en, "Managers", "Manager types"],
    ]) {
      expect(messages.Settings.tabs.team).toBe(managers);
      expect(messages.Team.title).toBe(managers);
      expect(messages.UserTypes.areas.team).toBe(managers);
      expect(messages.ActivityLog.Areas.team_member).toBe(managers);
      expect(messages.Settings.tabs.userTypes).toBe(types);
      expect(messages.UserTypes.title).toBe(types);
      expect(messages.ActivityLog.Areas.user_type).toBe(types);
    }
  });

  it("a equipa do MyDigitalBot e as equipas do Teams ficam como estavam", () => {
    expect(pt.ChannelPending.bannerWhatsapp).toContain("equipa do MyDigitalBot");
    expect(pt.TeamsGroups.type.channel).toBe("Canal de equipa");
    expect(read("src/lib/email/signupEmails.js")).toContain(
      "A equipa do MyDigitalBot vai ligar",
    );
  });
});

describe("Tabelas de perguntas", () => {
  it("tem o mesmo nome no menu, na página e nas permissões", () => {
    for (const [messages, name] of [
      [pt, "Tabelas de perguntas"],
      [en, "Question tables"],
    ]) {
      expect(messages.Nav.questions).toBe(name);
      expect(messages.Questions.title).toBe(name);
      expect(messages.UserTypes.areas.questions).toBe(name);
    }
  });

  it("os endereços e as permissões não mudaram", () => {
    const navbar = read("src/app/components/Navbar/Navbar.jsx");
    for (const href of [
      "/broadcast/questions",
      "/settings/team",
      "/settings/user-types",
    ]) {
      expect(navbar).toContain(`href="${href}"`);
    }

    const permissions = read("src/lib/auth/permissions.js");
    for (const key of ["team.view", "team.manage", "team.user_types"]) {
      expect(permissions).toContain(`"${key}"`);
    }
  });
});
