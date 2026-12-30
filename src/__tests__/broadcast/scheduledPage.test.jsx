import React from "react";
import {
  render,
  screen,
  waitFor,
  fireEvent,
  within,
} from "@testing-library/react";
import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";

const appMocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  useOrganization: vi.fn(),
  confirm: vi.fn(),
  alert: vi.fn(),
}));

const navigation = vi.hoisted(() => ({ params: new URLSearchParams() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => navigation.params,
}));
vi.mock("@/app/AuthContext", () => ({ useAuth: () => appMocks.useAuth() }));
vi.mock("@/app/hooks/useOrganization", () => ({
  default: (...args) => appMocks.useOrganization(...args),
}));
vi.mock("@/app/components/Confirm/ConfirmProvider", () => ({
  useConfirm: () => appMocks.confirm,
}));
vi.mock("@/app/components/Alert/AlertProvider", () => ({
  useAlert: () => appMocks.alert,
}));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...props }) => <a {...props}>{children}</a>,
}));

import ScheduledPage from "@/app/[locale]/(app)/broadcast/scheduled/page.js";

/*
 * Página «Mensagens agendadas» inteira: carregar a lista (agendadas e
 * sequências), eliminar, editar, cancelar uma sequência e mexer nas mensagens
 * dela. Rede para a reorganização por camadas (Fase 4): passa com a página
 * antiga e tem de passar com a nova.
 */

const ORG_ID = 7;

function scheduledRow(overrides = {}) {
  return {
    id: "s1",
    organization_id: ORG_ID,
    channel: "teams",
    status: "queued",
    scheduled_for: "2030-05-10T09:30:00Z",
    timezone: "Europe/Lisbon",
    created_at: "2026-01-01T10:00:00Z",
    created_by_user_id: "u1",
    recipient_count: 1,
    payload: {
      orgId: ORG_ID,
      message: "Reunião amanhã",
      userIds: [1],
      recipients: [{ userId: 1, name: "Pedro Silva" }],
    },
    ...overrides,
  };
}

function chainRow(overrides = {}) {
  return {
    id: "c1",
    channel: "whatsapp",
    status: "scheduled",
    scheduledFor: "2030-05-11T09:00:00Z",
    createdAt: "2026-01-01T10:00:00Z",
    recipientCount: 4,
    recipientsDone: 0,
    stepCount: 3,
    preview: "Bem-vindo à formação",
    steps: [
      { index: 1, preview: "Bem-vindo à formação", message: "Bem-vindo à formação", fileCount: 0, reached: 0 },
      { index: 2, preview: "Segundo passo", message: "Segundo passo", fileCount: 0, delayMinutes: 30, reached: 0 },
      { index: 3, preview: "Fim", message: "Fim", fileCount: 0, reached: 0 },
    ],
    ...overrides,
  };
}

function makeResponse(data, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(data),
  });
}

