import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
  SETTINGS_SECTIONS,
  hrefFromLegacyTab,
} from "@/app/[locale]/(app)/settings/lib/settingsSections";

/*
 * As Definições dividem-se em três páginas, com submenu na barra lateral
 * como as Mensagens: Organização, Integrações e Histórico de atividade.
 * Antes eram separadores na mesma página (#239), com ?tab=… no endereço.
 */

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const exists = (path) => existsSync(new URL(path, import.meta.url));
const SETTINGS = "../../app/[locale]/(app)/settings";

describe("páginas das Definições", () => {
  it("são cinco, cada uma com o seu endereço", () => {
    expect(SETTINGS_SECTIONS.map((section) => section.href)).toEqual([
      "/settings",
      "/settings/team",
      "/settings/user-types",
      "/settings/integrations",
      "/settings/activity",
    ]);
    expect(exists(`${SETTINGS}/page.jsx`)).toBe(true);
    expect(exists(`${SETTINGS}/team/page.jsx`)).toBe(true);
    expect(exists(`${SETTINGS}/user-types/page.jsx`)).toBe(true);
    expect(exists(`${SETTINGS}/integrations/page.jsx`)).toBe(true);
    expect(exists(`${SETTINGS}/activity/page.jsx`)).toBe(true);
  });

  it("cada página mostra a sua secção", () => {
    expect(read(`${SETTINGS}/page.jsx`)).toContain(
      '<SettingsView section="organization" />',
    );
    expect(read(`${SETTINGS}/integrations/page.jsx`)).toContain(
      '<SettingsView section="integrations" />',
    );
    expect(read(`${SETTINGS}/activity/page.jsx`)).toContain(
      '<SettingsView section="activity" />',
    );
  });

  it("o Histórico não pede as definições da organização (quem só vê o histórico, como o Editor, não recebe «Forbidden»)", () => {
    const view = read(`${SETTINGS}/hooks/useOrganizationSettings.js`);
    expect(view).toContain('const needsSettings = section !== "activity";');
    expect(view).toMatch(/if \(!needsSettings\) \{\s*setLoading\(false\);\s*return;\s*\}\s*loadSettings\(\);/);
  });

  it("os links antigos com ?tab=… levam à página nova", () => {
    expect(hrefFromLegacyTab("integracoes")).toBe("/settings/integrations");
    expect(hrefFromLegacyTab("historico")).toBe("/settings/activity");
    expect(hrefFromLegacyTab("organizacao")).toBeNull();
    expect(hrefFromLegacyTab(undefined)).toBeNull();
    expect(read(`${SETTINGS}/page.jsx`)).toContain(
      "redirect({ href: legacyHref",
    );
  });

  it("já não há separadores na página", () => {
    const view = read(`${SETTINGS}/components/SettingsView.jsx`);
    expect(view).not.toContain("PageTabs");
    expect(view).not.toContain("searchParams");
  });

  it("a mensagem de abertura fica nas Integrações", () => {
    const view = read(`${SETTINGS}/components/SettingsView.jsx`);
    const integrations = view.slice(view.indexOf('section === "integrations"'));
    expect(integrations.indexOf("<OpeningMessageSettings")).toBeLessThan(
      integrations.indexOf('section === "activity"'),
    );
  });

  it("ocupa a largura toda, como as outras páginas", () => {
    expect(read(`${SETTINGS}/settings.module.css`)).not.toMatch(/min\(1100px/);
  });
});

describe("submenu das Definições na barra lateral", () => {
  const navbar = read("../../app/components/Navbar/Navbar.jsx");

  it("tem as quatro páginas, como o submenu das Mensagens", () => {
    expect(navbar).toContain('aria-controls="settings-subnav"');
    for (const href of [
      "/settings",
      "/settings/team",
      "/settings/user-types",
      "/settings/integrations",
      "/settings/activity",
    ]) {
      expect(navbar).toContain(`href="${href}"`);
    }
  });

  it("fica na lista com as outras funcionalidades; a Administração e o Sair no fundo", () => {
    const navEnd = navbar.indexOf("</nav>");
    expect(navbar.indexOf('aria-controls="broadcast-subnav"')).toBeLessThan(
      navbar.indexOf('aria-controls="settings-subnav"'),
    );
    expect(navbar.indexOf('aria-controls="settings-subnav"')).toBeLessThan(
      navEnd,
    );
    /* A Administração fica no fundo, por cima do Sair. */
    expect(navbar.indexOf('href="/platform-admin"')).toBeGreaterThan(navEnd);
    expect(navbar.indexOf('href="/platform-admin"')).toBeLessThan(
      navbar.indexOf("onClick={handleSignOut}"),
    );
    expect(navbar.indexOf("onClick={handleSignOut}")).toBeGreaterThan(navEnd);
  });

  it("a Organização só fica marcada na própria página", () => {
    expect(navbar).toContain('isExactActive("/settings")');
  });

  it("tem os nomes em PT e EN", () => {
    const pt = JSON.parse(read("../../messages/pt.json"));
    const en = JSON.parse(read("../../messages/en.json"));
    expect(pt.Settings.tabs).toEqual({
      organization: "Organização",
      team: "Gestores",
      userTypes: "Tipos de gestor",
      integrations: "Integrações",
      activity: "Histórico de atividade",
      plan: "Plano e pagamento",
    });
    expect(en.Settings.tabs).toEqual({
      organization: "Organization",
      team: "Managers",
      userTypes: "Manager types",
      integrations: "Integrations",
      activity: "Activity history",
      plan: "Plan and billing",
    });
  });
});
