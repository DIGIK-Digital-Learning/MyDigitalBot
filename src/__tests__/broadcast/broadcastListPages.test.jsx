import React from "react";
import {
  render,
  screen,
  waitFor,
  fireEvent,
  within,
} from "@testing-library/react";
import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";

/*
 * As páginas de lista do broadcast: multimédia, links rastreados (lista e
 * detalhe) e o que faltava cobrir nas perguntas (exportar e a correção que
 * falha). Rede para a reorganização por camadas (Fase 4): passa com as
 * páginas antigas e tem de passar com as novas.
 */

const mocks = vi.hoisted(() => ({
  org: { value: null },
  confirm: vi.fn(),
  alert: vi.fn(),
  push: vi.fn(),
  exportExcel: vi.fn(),
  params: { value: null },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push, replace: vi.fn() }),
  useSearchParams: () => mocks.params.value,
  usePathname: () => "/pt/broadcast",
}));
vi.mock("next/link", () => ({
  default: ({ children, href, ...props }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...props }) => <a {...props}>{children}</a>,
}));
vi.mock("@/app/[locale]/(marketing)/components/TopLoader/LoaderLink", () => ({
  default: ({ children, ...props }) => <a {...props}>{children}</a>,
}));
vi.mock("next-intl", () => {
  const t = (key, vars) => (vars?.name ? `${key}:${vars.name}` : key);
  t.raw = (key) => ({ rawKey: key });
  return { useLocale: () => "pt", useTranslations: () => t };
});
vi.mock("@/app/AuthContext", () => {
  const value = { user: { id: "u1" }, loading: false };
  return { useAuth: () => value };
});
vi.mock("@/app/hooks/useOrganization", () => ({
  default: () => mocks.org.value,
}));
vi.mock("@/app/LoadingScreen/GlobalLoaderContext", () => {
  const value = { startLoading: () => {}, stopLoading: () => {} };
  return { useGlobalLoader: () => value };
});
vi.mock("@/app/components/Confirm/ConfirmProvider", () => ({
  useConfirm: () => mocks.confirm,
}));
vi.mock("@/app/components/Alert/AlertProvider", () => ({
  useAlert: () => mocks.alert,
}));
vi.mock(
  "@/app/[locale]/(app)/broadcast/questions/lib/questions.excel",
  () => ({ exportQuestionsExcel: mocks.exportExcel }),
);

import MediaPage from "@/app/[locale]/(app)/broadcast/media/page.jsx";
import TrackedLinksPage from "@/app/[locale]/(app)/broadcast/tracked-links/page.jsx";
import TrackedLinkDetailPage from "@/app/[locale]/(app)/broadcast/tracked-links/detail/page.jsx";
import QuestionsPage from "@/app/[locale]/(app)/broadcast/questions/page.jsx";
import QuestionDetailPage from "@/app/[locale]/(app)/broadcast/questions/detail/page.jsx";

const ORG_ID = 7;
const fetchMock = vi.fn();
let routes = {};

function reply(data, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(data),
  });
}

