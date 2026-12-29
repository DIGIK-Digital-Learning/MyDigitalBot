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
 * Ecrã das automações: as três listas, a pesquisa, criar, ativar, apagar e
 * as correntes de leitura. Fixa o comportamento antes e depois da
 * organização por camadas.
 */
const mocks = vi.hoisted(() => ({
  fetch: vi.fn(),
  alert: vi.fn(),
  confirm: vi.fn(),
  reloadUsage: vi.fn(),
  planPrompt: vi.fn(),
  refreshOnReturn: vi.fn(),
}));

vi.mock("next-intl", () => {
  const translate = (key) => key;
  translate.has = () => true;
  return { useLocale: () => "pt", useTranslations: () => translate };
});
vi.mock("@/app/AuthContext", () => ({
  useAuth: () => ({ user: { id: "owner" }, loading: false }),
}));
vi.mock("@/app/hooks/useOrganization", () => ({
  default: () => ({ org: { id: 7 }, loading: false }),
}));
vi.mock("@/app/components/Alert/AlertProvider", () => ({
  useAlert: () => mocks.alert,
}));
vi.mock("@/app/components/Confirm/ConfirmProvider", () => ({
  useConfirm: () => mocks.confirm,
}));
vi.mock("@/app/PermissionsContext", () => ({
  default: () => ({ can: () => true, lock: () => ({}) }),
}));
vi.mock("@/app/hooks/usePlanLimits", () => ({
  default: () => ({
    limits: { automations: 20 },
    usage: { automations: 2 },
    reload: mocks.reloadUsage,
  }),
}));
vi.mock("@/app/hooks/usePlanLimitPrompt", () => ({
  default: () => mocks.planPrompt,
}));
vi.mock("@/app/hooks/useRefreshOnReturn", () => ({
  default: mocks.refreshOnReturn,
}));

import AutomationsPage from "@/app/[locale]/(app)/automations/page";

const json = (body, ok = true) => ({ ok, json: async () => body });

const rules = [
  {
    id: 1,
    name: "Boas-vindas",
    trigger_type: "user.created",
    channel: "whatsapp",
    delay_minutes: 0,
    assistant_id: 1,
    is_active: true,
    payload: JSON.stringify({ message: "Olá novo colega" }),
  },
  {
    id: 2,
    name: "Lembrete",
    trigger_type: "message.unread",
    channel: "teams",
    delay_minutes: 60,
    assistant_id: null,
    is_active: false,
    payload: { message: "Ainda não leu" },
  },
];

const runs = [
  {
    id: 11,
    rule_id: 1,
    user_id: 5,
    user_row: { name: "Rita" },
    trigger_type: "user.created",
    channel: "whatsapp",
    status: "queued",
    scheduled_for: null,
    payload: { message: "Na fila" },
  },
  {
    id: 12,
    rule_id: 1,
    user_id: 6,
    scheduled_broadcast_id: 99,
    status: "sent",
    payload: {},
  },
];

const materialized = [
  {
    id: 21,
    rule_id: 99,
    user_id: 8,
    trigger_type: "user.inactive",
    channel: "whatsapp",
    status: "materialized",
    scheduled_broadcast: { status: "sent", payload: { message: "Já foi" } },
  },
];

let saveResponse;
let featureEnabled;

function routeFetch({ failRules = false } = {}) {
  mocks.fetch.mockImplementation(async (url, options = {}) => {
    const method = options.method || "GET";

    if (url === "/api/automations/rules?orgId=7")
      return failRules ? json({ error: "x" }, false) : json({ items: rules });
    if (url === "/api/automations/runs?orgId=7&limit=100")
      return json({ items: runs });
    if (url === "/api/automations/materialized?orgId=7&limit=100")
      return json({ items: materialized });
    if (url === "/api/assistants?orgId=7") return json([{ id: 1, name: "Ajuda" }]);
    if (url === "/api/organizations/messaging-feature?orgId=7&channel=whatsapp")
      return json({ item: { read_chains_enabled: featureEnabled } });
    if (url === "/api/organizations/messaging-feature" && method === "PATCH") {
      featureEnabled = JSON.parse(options.body).readChainsEnabled;
      return json({ item: { read_chains_enabled: featureEnabled } });
    }
    if (url === "/api/automations/rules" && method === "POST") return saveResponse;
    if (url.startsWith("/api/automations/rules/") && method === "PATCH")
      return json({ ok: true });
    if (url.startsWith("/api/automations/rules/") && method === "DELETE")
      return json({ ok: true });
    if (url.startsWith("/api/automations/run/") && method === "POST")
      return json({ ok: true });
    throw new Error(`unexpected ${method} ${url}`);
  });
}

const callsTo = (url, method) =>
  mocks.fetch.mock.calls.filter(
    ([u, o]) => u === url && (o?.method || "GET") === method,
  );

beforeEach(() => {
  cleanup();
  vi.resetAllMocks();
  mocks.planPrompt.mockResolvedValue(false);
  mocks.confirm.mockResolvedValue(true);
  saveResponse = json({ ok: true });
  featureEnabled = false;
  vi.stubGlobal("fetch", mocks.fetch);
});

async function ready() {
  routeFetch();
  render(<AutomationsPage />);
  await screen.findByText("Boas-vindas");
}

