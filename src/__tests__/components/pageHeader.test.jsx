import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import PageHeader from "@/app/components/PageHeader/PageHeader";
import en from "@/messages/en.json";
import pt from "@/messages/pt.json";

/* #343: as páginas do menu têm todas o mesmo topo, com nome e frase. */
const read = (path) =>
  readFileSync(join(process.cwd(), "src/app/[locale]/(app)", path), "utf8");

afterEach(cleanup);

describe("topo das páginas", () => {
  it("mostra o nome, a frase e as ações da página", () => {
    render(
      <PageHeader title="Multimédia" subtitle="Ficheiros carregados.">
        <button type="button">Novo</button>
      </PageHeader>,
    );

    expect(
      screen.getByRole("heading", { level: 1, name: "Multimédia" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Ficheiros carregados.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Novo" })).toBeInTheDocument();
  });

  it.each([
    "dashboard/components/DashboardHeader.jsx",
    "users/page.jsx",
    "teams-groups/page.jsx",
    "assistants/page.jsx",
    "broadcast/page.jsx",
    "broadcast/scheduled/components/ScheduledHeader.jsx",
    "broadcast/tracked-links/components/LinksStats.jsx",
    "broadcast/questions/page.jsx",
    "broadcast/media/page.jsx",
    "automations/page.js",
    "analytics/components/PageHeader.jsx",
  ])("%s usa o cabeçalho comum", (path) => {
    expect(read(path)).toContain("@/app/components/PageHeader/PageHeader");
  });

  it("o nome da página é o do menu", () => {
    for (const texts of [pt, en]) {
      const { Nav } = texts;
      expect(texts.Dashboard.title).toBe(Nav.home);
      expect(texts.Users.pageTitle).toBe(Nav.users);
      expect(texts.TeamsGroups.title).toBe(Nav.teamsGroups);
      expect(texts.Assistants.pageTitle).toBe(Nav.assistants);
      expect(texts.TrackedLinks.title).toBe(Nav.trackedLinks);
      expect(texts.Questions.title).toBe(Nav.questions);
      expect(texts.Media.title).toBe(Nav.media);
      expect(texts.Automations.pageTitle).toBe(Nav.automations);
      expect(texts.Analytics.title).toBe(Nav.analytics);
    }
  });
});
