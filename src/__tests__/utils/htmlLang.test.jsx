import { readFileSync } from "node:fs";
import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

/*
 * #243: o `<html lang>` vinha do cookie NEXT_LOCALE (e "en" sem cookie).
 * Na primeira visita uma página em PT dizia que estava em inglês, e depois
 * de mudar de língua ficava a antiga até recarregar.
 */

const mocks = vi.hoisted(() => ({ locale: "pt" }));

vi.mock("next-intl", () => ({ useLocale: () => mocks.locale }));

import HtmlLang from "@/app/components/HtmlLang/HtmlLang";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

describe("língua da página (<html lang>)", () => {
  it("o <html lang> vem da língua do URL e não do cookie", () => {
    // Site do Diogo: o <html> passou para o layout de cada língua (params),
    // para as páginas de marketing poderem ser estáticas.
    const layout = read("../../app/[locale]/layout.js");
    expect(layout).toContain("<html lang={locale}");
    expect(layout).not.toContain('get("NEXT_LOCALE")');
    expect(read("../../app/layout.js")).not.toContain("NEXT_LOCALE");
  });

  it("acompanha a mudança de língua sem recarregar", () => {
    document.documentElement.lang = "en";
    const { rerender } = render(<HtmlLang />);
    expect(document.documentElement.lang).toBe("pt");

    mocks.locale = "en";
    rerender(<HtmlLang />);
    expect(document.documentElement.lang).toBe("en");
  });

  it("a página «não encontrada» usa a língua do pedido (/en/... em inglês)", () => {
    // Decide no browser pela língua do caminho, sem tornar o site dinâmico.
    const content = read("../../app/NotFoundAction.jsx");
    expect(content).toContain("Page not found");
    expect(content).toContain("document.documentElement.lang = locale");
    expect(read("../../app/not-found.jsx")).not.toContain("x-next-url");
  });

  it("está no layout de cada língua", () => {
    expect(read("../../app/[locale]/layout.js")).toContain("<HtmlLang />");
  });
});