describe("ecrã das automações", () => {
  it("carrega as listas e mostra os contadores de cada separador", async () => {
    await ready();

    expect(screen.getByRole("button", { name: "rules (2)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "queue (1)" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "deliveries (1)" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Olá novo colega")).toBeInTheDocument();
    expect(screen.getByText("rulesTable.any")).toBeInTheDocument();
    expect(screen.getByText("rulesTable.delayLabels.nextSend")).toBeInTheDocument();
    expect(
      screen.getByText("rulesTable.delayLabels.lessThanDay"),
    ).toBeInTheDocument();
    expect(mocks.refreshOnReturn).toHaveBeenCalled();
    expect(mocks.reloadUsage).toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "queue (1)" }));
    expect(screen.getByText("queued")).toBeInTheDocument();
    expect(screen.getByText("Rita")).toBeInTheDocument();
    expect(screen.getByText("Na fila")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "deliveries (1)" }));
    expect(screen.getByText("deletedRule")).toBeInTheDocument();
    expect(screen.getByText("userFallback")).toBeInTheDocument();
    expect(screen.getByText("sent")).toBeInTheDocument();
    expect(screen.getByText("Já foi")).toBeInTheDocument();
  });

  it("a pesquisa filtra as regras pelo texto da mensagem", async () => {
    await ready();

    fireEvent.change(screen.getByLabelText("searchAutomations"), {
      target: { value: "ainda" },
    });

    expect(screen.queryByText("Boas-vindas")).not.toBeInTheDocument();
    expect(screen.getByText("Lembrete")).toBeInTheDocument();
  });

  it("cria uma regra com a organização e volta a carregar", async () => {
    await ready();
    const before = callsTo("/api/automations/rules?orgId=7", "GET").length;

    fireEvent.click(screen.getByRole("button", { name: /newAutomation/ }));
    fireEvent.click(screen.getByRole("button", { name: "createAutomation" }));

    const dialog = screen.getByRole("dialog");
    fireEvent.change(dialog.querySelector("input"), {
      target: { value: "  Nova  " },
    });
    fireEvent.change(dialog.querySelector("textarea"), {
      target: { value: "Bem-vindo" },
    });
    fireEvent.click(dialog.querySelector('button[type="submit"]'));

    await waitFor(() =>
      expect(mocks.alert).toHaveBeenCalledWith({
        title: "alerts.ruleCreated.title",
        message: "alerts.ruleCreated.message",
        tone: "success",
      }),
    );
    const [, options] = callsTo("/api/automations/rules", "POST")[0];
    expect(JSON.parse(options.body)).toEqual({
      organization_id: 7,
      name: "Nova",
      trigger_type: "user.created",
      channel: "whatsapp",
      assistant_id: null,
      delay_minutes: 0,
      payload: { message: "Bem-vindo" },
    });
    expect(callsTo("/api/automations/rules?orgId=7", "GET").length).toBe(
      before + 1,
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("no limite do plano avisa e deixa o formulário aberto", async () => {
    saveResponse = json({ code: "AUTOMATION_LIMIT_REACHED", limit: 5 }, false);
    await ready();

    fireEvent.click(screen.getByRole("button", { name: /newAutomation/ }));
    fireEvent.click(screen.getByRole("button", { name: "createAutomation" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(dialog.querySelector("input"), { target: { value: "X" } });
    fireEvent.change(dialog.querySelector("textarea"), {
      target: { value: "Y" },
    });
    fireEvent.click(dialog.querySelector('button[type="submit"]'));

    await waitFor(() =>
      expect(mocks.alert).toHaveBeenCalledWith({
        title: "automationsTitle",
        message: "automations",
        tone: "warning",
      }),
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("pausa e apaga uma regra", async () => {
    await ready();
    const row = screen.getByText("Boas-vindas").closest(`div[class*="row"]`);

    fireEvent.click(within(row).getByRole("button", { name: "rulesTable.pause" }));
    await waitFor(() =>
      expect(callsTo("/api/automations/rules/1", "PATCH")).toHaveLength(1),
    );
    expect(
      JSON.parse(callsTo("/api/automations/rules/1", "PATCH")[0][1].body),
    ).toEqual({ is_active: false });

    fireEvent.click(within(row).getByRole("button", { name: "rulesTable.delete" }));
    await waitFor(() =>
      expect(mocks.alert).toHaveBeenCalledWith({
        title: "alerts.ruleDeleted.title",
        message: "alerts.ruleDeleted.message",
        tone: "success",
      }),
    );
    expect(mocks.confirm).toHaveBeenCalledWith(
      expect.objectContaining({ title: "confirmDelete.title", tone: "danger" }),
    );
    expect(callsTo("/api/automations/rules/1", "DELETE")).toHaveLength(1);
  });

  it("liga as correntes de leitura", async () => {
    await ready();

    fireEvent.click(screen.getByTitle("readChains.enable"));

    await waitFor(() =>
      expect(screen.getByText("readChains.active")).toBeInTheDocument(),
    );
    expect(
      JSON.parse(
        callsTo("/api/organizations/messaging-feature", "PATCH")[0][1].body,
      ),
    ).toEqual({ organizationId: 7, channel: "whatsapp", readChainsEnabled: true });
    expect(mocks.alert).toHaveBeenCalledWith({
      title: "readChains.enabledTitle",
      message: "readChains.enabledMessage",
      tone: "success",
    });
  });

  it("corre a inatividade com a organização", async () => {
    await ready();

    fireEvent.click(screen.getByRole("button", { name: "runInactivity" }));

    await waitFor(() =>
      expect(callsTo("/api/automations/run/inactivity", "POST")).toHaveLength(1),
    );
    expect(
      JSON.parse(callsTo("/api/automations/run/inactivity", "POST")[0][1].body),
    ).toEqual({ organizationId: 7, limit: 100 });
  });

  it("avisa quando as listas não carregam", async () => {
    routeFetch({ failRules: true });
    render(<AutomationsPage />);

    await waitFor(() =>
      expect(mocks.alert).toHaveBeenCalledWith({
        title: "alerts.loadFailed.title",
        message: "alerts.loadFailed.message",
        tone: "danger",
      }),
    );
  });
});