describe("ScheduledPage", () => {
  const fetchMock = vi.fn();
  const state = {};

  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    navigation.params = new URLSearchParams();
    appMocks.useAuth.mockReturnValue({ user: { id: "u1" }, loading: false });
    appMocks.useOrganization.mockReturnValue({
      org: { id: ORG_ID, name: "Digik" },
      loading: false,
    });
    appMocks.confirm.mockResolvedValue(true);
    appMocks.alert.mockResolvedValue(undefined);

    state.scheduled = [scheduledRow()];
    state.chains = [chainRow()];
    state.closed = { total: 0, failed: 0 };
    state.history = () => makeResponse({ items: [], nextBefore: null });
    state.users = { items: [{ id: 1, name: "Pedro Silva" }], total: 1 };
    state.responses = {};

    fetchMock.mockImplementation((url, init = {}) => {
      const method = (init.method || "GET").toUpperCase();
      const key = `${method} ${url}`;

      if (state.responses[key]) return state.responses[key]();

      if (url.startsWith("/api/plans/limits")) {
        return makeResponse({ limits: null, usage: null });
      }
      if (url.startsWith("/api/scheduled-broadcasts?")) {
        return makeResponse({ items: state.scheduled });
      }
      if (url.startsWith("/api/message-chains?")) {
        return makeResponse({ items: state.chains, closed: state.closed });
      }
      if (url.startsWith("/api/message-chains/history?")) {
        return state.history(new URL(url, "http://x").searchParams);
      }
      if (url.startsWith("/api/users")) return makeResponse(state.users);

      return makeResponse({ error: `não esperado: ${key}` }, 500);
    });

    global.fetch = fetchMock;
  });

  afterEach(() => {
    delete global.fetch;
  });

  function callsTo(prefix, method = "GET") {
    return fetchMock.mock.calls.filter(
      ([url, init = {}]) =>
        url.startsWith(prefix) &&
        (init.method || "GET").toUpperCase() === method,
    );
  }

  async function renderPage() {
    render(<ScheduledPage />);
    await screen.findByRole("button", { name: "Reunião amanhã" });
  }

  function rowOf(text) {
    return screen.getByRole("button", { name: text }).closest("tr");
  }

  it("junta agendadas e sequências da organização, pela data", async () => {
    await renderPage();

    expect(callsTo(`/api/scheduled-broadcasts?orgId=${ORG_ID}&source=manual`)).toHaveLength(1);
    expect(callsTo(`/api/message-chains?orgId=${ORG_ID}`)).toHaveLength(1);

    const rows = screen.getAllByRole("row").slice(1);
    expect(within(rows[0]).getByText("Reunião amanhã")).toBeInTheDocument();
    expect(within(rows[1]).getByText("Bem-vindo à formação")).toBeInTheDocument();
  });

  it("lê os utilizadores página a página até ao total", async () => {
    state.users = {
      items: Array.from({ length: 200 }, (_, i) => ({ id: i + 1, name: `U${i}` })),
      total: 201,
    };
    state.responses[`GET /api/users?orgId=${ORG_ID}&page=2&pageSize=200`] = () =>
      makeResponse({ items: [{ id: 201, name: "Último" }], total: 201 });

    await renderPage();

    await waitFor(() => expect(callsTo("/api/users")).toHaveLength(2));
    expect(callsTo("/api/users").map(([url]) => url)).toEqual([
      `/api/users?orgId=${ORG_ID}&page=1&pageSize=200`,
      `/api/users?orgId=${ORG_ID}&page=2&pageSize=200`,
    ]);
  });

  it("se a lista falha, avisa e mostra o erro", async () => {
    state.responses[`GET /api/scheduled-broadcasts?orgId=${ORG_ID}&source=manual`] = () =>
      makeResponse({ error: "falhou" }, 500);

    render(<ScheduledPage />);

    await waitFor(() =>
      expect(appMocks.alert).toHaveBeenCalledWith({
        title: "Alerts.loadError.title",
        message: "Alerts.loadError.message",
        tone: "danger",
      }),
    );
    expect(screen.getByText("Errors.load")).toBeInTheDocument();
  });

  it("elimina uma agendada depois de confirmar", async () => {
    state.responses["DELETE /api/scheduled-broadcasts/s1"] = () =>
      makeResponse({ ok: true });

    await renderPage();

    fireEvent.click(
      within(rowOf("Reunião amanhã")).getByRole("button", { name: "Actions.delete" }),
    );

    await waitFor(() =>
      expect(appMocks.alert).toHaveBeenCalledWith({
        title: "Alerts.deleteSuccess.title",
        message: "Alerts.deleteSuccess.message",
        tone: "success",
      }),
    );
    expect(appMocks.confirm).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Delete.title", tone: "danger" }),
    );
    expect(callsTo("/api/scheduled-broadcasts/s1", "DELETE")).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Reunião amanhã" })).toBeNull();
  });

  it("se eliminar falha, avisa e a agendada fica", async () => {
    state.responses["DELETE /api/scheduled-broadcasts/s1"] = () =>
      makeResponse({ error: "não" }, 500);

    await renderPage();

    fireEvent.click(
      within(rowOf("Reunião amanhã")).getByRole("button", { name: "Actions.delete" }),
    );

    await waitFor(() =>
      expect(appMocks.alert).toHaveBeenCalledWith({
        title: "Alerts.deleteError.title",
        message: "Alerts.deleteError.message",
        tone: "danger",
      }),
    );
    expect(screen.getByText("Errors.delete")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reunião amanhã" })).toBeInTheDocument();
  });

  it("guarda a edição de uma agendada com o PATCH certo", async () => {
    state.responses["PATCH /api/scheduled-broadcasts/s1"] = () =>
      makeResponse({
        item: scheduledRow({
          payload: { ...scheduledRow().payload, message: "Reunião adiada" },
        }),
      });

    await renderPage();

    fireEvent.click(
      within(rowOf("Reunião amanhã")).getByRole("button", { name: "Actions.edit" }),
    );

    const dialog = await screen.findByRole("dialog");
    const message = within(dialog).getAllByRole("textbox")[0];
    fireEvent.change(message, { target: { value: "Reunião adiada" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "EditModal.save" }));

    await waitFor(() =>
      expect(appMocks.alert).toHaveBeenCalledWith({
        title: "Alerts.saveSuccess.title",
        message: "Alerts.saveSuccess.message",
        tone: "success",
      }),
    );

    const [[, init]] = callsTo("/api/scheduled-broadcasts/s1", "PATCH");
    const body = JSON.parse(init.body);
    expect(body.status).toBe("queued");
    expect(body.timezone).toBe("Europe/Lisbon");
    expect(body.payload.message).toBe("Reunião adiada");
    expect(body.payload.userIds).toEqual(["1"]);
    expect(body.payload.files).toEqual([]);
    expect(body.payload.imageUrls).toEqual([]);
    expect(await screen.findByRole("button", { name: "Reunião adiada" })).toBeInTheDocument();
  });

  it("uma agendada que entretanto saiu (409) fecha a edição e volta a ler", async () => {
    state.responses["PATCH /api/scheduled-broadcasts/s1"] = () =>
      makeResponse({ error: "já enviada" }, 409);

    await renderPage();

    fireEvent.click(
      within(rowOf("Reunião amanhã")).getByRole("button", { name: "Actions.edit" }),
    );
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "EditModal.save" }));

    await waitFor(() =>
      expect(appMocks.alert).toHaveBeenCalledWith({
        title: "Alerts.saveConflict.title",
        message: "Alerts.saveConflict.message",
        tone: "warning",
      }),
    );
    expect(callsTo(`/api/scheduled-broadcasts?orgId=${ORG_ID}`)).toHaveLength(2);
  });

  describe("vídeo numa agendada antiga do WhatsApp (#338)", () => {
    beforeEach(() => {
      state.scheduled = [
        scheduledRow({
          channel: "whatsapp",
          payload: {
            orgId: ORG_ID,
            message: "Reunião amanhã",
            recipients: [{ userId: 1, name: "Pedro Silva" }],
            files: [
              { url: "https://x/aula.mp4", name: "aula.mp4", contentType: "video/mp4" },
            ],
          },
        }),
      ];
    });

    it("os detalhes dizem que o ficheiro não segue", async () => {
      await renderPage();
      fireEvent.click(
        within(rowOf("Reunião amanhã")).getByRole("button", { name: "Actions.view" }),
      );

      expect(await screen.findByRole("note")).toHaveTextContent(
        "ViewModal.whatsappFile",
      );
    });

    it("guardar com o vídeo é recusado; depois de o tirar, guarda", async () => {
      state.responses["PATCH /api/scheduled-broadcasts/s1"] = () =>
        makeResponse({ item: scheduledRow({ channel: "whatsapp" }) });

      await renderPage();
      fireEvent.click(
        within(rowOf("Reunião amanhã")).getByRole("button", { name: "Actions.edit" }),
      );
      const dialog = await screen.findByRole("dialog");
      const save = within(dialog).getByRole("button", { name: "EditModal.save" });
      fireEvent.click(save);

      await waitFor(() =>
        expect(appMocks.alert).toHaveBeenCalledWith(
          expect.objectContaining({
            title: "Alerts.saveError.title",
            tone: "warning",
          }),
        ),
      );
      expect(callsTo("/api/scheduled-broadcasts/s1", "PATCH")).toHaveLength(0);

      const fileRow = within(dialog).getByText("aula.mp4").parentElement.parentElement;
      fireEvent.click(within(fileRow).getByRole("button", { name: "EditModal.remove" }));
      fireEvent.click(save);

      await waitFor(() =>
        expect(callsTo("/api/scheduled-broadcasts/s1", "PATCH")).toHaveLength(1),
      );
    });
  });

  it("cancela uma sequência agendada", async () => {
    state.responses["POST /api/message-chains/c1/cancel"] = () => {
      state.chains = [];
      return makeResponse({ action: "cancelled" });
    };

    await renderPage();

    fireEvent.click(
      within(rowOf("Bem-vindo à formação")).getByRole("button", { name: "Chain.cancel" }),
    );

    await waitFor(() =>
      expect(appMocks.alert).toHaveBeenCalledWith({
        title: "Chain.cancelled.title",
        message: "Chain.cancelled.message",
        tone: "success",
      }),
    );
    expect(appMocks.confirm).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Chain.confirmCancel.title", cancelText: "Chain.keep" }),
    );
    const [[, init]] = callsTo("/api/message-chains/c1/cancel", "POST");
    expect(JSON.parse(init.body)).toEqual({ orgId: ORG_ID });
    expect(screen.queryByRole("button", { name: "Bem-vindo à formação" })).toBeNull();
  });

  it("se a sequência já começou a sair, avisa e volta a ler", async () => {
    state.responses["POST /api/message-chains/c1/cancel"] = () =>
      makeResponse({ code: "CHAIN_SENDING" }, 409);

    await renderPage();

    fireEvent.click(
      within(rowOf("Bem-vindo à formação")).getByRole("button", { name: "Chain.cancel" }),
    );

    await waitFor(() =>
      expect(appMocks.alert).toHaveBeenCalledWith({
        title: "Chain.sending.title",
        message: "Chain.sending.message",
        tone: "warning",
      }),
    );
    await waitFor(() =>
      expect(callsTo(`/api/message-chains?orgId=${ORG_ID}`)).toHaveLength(2),
    );
  });

  it("tira uma mensagem da sequência e volta a ler a lista", async () => {
    state.responses[`DELETE /api/message-chains/c1/steps/2?orgId=${ORG_ID}`] = () =>
      makeResponse({ ok: true });

    await renderPage();

    fireEvent.click(
      within(rowOf("Bem-vindo à formação")).getByRole("button", { name: "Actions.view" }),
    );

    const removeButtons = await screen.findAllByRole("button", { name: "Chain.removeStep" });
    fireEvent.click(removeButtons[1]);

    await waitFor(() =>
      expect(appMocks.alert).toHaveBeenCalledWith({
        title: "Chain.stepRemoved.title",
        message: "Chain.stepRemoved.message",
        tone: "success",
      }),
    );
    expect(callsTo(`/api/message-chains/c1/steps/2?orgId=${ORG_ID}`, "DELETE")).toHaveLength(1);
    expect(callsTo(`/api/message-chains?orgId=${ORG_ID}`)).toHaveLength(2);
  });

  it("uma mensagem que alguém já recebeu (409) não sai", async () => {
    state.responses[`DELETE /api/message-chains/c1/steps/2?orgId=${ORG_ID}`] = () =>
      makeResponse({ error: "já recebida" }, 409);

    await renderPage();

    fireEvent.click(
      within(rowOf("Bem-vindo à formação")).getByRole("button", { name: "Actions.view" }),
    );
    const removeButtons = await screen.findAllByRole("button", { name: "Chain.removeStep" });
    fireEvent.click(removeButtons[1]);

    await waitFor(() =>
      expect(appMocks.alert).toHaveBeenCalledWith({
        title: "Chain.stepGone.title",
        message: "Chain.stepGone.message",
        tone: "warning",
      }),
    );
  });

  it("edita o texto de uma mensagem da sequência", async () => {
    state.responses["PATCH /api/message-chains/c1/steps/1"] = () =>
      makeResponse({ changed: true });

    await renderPage();

    fireEvent.click(
      within(rowOf("Bem-vindo à formação")).getByRole("button", { name: "Actions.view" }),
    );
    const editButtons = await screen.findAllByRole("button", { name: "Chain.editStep" });
    fireEvent.click(editButtons[0]);

    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByRole("textbox"), {
      target: { value: "Olá a todos" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Chain.editModal.save" }));

    await waitFor(() =>
      expect(appMocks.alert).toHaveBeenCalledWith({
        title: "Chain.stepSaved.title",
        message: "Chain.stepSaved.message",
        tone: "success",
      }),
    );
    const [[, init]] = callsTo("/api/message-chains/c1/steps/1", "PATCH");
    expect(JSON.parse(init.body)).toEqual({ orgId: ORG_ID, message: "Olá a todos" });
  });

  it("?view=<id> abre logo essa mensagem", async () => {
    navigation.params = new URLSearchParams("view=s1");

    render(<ScheduledPage />);

    expect(await screen.findByText("ViewModal.title")).toBeInTheDocument();
  });

  describe("filtro de estado e contadores (#340)", () => {
    const row = (id, status, message) =>
      scheduledRow({
        id,
        status,
        payload: { ...scheduledRow().payload, message },
      });

    beforeEach(() => {
      state.scheduled = [
        scheduledRow(),
        row("s2", "processing", "A sair agora"),
        row("s3", "sent", "Já enviada"),
        row("s4", "failed", "Correu mal"),
        row("s5", "cancelled", "Já não vai"),
      ];
      state.chains = [chainRow({ status: "running" })];
    });

    const shown = () =>
      ["Reunião amanhã", "A sair agora", "Bem-vindo à formação", "Já enviada", "Correu mal", "Já não vai"].filter(
        (text) => screen.queryByRole("button", { name: text }),
      );

    function pickStatus(from, to) {
      fireEvent.click(screen.getByRole("button", { name: `Statuses.${from}` }));
      fireEvent.click(screen.getByRole("option", { name: `Statuses.${to}` }));
    }

    it("abre em «Ativas»: agendadas, a enviar e sequências a decorrer", async () => {
      await renderPage();

      expect(shown()).toEqual([
        "Reunião amanhã",
        "A sair agora",
        "Bem-vindo à formação",
      ]);
    });

    it("os outros estados continuam nos seus filtros e em «Todos»", async () => {
      await renderPage();

      pickStatus("active", "failed");
      expect(shown()).toEqual(["Correu mal"]);

      pickStatus("failed", "scheduled");
      expect(shown()).toEqual(["Reunião amanhã"]);

      pickStatus("scheduled", "all");
      expect(shown()).toHaveLength(6);
    });

    it("conta as que estão a decorrer", async () => {
      await renderPage();

      const value = (key) =>
        screen.getByText(`Stats.${key}`).parentElement.querySelector("strong")
          .textContent;
      expect(
        ["total", "scheduled", "sending", "running", "failed"].map(value),
      ).toEqual(["6", "1", "1", "1", "1"]);
    });
  });

  describe("sequências que já acabaram (#355)", () => {
    const closedRow = (id, status, scheduledFor) =>
      chainRow({
        id,
        status,
        preview: `Sequência ${id}`,
        scheduledFor,
        endedAt: "2026-02-02T10:00:00Z",
      });
    const historyCalls = () =>
      callsTo("/api/message-chains/history?").map(([url]) =>
        Object.fromEntries(new URL(url, "http://x").searchParams),
      );

    function pickStatus(from, to) {
      fireEvent.click(screen.getByRole("button", { name: `Statuses.${from}` }));
      fireEvent.click(screen.getByRole("option", { name: `Statuses.${to}` }));
    }

    beforeEach(() => {
      state.closed = { total: 3, failed: 1 };
      state.history = (params) =>
        params.get("before")
          ? makeResponse({
              items: [closedRow("antiga", "cancelled", "2026-01-01T09:00:00Z")],
              nextBefore: null,
            })
          : makeResponse({
              items: [
                closedRow("a", "cancelled", "2026-02-01T09:00:00Z"),
                closedRow("b", "failed", "2026-03-01T09:00:00Z"),
              ],
              nextBefore: "2026-02-01T09:00:00.123+00:00",
            });
    });

    it("em «Ativas» não se pedem, mas contam nos números do topo", async () => {
      await renderPage();

      expect(historyCalls()).toEqual([]);
      const value = (key) =>
        screen.getByText(`Stats.${key}`).parentElement.querySelector("strong")
          .textContent;
      expect([value("total"), value("failed")]).toEqual(["5", "1"]);
    });

    it("em «Todos os estados» aparecem, da mais recente para a mais antiga", async () => {
      await renderPage();
      pickStatus("active", "all");

      await screen.findByRole("button", { name: "Sequência a" });
      expect(historyCalls()).toEqual([{ orgId: String(ORG_ID) }]);

      const names = screen
        .getAllByRole("row")
        .slice(1)
        .map((r) => within(r).getAllByRole("button")[0].textContent);
      expect(names).toEqual([
        "Bem-vindo à formação",
        "Reunião amanhã",
        "Sequência b",
        "Sequência a",
      ]);
    });

    it("«Mostrar mais» traz as mais antigas e desaparece no fim", async () => {
      await renderPage();
      pickStatus("active", "cancelled");

      await screen.findByRole("button", { name: "Sequência a" });
      expect(screen.queryByRole("button", { name: "Sequência b" })).toBeNull();

      fireEvent.click(screen.getByRole("button", { name: "History.more" }));
      await screen.findByRole("button", { name: "Sequência antiga" });

      expect(historyCalls()).toEqual([
        { orgId: String(ORG_ID), status: "cancelled" },
        {
          orgId: String(ORG_ID),
          status: "cancelled",
          before: "2026-02-01T09:00:00.123+00:00",
        },
      ]);
      expect(screen.queryByRole("button", { name: "History.more" })).toBeNull();
    });

    it("voltar a um filtro já visto não pede outra vez", async () => {
      await renderPage();
      pickStatus("active", "cancelled");
      await screen.findByRole("button", { name: "Sequência a" });
      pickStatus("cancelled", "active");
      pickStatus("active", "cancelled");

      expect(screen.getByRole("button", { name: "Sequência a" })).toBeInTheDocument();
      expect(historyCalls()).toHaveLength(1);
    });

    it("só se consultam: sem parar, editar nem tirar mensagens", async () => {
      await renderPage();
      pickStatus("active", "cancelled");
      fireEvent.click(await screen.findByRole("button", { name: "Sequência a" }));

      const row = rowOf("Sequência a");
      expect(within(row).queryByTitle("Chain.cancel")).toBeNull();
      expect(within(row).queryByTitle("Chain.noEdit")).toBeNull();
      expect(within(row).getByText(/^Chain\.ended/)).toBeInTheDocument();
      expect(screen.getAllByText(/^Chain\.step(:|$)/)).toHaveLength(3);
      expect(screen.queryByRole("button", { name: "Chain.editStep" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Chain.removeStep" })).toBeNull();
    });

    it("se falhar, avisa por baixo da lista e deixa tentar de novo", async () => {
      const working = state.history;
      state.history = () => makeResponse({ error: "falhou" }, 500);

      await renderPage();
      pickStatus("active", "all");

      await screen.findByText("History.error");
      expect(screen.getByRole("button", { name: "Reunião amanhã" })).toBeInTheDocument();
      expect(historyCalls()).toHaveLength(1);

      state.history = working;
      fireEvent.click(screen.getByRole("button", { name: "History.retry" }));
      await screen.findByRole("button", { name: "Sequência a" });
      expect(screen.queryByText("History.error")).toBeNull();
    });

    it("depois de cancelar uma, ela aparece já como cancelada", async () => {
      state.history = () => makeResponse({ items: [], nextBefore: null });
      state.responses["POST /api/message-chains/c1/cancel"] = () => {
        state.chains = [];
        state.history = () =>
          makeResponse({ items: [chainRow({ status: "cancelled" })], nextBefore: null });
        return makeResponse({ ok: true, action: "cancelled" });
      };

      await renderPage();
      pickStatus("active", "all");
      fireEvent.click(await screen.findByTitle("Chain.cancel"));

      await waitFor(() =>
        expect(
          within(rowOf("Bem-vindo à formação")).getByText("Statuses.cancelled"),
        ).toBeInTheDocument(),
      );
    });
  });

  it("a pesquisa filtra a tabela", async () => {
    await renderPage();

    fireEvent.change(screen.getByPlaceholderText("Filters.searchPlaceholder"), {
      target: { value: "formação" },
    });

    expect(screen.queryByRole("button", { name: "Reunião amanhã" })).toBeNull();
    expect(screen.getByRole("button", { name: "Bem-vindo à formação" })).toBeInTheDocument();
  });
});
