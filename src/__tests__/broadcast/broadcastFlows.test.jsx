import React from "react";
import { render, screen, waitFor, fireEvent, within } from "@testing-library/react";
import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";

import {
  appMocks,
  registerAppModulePacks,
  setDefaultAppMockReturns,
  resetAppMocks,
} from "../utils/mocks";

registerAppModulePacks();

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...props }) => <a {...props}>{children}</a>,
}));
vi.mock("@/utils/supabase/client", () => ({
  createClient: () => ({
    storage: {
      from: () => ({
        upload: () => Promise.resolve({ error: null }),
        getPublicUrl: (key) => ({ data: { publicUrl: `https://cdn.test/${key}` } }),
      }),
    },
  }),
}));

import BroadcastPage from "@/app/[locale]/(app)/broadcast/page.jsx";

/*
 * Fluxos da página «Enviar mensagem» que o broadcastPage.test não cobre:
 * agendar, a sequência (corrente), os grupos do Teams, as falhas por
 * destinatário e a lista de destinatários. Servem de rede para a
 * reorganização por camadas (Fase 4): passam com a página antiga e têm de
 * passar com a nova, sem mudar uma linha.
 */

const ORG_ID = 7;

const USERS = [
  { id: 1, name: "Pedro Silva", phone_number: "+351910000001", tags: [] },
  { id: 2, name: "Ana Costa", phone_number: "+351910000002", tags: [] },
  { id: 3, name: "Rui Sem Telefone", email: "rui@teste.pt", tags: [] },
];

const GROUPS = [
  { id: "g1", name: "Equipa Vendas", isActive: true, conversationType: "channel" },
  { id: "g2", name: "Grupo Antigo", isActive: false, conversationType: "groupChat" },
];

function makeResponse(data, ok = true) {
  return Promise.resolve({
    ok,
    status: ok ? 200 : 500,
    json: () => Promise.resolve(data),
    text: () => Promise.resolve(JSON.stringify(data)),
  });
}

