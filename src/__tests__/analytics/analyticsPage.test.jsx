import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";

/*
 * Ecrã das métricas, fora das exportações (essas estão em
 * analyticsExports.page.test.jsx): números das células, períodos, secções
 * escondidas guardadas no browser, rankings, tendências e erro.
 */
const mocks = vi.hoisted(() => ({
  fetch: vi.fn(),
  stopLoading: vi.fn(),
  refreshOnReturn: vi.fn(),
}));

vi.mock("next-intl", () => {
  const translate = (key, values) =>
    values ? `${key} ${JSON.stringify(values)}` : key;
  return { useLocale: () => "pt", useTranslations: () => translate };
});
vi.mock("@/app/AuthContext", () => ({
  useAuth: () => ({ user: { id: "owner" }, loading: false }),
}));
vi.mock("@/app/hooks/useOrganization", () => ({
  default: () => ({ org: { id: 7, name: "Test" }, loading: false }),
}));
vi.mock("@/app/LoadingScreen/GlobalLoaderContext", () => ({
  useGlobalLoader: () => ({ stopLoading: mocks.stopLoading }),
}));
vi.mock("@/app/PermissionsContext", () => ({
  default: () => ({ can: () => true, lock: () => ({}) }),
}));
vi.mock("@/app/hooks/useRefreshOnReturn", () => ({
  default: mocks.refreshOnReturn,
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href, ...props }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

import AnalyticsPage from "@/app/[locale]/(app)/analytics/page";

const links = Array.from({ length: 7 }, (_, i) => ({
  id: `l${i}`,
  label: `Link ${i + 1}`,
  clicks: 70 - i * 10,
}));

const metrics = (period = "all") => ({
  ok: true,
  period: { value: period },
  users: { total: 20, withAssistant: 15, withoutAssistant: 5 },
  assistants: { total: 3, withoutOpenAiId: 1 },
  templates: { total: 4, active: 2, pending: 1, rejected: 1 },
  messages: { total: 200, whatsapp: 150, teams: 50, sent: 125, read: 100, failed: 5 },
  automations: { rulesTotal: 2, runsFailed: 2 },
  scheduledBroadcasts: { failed: 1 },
  trackedLinks: { totalLinks: 4, totalClicks: 10 },
  pendingOutreach: { total: 0 },
  daily: {
    messages: [
      { date: "2026-12-01", messages: 3 },
      { date: "2026-12-02", messages: 9 },
    ],
  },
  rankings: { topTrackedLinks: links },
});

let failOverview;

beforeEach(() => {
  cleanup();
  vi.resetAllMocks();
  localStorage.clear();
  failOverview = false;
  vi.stubGlobal("fetch", mocks.fetch);
  mocks.fetch.mockImplementation(async (url) => {
    const period = new URL(url, "http://x").searchParams.get("period");
    if (failOverview) return { ok: false, json: async () => ({ error: "x" }) };
    return { ok: true, json: async () => metrics(period) };
  });
});

async function ready() {
  render(<AnalyticsPage />);
  await screen.findByText("groups.overview.title");
}

describe("ecrã das métricas", () => {
  it("mostra as células calculadas a partir da API", async () => {
    await ready();

    expect(mocks.fetch).toHaveBeenCalledWith(
      "/api/analytics/overview?orgId=7&period=all",
      { cache: "no-store" },
    );
    const cell = (label) => screen.getByText(label).parentElement;
    expect(cell("cards.assistantCoverage")).toHaveTextContent("75%");
    expect(cell("cards.readRate")).toHaveTextContent("80%");
    expect(cell("cards.readRate")).toHaveTextContent('{"read":"100","sent":"125"}');
    expect(cell("cards.failureRate")).toHaveTextContent("4%");
    expect(cell("cards.failureRate")).toHaveTextContent(
      '{"failed":"5","attempts":"130"}',
    );
    expect(screen.queryByText("cards.delivery")).toBeNull();
    expect(cell("cards.clickDensity")).toHaveTextContent("2,5");
    expect(
      screen.getByText('sections.attention.value {"total":"3"}'),
    ).toBeInTheDocument();
    expect(mocks.stopLoading).toHaveBeenCalled();
    expect(mocks.refreshOnReturn).toHaveBeenCalled();
  });

  it("não mostra templates nem avisa de assistentes sem OpenAI ID", async () => {
    await ready();

    const assistants = screen.getByText("cards.assistants").closest("a");
    expect(assistants).toHaveTextContent(/^cards\.assistants3$/);
    expect(document.querySelector('a[href="/templates"]')).toBeNull();
    expect(document.body.textContent).not.toMatch(/templates|OpenAi/i);
  });

  it("trocar de período volta a pedir os números", async () => {
    await ready();

    fireEvent.click(screen.getByRole("button", { name: "periods.last7Days" }));

    await waitFor(() =>
      expect(mocks.fetch).toHaveBeenCalledWith(
        "/api/analytics/overview?orgId=7&period=7d",
        { cache: "no-store" },
      ),
    );
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "periods.last7Days" }),
      ).toHaveAttribute("aria-pressed", "true"),
    );
  });

  it("esconder uma secção fica guardado e pode-se repor", async () => {
    await ready();

    fireEvent.click(screen.getAllByRole("button", { name: "customization.hide" })[0]);

    expect(screen.getByText("customization.hiddenNotice")).toBeInTheDocument();
    expect(
      JSON.parse(localStorage.getItem("analytics.visibleSections")),
    ).toMatchObject({ overview: false, activity: true });

    fireEvent.click(screen.getByRole("button", { name: "customization.resetDashboard" }));
    expect(screen.queryByText("customization.hiddenNotice")).not.toBeInTheDocument();
    expect(
      JSON.parse(localStorage.getItem("analytics.visibleSections")).overview,
    ).toBe(true);
  });

  it("lê do browser as secções escondidas", async () => {
    localStorage.setItem(
      "analytics.visibleSections",
      JSON.stringify({ trends: false }),
    );
    await ready();

    expect(screen.getByText("customization.hiddenNotice")).toBeInTheDocument();
    expect(screen.queryByText("trends.messagesTitle")).not.toBeInTheDocument();
  });

  it("mostra os 5 primeiros links e a lista completa num modal", async () => {
    await ready();

    expect(screen.getByText("Link 5")).toBeInTheDocument();
    expect(screen.queryByText("Link 6")).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('rankings.viewAllLinks {"count":"7"}'));
    const dialog = screen.getByRole("dialog", { name: "rankings.allLinksTitle" });
    expect(within(dialog).getByText("Link 7")).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("abre o detalhe de uma tendência e fecha-o", async () => {
    await ready();

    fireEvent.click(screen.getAllByRole("button", { name: "trends.expand" })[0]);
    const dialog = screen.getByRole("dialog", { name: "trends.messagesTitle" });
    expect(
      within(dialog).getByText("trends.detail.total").parentElement,
    ).toHaveTextContent("12");
    expect(
      within(dialog).getByText("trends.detail.peak").parentElement,
    ).toHaveTextContent("9");
    expect(within(dialog).getAllByRole("row")).toHaveLength(3);

    fireEvent.click(within(dialog).getByRole("button", { name: "trends.close" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("mostra o erro e volta a tentar", async () => {
    failOverview = true;
    render(<AnalyticsPage />);

    expect(await screen.findByRole("alert")).toHaveTextContent("errors.load");

    failOverview = false;
    fireEvent.click(screen.getByRole("button", { name: "retry" }));

    expect(await screen.findByText("groups.overview.title")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