function call(method, prefix) {
  return fetchMock.mock.calls.filter(
    ([url, init = {}]) =>
      url.startsWith(prefix) && (init.method || "GET") === method,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  routes = {};
  mocks.org.value = { org: { id: ORG_ID, name: "Digik" }, loading: false };
  mocks.params.value = new URLSearchParams();
  mocks.confirm.mockResolvedValue(true);
  mocks.alert.mockResolvedValue(undefined);
  mocks.exportExcel.mockResolvedValue(undefined);

  fetchMock.mockImplementation((url, init = {}) => {
    const route = routes[`${init.method || "GET"} ${url}`];
    if (route) return route();
    if (url.startsWith("/api/plans/limits")) {
      return reply({
        limits: { trackedLinks: 100 },
        usage: { trackedLinks: 1 },
      });
    }
    return reply({ error: `não esperado: ${url}` }, 500);
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

describe("Multimédia", () => {
  const FILES = [
    {
      bucket: "b", path: "p/foto.png", name: "foto.png", contentType: "image/png",
      size: 2048, url: "https://cdn.test/foto.png", inUse: false,
      createdAt: "2026-10-01T10:00:00Z", downloadUrl: "https://cdn.test/d",
    },
    {
      bucket: "b", path: "p/guia.pdf", name: "guia.pdf", contentType: "application/pdf",
      size: 3 * 1024 * 1024, url: "https://cdn.test/guia.pdf", inUse: true,
      usedBy: { kind: "scheduled", id: "s 1" }, createdAt: null,
    },
  ];

  beforeEach(() => {
    routes[`GET /api/media?orgId=${ORG_ID}`] = () => reply({ items: FILES });
  });

  const row = (name) => screen.getByText(name).closest("tr");

  it("mostra os ficheiros, o espaço total e bloqueia os que estão em uso", async () => {
    render(<MediaPage />);
    await screen.findByText("foto.png");

    expect(screen.getAllByText("3 MB")).toHaveLength(2);
    expect(within(row("foto.png")).getByText("2 KB")).toBeInTheDocument();
    expect(within(row("foto.png")).getByText("Media.type.image")).toBeInTheDocument();
    expect(within(row("guia.pdf")).getByText("PDF")).toBeInTheDocument();
    expect(within(row("guia.pdf")).getByText("Media.status.inUse")).toHaveAttribute(
      "href",
      "/broadcast/scheduled?view=s%201",
    );
    expect(within(row("guia.pdf")).getByRole("button", { name: "Common.delete" })).toBeDisabled();
  });

  it("com limite, mostra a barra e o aviso, e atualiza ao eliminar", async () => {
    const MB = 1024 * 1024;
    const big = [{ ...FILES[0], size: 20 * MB }, { ...FILES[1], size: 78 * MB }];
    routes[`GET /api/media?orgId=${ORG_ID}`] = () =>
      reply({ items: big, usage: { usedBytes: 98 * MB, limitBytes: 100 * MB } });
    routes["DELETE /api/media"] = () => reply({ ok: true });
    render(<MediaPage />);
    await screen.findByText("foto.png");

    expect(screen.getByRole("meter")).toHaveAttribute("aria-valuenow", "98");
    expect(screen.getByRole("alert")).toHaveTextContent("Media.space.critical");
    fireEvent.click(within(row("foto.png")).getByRole("button", { name: "Common.delete" }));

    await waitFor(() => expect(screen.getByRole("meter")).toHaveAttribute("aria-valuenow", "78"));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("a explicação aparece ao focar o ícone e sai ao desfocar", async () => {
    render(<MediaPage />);
    await screen.findByText("guia.pdf");

    const hint = screen.getByRole("img", { name: "Media.inUseHint" });
    expect(screen.queryByText("Media.inUseHint")).toBeNull();
    fireEvent.focus(hint);
    expect(screen.getByText("Media.inUseHint")).toBeInTheDocument();
    fireEvent.blur(hint);
    expect(screen.queryByText("Media.inUseHint")).toBeNull();
  });

  it("pesquisa pelo nome", async () => {
    render(<MediaPage />);
    await screen.findByText("foto.png");

    const box = screen.getByPlaceholderText("Media.search");
    fireEvent.change(box, { target: { value: "GUIA" } });
    expect(screen.queryByText("foto.png")).toBeNull();
    fireEvent.change(box, { target: { value: "nada" } });
    expect(screen.getByText("Media.noMatches")).toBeInTheDocument();
  });

  it("apaga um ficheiro depois de confirmar", async () => {
    routes["DELETE /api/media"] = () => reply({ ok: true });
    render(<MediaPage />);
    await screen.findByText("foto.png");

    fireEvent.click(within(row("foto.png")).getByRole("button", { name: "Common.delete" }));

    await waitFor(() => expect(screen.queryByText("foto.png")).toBeNull());
    expect(mocks.confirm).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Media.confirm.title:foto.png" }),
    );
    expect(JSON.parse(call("DELETE", "/api/media")[0][1].body)).toEqual({
      orgId: ORG_ID, bucket: "b", path: "p/foto.png",
    });
  });

  it("sem confirmação não apaga", async () => {
    mocks.confirm.mockResolvedValue(false);
    render(<MediaPage />);
    await screen.findByText("foto.png");

    fireEvent.click(within(row("foto.png")).getByRole("button", { name: "Common.delete" }));
    await waitFor(() => expect(mocks.confirm).toHaveBeenCalled());
    expect(call("DELETE", "/api/media")).toHaveLength(0);
  });

  it("agendado entretanto (409): fica, marcado como em uso", async () => {
    routes["DELETE /api/media"] = () => reply({}, 409);
    render(<MediaPage />);
    await screen.findByText("foto.png");

    fireEvent.click(within(row("foto.png")).getByRole("button", { name: "Common.delete" }));

    await waitFor(() =>
      expect(mocks.alert).toHaveBeenCalledWith({
        title: "Media.alerts.inUse.title", message: "Media.inUseHint", tone: "warning",
      }),
    );
    expect(within(row("foto.png")).getByText("Media.status.inUse")).toBeInTheDocument();
  });

  it("avisa se apagar falha ou se a lista não carrega", async () => {
    routes["DELETE /api/media"] = () => reply({}, 500);
    const { unmount } = render(<MediaPage />);
    await screen.findByText("foto.png");
    fireEvent.click(within(row("foto.png")).getByRole("button", { name: "Common.delete" }));
    await waitFor(() =>
      expect(mocks.alert).toHaveBeenCalledWith(
        expect.objectContaining({ title: "Media.alerts.deleteFailed.title" }),
      ),
    );
    expect(screen.getByText("foto.png")).toBeInTheDocument();
    unmount();

    routes[`GET /api/media?orgId=${ORG_ID}`] = () => reply({}, 500);
    render(<MediaPage />);
    expect(await screen.findByText("Media.alerts.loadFailed.message")).toBeInTheDocument();
  });
});

describe("Links rastreados", () => {
  const send = (id) => ({
    sendGroupId: id, channel: "teams", createdAt: "2026-10-02T10:00:00Z",
    recipientCount: 4, clickedCount: 3, clickRate: 75,
  });
  const link = (over) => ({
    id: "l1", label: "Manual", key: "manual", destinationUrl: "https://a.pt",
    deleted: false, createdAt: "2026-10-01T10:00:00Z", sends: [send("g1")],
    totals: { sends: 1, recipients: 4, clicked: 3, clickRate: 75 }, ...over,
  });

  beforeEach(() => {
    routes[`GET /api/tracked-links/overview?orgId=${ORG_ID}`] = () =>
      reply({
        links: [
          link(),
          link({ id: "l2", label: "Antigo", key: "antigo", deleted: true, destinationUrl: "https://b.pt" }),
          link({ id: "l3", label: "Por enviar", key: "novo", sends: [], totals: { sends: 0, recipients: 0, clicked: 0, clickRate: 0 } }),
        ],
      });
  });

  const table = () => screen.getByText("TrackedLinks.table.label").closest("table");

  it("a tabela só tem os enviados; os eliminados podem esconder-se", async () => {
    render(<TrackedLinksPage />);
    await screen.findByText("TrackedLinks.table.label");

    expect(within(table()).getByText("Manual")).toBeInTheDocument();
    expect(within(table()).getByText("Antigo")).toBeInTheDocument();
    expect(within(table()).queryByText("Por enviar")).toBeNull();

    fireEvent.click(screen.getByRole("checkbox"));
    expect(within(table()).queryByText("Antigo")).toBeNull();
  });

  it("abre os envios de um link, com a ligação para o detalhe", async () => {
    render(<TrackedLinksPage />);
    await screen.findByText("TrackedLinks.table.label");

    fireEvent.click(screen.getAllByRole("button", { name: "TrackedLinks.showSends" })[0]);
    const detail = document.querySelector('a[href*="tracked-links/detail"]');
    expect(detail).toHaveAttribute("href", "/broadcast/tracked-links/detail?sendGroupId=g1");
    fireEvent.click(screen.getByRole("button", { name: "TrackedLinks.hideSends" }));
    expect(document.querySelector('a[href*="tracked-links/detail"]')).toBeNull();
  });

  it("pesquisa pelo destino", async () => {
    render(<TrackedLinksPage />);
    await screen.findByText("TrackedLinks.table.label");

    const box = screen.getByPlaceholderText("TrackedLinks.search");
    fireEvent.change(box, { target: { value: "b.pt" } });
    expect(within(table()).queryByText("Manual")).toBeNull();
    fireEvent.change(box, { target: { value: "zzz" } });
    expect(screen.getByText("TrackedLinks.noLinks")).toBeInTheDocument();
  });

  it("avisa quando a lista falha e quando não há organização", async () => {
    routes[`GET /api/tracked-links/overview?orgId=${ORG_ID}`] = () => reply({}, 500);
    const { unmount } = render(<TrackedLinksPage />);
    expect(await screen.findByText("TrackedLinks.alerts.loadFailed.message")).toBeInTheDocument();
    unmount();

    mocks.org.value = { org: null, loading: false };
    render(<TrackedLinksPage />);
    await waitFor(() =>
      expect(mocks.alert).toHaveBeenCalledWith(
        expect.objectContaining({ title: "TrackedLinks.alerts.noOrg.title" }),
      ),
    );
  });

  it("detalhe: resumo, quem clicou e quem não clicou", async () => {
    mocks.params.value = new URLSearchParams("sendGroupId=g1");
    routes[`GET /api/tracked-links/report-detail?orgId=${ORG_ID}&sendGroupId=g1`] = () =>
      reply({
        summary: {
          linkLabel: "Manual", linkKey: "manual", channel: "teams", destinationUrl: "https://a.pt",
          totalRecipients: 2, clickedCount: 1, notClickedCount: 1, totalClicks: 9, clickRate: 50, createdAt: null,
        },
        clicked: [{ trackedLinkId: "t1", name: "Ana Costa", clickCount: 9 }],
        notClicked: [{ trackedLinkId: "t2", email: "rui@teste.pt" }],
      });
    render(<TrackedLinkDetailPage />);

    expect(await screen.findByText("Manual")).toBeInTheDocument();
    expect(screen.getByText("50%")).toBeInTheDocument();
    expect(screen.getByText("Ana Costa").closest("tr")).toHaveTextContent("9");
    expect(screen.getAllByText("rui@teste.pt")).toHaveLength(2);
  });

  it("detalhe sem sendGroupId ou com falha: mostra o erro", async () => {
    const { unmount } = render(<TrackedLinkDetailPage />);
    expect(await screen.findByText("alerts.missingSendGroup.message")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
    unmount();

    mocks.params.value = new URLSearchParams("sendGroupId=g9");
    render(<TrackedLinkDetailPage />);
    expect(await screen.findByText("alerts.loadFailed.message")).toBeInTheDocument();
  });
});

describe("Perguntas", () => {
  const ITEMS = [
    { id: 1, kind: "quiz", body: "Capital?", sentAt: "2026-10-01T10:00:00Z", answeredCount: 1, recipientCount: 2, responseRate: 50, correctRate: 100 },
    { id: 2, kind: "open", body: "Porquê?", sentAt: "2026-10-02T10:00:00Z", answeredCount: 1, recipientCount: 2, responseRate: 50, verdicts: {}, reviewNeededCount: 1 },
  ];

  it("exporta só as perguntas que estão na lista", async () => {
    routes[`GET /api/questions/reports?orgId=${ORG_ID}`] = () => reply({ items: ITEMS });
    routes[`GET /api/questions/export?orgId=${ORG_ID}`] = () =>
      reply({
        questions: [{ id: 1 }, { id: 2 }],
        answers: [{ questionId: 1, a: 1 }, { questionId: 2, a: 2 }],
      });
    render(<QuestionsPage />);
    await screen.findByText("Capital?");

    fireEvent.change(screen.getByPlaceholderText("Questions.search"), { target: { value: "capital" } });
    fireEvent.click(screen.getByRole("button", { name: "Questions.export.button" }));

    await waitFor(() => expect(mocks.exportExcel).toHaveBeenCalledTimes(1));
    const { data, labels, fileName } = mocks.exportExcel.mock.calls[0][0];
    expect(data).toEqual({ questions: [{ id: 1 }], answers: [{ questionId: 1, a: 1 }] });
    expect(labels).toEqual({
      rawKey: "Questions.export.columns",
      kind: { rawKey: "Questions.kind" },
      verdicts: { rawKey: "Questions.detail.verdicts" },
    });
    expect(fileName).toMatch(/^Questions\.export\.fileName-\d{4}-\d{2}-\d{2}\.xlsx$/);
  });

  it("avisa se a exportação ou a lista falham", async () => {
    routes[`GET /api/questions/reports?orgId=${ORG_ID}`] = () => reply({ items: ITEMS });
    const { unmount } = render(<QuestionsPage />);
    await screen.findByText("Capital?");
    fireEvent.click(screen.getByRole("button", { name: "Questions.export.button" }));
    await waitFor(() =>
      expect(mocks.alert).toHaveBeenCalledWith(
        expect.objectContaining({ title: "Questions.export.failed.title" }),
      ),
    );
    unmount();

    delete routes[`GET /api/questions/reports?orgId=${ORG_ID}`];
    render(<QuestionsPage />);
    expect(await screen.findByText("Questions.alerts.loadFailed.message")).toBeInTheDocument();
  });

  it("detalhe: a correção que falha avisa e não muda o veredicto", async () => {
    mocks.params.value = new URLSearchParams("questionId=2");
    routes[`GET /api/questions/report-detail?orgId=${ORG_ID}&questionId=2`] = () =>
      reply({
        summary: { ...ITEMS[1], aiEvaluation: true, verdicts: { parcial: 1 } },
        answered: [{ answerId: "a1", userId: 1, name: "Ana Costa", answerText: "Porque sim", verdict: "parcial", effectiveVerdict: "parcial", adminVerdict: null, reviewNeeded: true }],
        notAnswered: [],
      });
    render(<QuestionDetailPage />);

    const select = await screen.findByRole("combobox", { name: "Questions.detail.table.verdict" });
    fireEvent.change(select, { target: { value: "completa" } });

    await waitFor(() =>
      expect(mocks.alert).toHaveBeenCalledWith(
        expect.objectContaining({ title: "Questions.detail.alerts.updateFailed.title" }),
      ),
    );
    expect(JSON.parse(call("PATCH", "/api/questions/answers/a1")[0][1].body)).toEqual({
      orgId: ORG_ID, adminVerdict: "completa",
    });
    expect(select).toHaveValue("");
  });
});