describe("BroadcastPage — fluxos", () => {
  const state = { readChains: false, whatsappResult: null };
  const fetchMock = vi.fn();

  beforeEach(() => {
    resetAppMocks();
    setDefaultAppMockReturns({
      org: {
        org: {
          id: ORG_ID,
          name: "Digik",
          channel_id: "11111111-2222-4333-8444-555555555555",
          teams_enabled: true,
        },
        loading: false,
      },
    });
    state.readChains = false;
    state.whatsappResult = { ok: 1, failed: 0, results: [], note: null };

    fetchMock.mockImplementation((input, init = {}) => {
      const url = typeof input === "string" ? input : input.url;
      const method = (init.method || "GET").toUpperCase();

      if (url.startsWith("/api/users")) return makeResponse({ items: USERS });
      if (url.startsWith("/api/assistants")) return makeResponse({ items: [] });
      if (url.startsWith("/api/tags")) return makeResponse({ items: [] });
      if (url.startsWith("/api/teams-groups")) {
        return makeResponse({ items: GROUPS });
      }
      if (url.startsWith("/api/organizations/messaging-feature")) {
        return makeResponse({ item: { read_chains_enabled: state.readChains } });
      }
      if (url === "/api/broadcast/whatsapp" && method === "POST") {
        return makeResponse(state.whatsappResult);
      }
      if (url === "/api/broadcast/teams" && method === "POST") {
        return makeResponse({ ok: 1, failed: 0, results: [] });
      }
      if (url === "/api/broadcast/schedule" && method === "POST") {
        return makeResponse({ ok: true });
      }
      if (url === "/api/broadcast/read-chain" && method === "POST") {
        return makeResponse({ ok: 1, failed: 0, results: [] });
      }
      if (url === "/api/broadcast/teams-groups" && method === "POST") {
        return makeResponse({ results: [{ groupId: "g1", ok: true }] });
      }

      return makeResponse({});
    });

    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function lastPostTo(path) {
    const call = [...fetchMock.mock.calls]
      .reverse()
      .find(
        ([url, init]) =>
          url === path && (init?.method || "GET").toUpperCase() === "POST",
      );
    return call ? JSON.parse(call[1].body) : null;
  }

  function typeInEditor(text) {
    const editor = screen.getByRole("textbox", { name: "Broadcast.message" });
    editor.appendChild(document.createTextNode(text));
    fireEvent.input(editor);
  }

  async function openPage() {
    render(<BroadcastPage />);
    await screen.findByTestId("start-menu");
  }

  /* O tipo escolhe-se no primeiro passo; a mensagem vem a seguir (#351). */
  async function chooseType(type) {
    fireEvent.click(screen.getByTestId(`start-card-${type}`));
    await screen.findByTestId("next-step");
  }

  const nextStep = () => screen.getByTestId("next-step");

  /* Os destinatários estão ao lado da mensagem, no mesmo passo. */
  async function pickPeople(...names) {
    for (const name of names) fireEvent.click(await screen.findByText(name));
  }

  /* Só se envia no último passo (#353). */
  async function goToReview() {
    fireEvent.click(nextStep());
    await screen.findByTestId("review-names");
  }

  const openStep = (key) =>
    fireEvent.click(screen.getByRole("button", { name: `Broadcast.steps.${key}` }));

  const chosen = () => screen.getByText("Broadcast.selected").closest("[role=status]");

  describe("lista de destinatários", () => {
    it("no WhatsApp esconde quem não tem telefone; no Teams mostra todos", async () => {
      await openPage();
      await chooseType("blank");
      typeInEditor("Olá");
      await pickPeople("Rui Sem Telefone", "Ana Costa");
      expect(chosen()).toHaveTextContent("Broadcast.selected 2");

      fireEvent.click(screen.getByRole("button", { name: "WhatsApp" }));
      expect(screen.queryByText("Rui Sem Telefone")).not.toBeInTheDocument();
      /* Quem não pode receber no WhatsApp também não conta. */
      expect(chosen()).toHaveTextContent("Broadcast.selected 1");
    });

    it("quem sai da pesquisa continua escolhido", async () => {
      await openPage();
      await chooseType("blank");
      typeInEditor("Olá");
      await pickPeople("Pedro Silva", "Ana Costa");

      fireEvent.change(screen.getByPlaceholderText("Broadcast.searchPeople"), {
        target: { value: "rui" },
      });
      expect(chosen()).toHaveTextContent("Broadcast.selected 2");

      await goToReview();
      expect(screen.getByTestId("review-names")).toHaveTextContent(
        "Pedro Silva, Ana Costa",
      );
    });

    it("a pesquisa filtra pelo nome e «Selecionar todos» só apanha os visíveis", async () => {
      await openPage();
      await chooseType("blank");
      typeInEditor("Olá");
      await screen.findByText("Pedro Silva");

      fireEvent.change(screen.getByPlaceholderText("Broadcast.searchPeople"), {
        target: { value: "ana" },
      });

      expect(screen.getByText("Ana Costa")).toBeInTheDocument();
      expect(screen.queryByText("Pedro Silva")).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: "Broadcast.selectAll" }));
      expect(chosen()).toHaveTextContent("Broadcast.selected 1");
    });
  });

  describe("voltar atrás não perde nada (#351, #352)", () => {
    const goBack = () => openStep("type");
    const goToMessage = () => openStep("message");

    it("a mensagem e as pessoas escolhidas continuam lá", async () => {
      await openPage();
      await chooseType("blank");
      typeInEditor("Olá");
      await pickPeople("Pedro Silva");

      goBack();
      expect(screen.getByTestId("start-menu")).toBeInTheDocument();
      expect(screen.queryByText("Pedro Silva")).toBeNull();
      expect(screen.getByTestId("start-card-blank")).toHaveAttribute("aria-pressed", "true");

      goToMessage();
      expect(screen.getByRole("textbox", { name: "Broadcast.message" })).toHaveTextContent("Olá");
      expect(chosen()).toHaveTextContent("Broadcast.selected 1");
      expect(nextStep()).toBeEnabled();
    });

    it("passar por outro tipo e voltar também não apaga a mensagem", async () => {
      await openPage();
      await chooseType("blank");
      typeInEditor("Olá");
      goBack();
      await chooseType("quiz");
      goBack();
      await chooseType("blank");

      expect(screen.getByRole("textbox", { name: "Broadcast.message" })).toHaveTextContent("Olá");
    });

    it("a sequência continua ligada, mas não conta noutro tipo", async () => {
      state.readChains = true;
      await openPage();
      await chooseType("blank");
      fireEvent.click(await screen.findByText("Broadcast.broadcastChain.createChain"));
      typeInEditor("Primeira");

      goBack();
      await chooseType("survey");
      expect(
        screen.queryByRole("button", { name: "Broadcast.broadcastChain.chainMessage 2" }),
      ).toBeNull();

      goBack();
      await chooseType("blank");
      expect(
        screen.getByRole("button", { name: "Broadcast.broadcastChain.chainMessage 2" }),
      ).toBeInTheDocument();
      expect(screen.getByRole("textbox", { name: "Broadcast.message" })).toHaveTextContent(
        "Primeira",
      );
    });

    it("os grupos do Teams escolhidos continuam escolhidos", async () => {
      await openPage();
      await chooseType("blank");
      typeInEditor("Olá");
      await screen.findByText("Pedro Silva");
      fireEvent.click(screen.getByRole("tab", { name: "Broadcast.groups.tabGroups" }));
      fireEvent.click(await screen.findByText("Equipa Vendas"));

      goBack();
      openStep("message");

      expect(await screen.findByText("Equipa Vendas", { selector: "[class*=name]" })).toBeInTheDocument();
      expect(chosen()).toHaveTextContent("Broadcast.selected 1");
    });

    it("só se chega a «Rever» com a mensagem escrita e alguém escolhido", async () => {
      await openPage();
      await chooseType("blank");
      expect(nextStep()).toBeDisabled();

      await pickPeople("Pedro Silva");
      expect(nextStep()).toBeDisabled();

      typeInEditor("Olá");
      expect(nextStep()).toBeEnabled();

      fireEvent.click(screen.getByText("Pedro Silva", { selector: "[class*=recipientsCol] *" }));
      expect(nextStep()).toBeDisabled();
      expect(screen.queryByRole("button", { name: "Broadcast.steps.review" })).toBeNull();
    });
  });

  it("agenda uma mensagem e volta a «Enviar agora»", async () => {
    await openPage();
    await chooseType("blank");
    typeInEditor("Olá");
    await pickPeople("Pedro Silva");
    await goToReview();
    fireEvent.click(screen.getByText("Broadcast.scheduleBtn", { selector: "button" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Broadcast.scheduleFor" }),
    );

    await waitFor(() =>
      expect(lastPostTo("/api/broadcast/schedule")).not.toBeNull(),
    );

    const body = lastPostTo("/api/broadcast/schedule");
    expect(body).toMatchObject({
      orgId: ORG_ID,
      channel: "teams",
      recipientCount: 1,
      payload: { orgId: ORG_ID, userIds: [1], message: "Olá" },
    });
    expect(new Date(body.scheduledFor).getTime()).toBeGreaterThan(Date.now());
    expect(typeof body.timezone).toBe("string");

    await waitFor(() =>
      expect(appMocks.alert).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Broadcast.feedback.titles.scheduled",
          tone: "success",
        }),
      ),
    );
    /* Já saiu: volta ao princípio, e em «Enviar agora». */
    expect(await screen.findByTestId("start-menu")).toBeInTheDocument();
    openStep("review");
    expect(
      screen.getByRole("button", { name: "Broadcast.send" }),
    ).toBeInTheDocument();
  });

  describe("rever antes de enviar (#353)", () => {
    async function upToReview(text) {
      await openPage();
      await chooseType("blank");
      typeInEditor(text);
      await pickPeople("Pedro Silva", "Ana Costa");
      expect(screen.queryByRole("button", { name: "Broadcast.send" })).toBeNull();
      await goToReview();
    }

    it("mostra o canal, a mensagem e as pessoas, sem enviar nada", async () => {
      await upToReview("Olá *mundo* {{nome}}");

      expect(screen.getByText("mundo").tagName).toBe("STRONG");
      expect(
        screen.getByText("Broadcast.composer.variableName"),
      ).toBeInTheDocument();
      const names = screen.getByTestId("review-names");
      expect(names).toHaveTextContent("Pedro Silva");
      expect(names).toHaveTextContent("Ana Costa");
      expect(screen.getByTestId("review-type")).toHaveTextContent("Teams");
      expect(screen.getByTestId("review-type")).toHaveTextContent("Broadcast.start.blank");
      expect(lastPostTo("/api/broadcast/teams")).toBeNull();
    });

    it("«Alterar» volta à parte certa e não perde o resto", async () => {
      await upToReview("Olá");

      fireEvent.click(
        screen.getByRole("button", { name: "Broadcast.review.edit.message" }),
      );
      expect(screen.getByRole("textbox", { name: "Broadcast.message" })).toHaveTextContent("Olá");

      openStep("review");
      fireEvent.click(
        screen.getByRole("button", { name: "Broadcast.review.edit.recipients" }),
      );
      expect(chosen()).toHaveTextContent("Broadcast.selected 2");
    });

    it("um duplo clique envia uma só vez", async () => {
      await upToReview("Olá");
      const posts = () =>
        fetchMock.mock.calls.filter(
          ([url, init]) =>
            String(url).startsWith("/api/broadcast/") && init?.method === "POST",
        );

      const send = screen.getByRole("button", { name: "Broadcast.send" });
      fireEvent.click(send);
      fireEvent.click(send);

      expect(await screen.findByTestId("start-menu")).toBeInTheDocument();
      expect(posts()).toHaveLength(1);
    });
  });

  it("diz a quem não chegou a mensagem e porquê", async () => {
    state.whatsappResult = {
      ok: 1,
      failed: 1,
      results: [
        { ok: true, userId: 1 },
        { ok: false, to: "+351910000002", error: "Fora da janela" },
      ],
    };

    await openPage();
    fireEvent.click(screen.getByRole("button", { name: "WhatsApp" }));
    await chooseType("blank");
    typeInEditor("Olá");
    await pickPeople("Pedro Silva", "Ana Costa");
    await goToReview();
    fireEvent.click(screen.getByRole("button", { name: "Broadcast.send" }));

    await waitFor(() =>
      expect(appMocks.alert).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Broadcast.feedback.titles.sentIssues",
          tone: "warning",
        }),
      ),
    );

    const { message } = appMocks.alert.mock.calls.at(-1)[0];
    expect(message).toBe(
      [
        "Broadcast.feedback.summary.sent",
        "Broadcast.feedback.failedRecipients\n- Ana Costa (+351910000002): Fora da janela",
      ].join("\n\n"),
    );
  });

  describe("sequência", () => {
    beforeEach(() => {
      state.readChains = true;
    });

    it("envia as duas mensagens com o tempo de espera do segundo passo", async () => {
      await openPage();
      await chooseType("blank");
      fireEvent.click(
        await screen.findByText("Broadcast.broadcastChain.createChain"),
      );

      typeInEditor("Primeira");
      fireEvent.click(
        screen.getByRole("button", { name: "Broadcast.broadcastChain.chainMessage 2" }),
      );
      typeInEditor("Segunda");
      fireEvent.change(screen.getByLabelText("Broadcast.broadcastChain.chainHour"), {
        target: { value: "1" },
      });
      fireEvent.change(
        screen.getByLabelText("Broadcast.broadcastChain.chainMinute"),
        { target: { value: "30" } },
      );

      await pickPeople("Pedro Silva");
      await goToReview();
      fireEvent.click(screen.getByRole("button", { name: "Broadcast.send" }));

      await waitFor(() =>
        expect(lastPostTo("/api/broadcast/read-chain")).not.toBeNull(),
      );

      expect(lastPostTo("/api/broadcast/read-chain")).toMatchObject({
        orgId: ORG_ID,
        channel: "teams",
        recipients: [{ userId: 1 }],
        steps: [
          { message: "Primeira", question: null, delayAfterPreviousReadMinutes: 0 },
          { message: "Segunda", question: null, delayAfterPreviousReadMinutes: 90 },
        ],
      });
      await waitFor(() =>
        expect(appMocks.alert).toHaveBeenCalledWith(
          expect.objectContaining({
            title: "Broadcast.feedback.titles.chainStarted",
            tone: "success",
          }),
        ),
      );
    });

    it("duplicar acrescenta um passo e eliminar volta aos dois", async () => {
      await openPage();
      await chooseType("blank");
      fireEvent.click(
        await screen.findByText("Broadcast.broadcastChain.createChain"),
      );

      const stepTabs = () =>
        screen.getAllByRole("button", {
          name: /^Broadcast\.broadcastChain\.chainMessage \d$/,
        });
      expect(stepTabs()).toHaveLength(2);

      fireEvent.click(
        screen.getByRole("button", { name: "Broadcast.broadcastChain.chainDuplicate" }),
      );
      expect(stepTabs()).toHaveLength(3);

      fireEvent.click(
        screen.getByRole("button", { name: "Broadcast.broadcastChain.chainRemove" }),
      );
      expect(stepTabs()).toHaveLength(2);
    });

    it("o agendamento da sequência leva a hora e a zona", async () => {
      await openPage();
      await chooseType("blank");
      fireEvent.click(
        await screen.findByText("Broadcast.broadcastChain.createChain"),
      );
      typeInEditor("Primeira");
      fireEvent.click(
        screen.getByRole("button", { name: "Broadcast.broadcastChain.chainMessage 2" }),
      );
      typeInEditor("Segunda");
      await pickPeople("Pedro Silva");
      await goToReview();
      fireEvent.click(screen.getByText("Broadcast.scheduleBtn", { selector: "button" }));
      fireEvent.click(
        screen.getByRole("button", { name: "Broadcast.scheduleFor" }),
      );

      await waitFor(() =>
        expect(lastPostTo("/api/broadcast/read-chain")).not.toBeNull(),
      );

      const body = lastPostTo("/api/broadcast/read-chain");
      expect(body.steps).toHaveLength(2);
      expect(new Date(body.scheduledFor).getTime()).toBeGreaterThan(Date.now());
      expect(typeof body.timezone).toBe("string");
    });
  });

  describe("grupos do Teams", () => {
    it("só mostra os grupos ativos e envia a mensagem ao grupo escolhido", async () => {
      await openPage();
      await chooseType("blank");
      typeInEditor("Bom dia equipa");
      await screen.findByText("Pedro Silva");
      fireEvent.click(screen.getByRole("tab", { name: "Broadcast.groups.tabGroups" }));

      expect(await screen.findByText("Equipa Vendas")).toBeInTheDocument();
      expect(screen.queryByText("Grupo Antigo")).not.toBeInTheDocument();

      /* Num grupo não há nome nem links rastreados: o «+» não os oferece. */
      fireEvent.click(screen.getByRole("button", { name: "Broadcast.composer.add" }));
      expect(
        screen.queryByRole("menuitem", { name: "Broadcast.composer.variableName" }),
      ).toBeNull();
      expect(
        screen.getByRole("menuitem", { name: "Broadcast.composer.variableCompany" }),
      ).toBeInTheDocument();

      fireEvent.click(screen.getByText("Equipa Vendas"));
      await goToReview();
      expect(screen.getByTestId("review-names")).toHaveTextContent("Equipa Vendas");
      fireEvent.click(screen.getByRole("button", { name: "Broadcast.send" }));

      await waitFor(() =>
        expect(lastPostTo("/api/broadcast/teams-groups")).not.toBeNull(),
      );

      expect(lastPostTo("/api/broadcast/teams-groups")).toEqual({
        orgId: ORG_ID,
        groupIds: ["g1"],
        message: "Bom dia equipa",
        files: [],
        imageUrls: [],
      });
      await waitFor(() =>
        expect(appMocks.alert).toHaveBeenCalledWith(
          expect.objectContaining({
            title: "Broadcast.groups.sent.title",
            tone: "success",
          }),
        ),
      );
    });

    it("no WhatsApp não há separador de grupos", async () => {
      await openPage();
      await chooseType("blank");
      typeInEditor("Olá");
      await screen.findByText("Pedro Silva");
      expect(
        screen.getByRole("tab", { name: "Broadcast.groups.tabGroups" }),
      ).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: "WhatsApp" }));
      expect(
        screen.queryByRole("tab", { name: "Broadcast.groups.tabGroups" }),
      ).not.toBeInTheDocument();
    });

    it("com a tag Nome, os grupos ficam indisponíveis e diz porquê", async () => {
      await openPage();
      await chooseType("blank");
      typeInEditor("Olá {{nome}}");
      await screen.findByText("Pedro Silva");

      expect(
        screen.getByRole("tab", { name: "Broadcast.groups.tabGroups" }),
      ).toBeDisabled();
      expect(
        await screen.findByText("Broadcast.groups.noNameVariable.message"),
      ).toBeInTheDocument();
    });
  });

  it("se o servidor recusar a agendada por limite, mostra o aviso do plano", async () => {
    const base = fetchMock.getMockImplementation();
    fetchMock.mockImplementation((input, init = {}) => {
      const url = typeof input === "string" ? input : input.url;
      if (url === "/api/broadcast/schedule") {
        return makeResponse({ code: "SCHEDULED_LIMIT_REACHED", limit: 5 }, false);
      }
      return base(input, init);
    });

    await openPage();
    await chooseType("blank");
    typeInEditor("Olá");
    await pickPeople("Pedro Silva");
    await goToReview();
    fireEvent.click(screen.getByText("Broadcast.scheduleBtn", { selector: "button" }));
    fireEvent.click(screen.getByRole("button", { name: "Broadcast.scheduleFor" }));

    await waitFor(() =>
      expect(appMocks.alert).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Plans.limits.scheduledTitle",
          tone: "warning",
        }),
      ),
    );
  });
});
