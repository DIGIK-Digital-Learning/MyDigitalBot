/*
 * Comportamento do ecrã de Utilizadores que o users.test.js não cobre:
 * criar, mudar o assistente, filtros, paginação, ver → editar, importar,
 * limite do plano, falhas ao carregar e as tags compactas.
 *
 * Foi escrito antes de dividir a página (Fase 3 da arquitetura por camadas)
 * e passou igual na versão antiga e na nova.
 */
import React from "react";
import { render, screen, waitFor, fireEvent, within } from "@testing-library/react";
import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";

import UsersPage from "@/app/[locale]/(app)/users/page";

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  useOrganization: vi.fn(),
  confirm: vi.fn(),
  alert: vi.fn(() => Promise.resolve()),
  router: { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() },
  fetch: vi.fn(),
  createPayload: null,
  createResult: null,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => mocks.router,
  usePathname: () => "/pt/users",
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/app/components/Alert/AlertProvider", () => ({
  useAlert: () => mocks.alert,
}));

vi.mock("@/app/AuthContext.jsx", () => ({
  useAuth: () => mocks.useAuth(),
}));

vi.mock("@/app/hooks/useOrganization", () => ({
  default: (...args) => mocks.useOrganization(...args),
}));

vi.mock("@/app/components/Confirm/ConfirmProvider", () => ({
  useConfirm: () => mocks.confirm,
}));

vi.mock("@/app/[locale]/(app)/users/components/CreateUserModal", () => ({
  default: (props) =>
    props?.isOpen ? (
      <div data-testid="create-user-modal">
        <span>{`defaultPhoneCode:${props.defaultPhoneCode}`}</span>
        <button
          type="button"
          onClick={async () => {
            mocks.createResult = await props.onCreateUser(mocks.createPayload);
          }}
        >
          do-create
        </button>
      </div>
    ) : null,
}));

vi.mock("@/app/[locale]/(app)/users/components/ImportUsersModal/ImportUsersModal", () => ({
  default: (props) =>
    props?.isOpen ? (
      <div data-testid="import-modal">
        <span>{`import-org:${props.orgId}`}</span>
        <button type="button" onClick={() => props.onImported()}>
          do-import
        </button>
      </div>
    ) : null,
}));

vi.mock("@/app/[locale]/(app)/users/components/ManageTagsModal/ManageTagsModal", () => ({
  default: (props) =>
    props?.isOpen ? (
      <div data-testid="manage-tags-modal">
        <span>{`tags:${(props.tags || []).map((t) => t.name).join(",")}`}</span>
      </div>
    ) : null,
}));

vi.mock("@/app/[locale]/(app)/users/components/EditUserModal", () => ({
  default: (props) =>
    props?.open ? (
      <div data-testid="edit-user-modal">{`editing:${props.user?.name}`}</div>
    ) : null,
}));

vi.mock("@/app/[locale]/(app)/users/components/ViewUserModal", () => ({
  default: (props) =>
    props?.open ? (
      <div data-testid="view-user-modal">
        <span>{`viewing:${props.user?.name}`}</span>
        <span>{`assistantsById:${props.assistantsById?.size}`}</span>
        <button type="button" onClick={() => props.onEdit()}>
          go-edit
        </button>
      </div>
    ) : null,
}));

vi.mock("@/app/[locale]/(app)/users/components/FilterMenu", () => ({
  default: (props) =>
    props?.open ? (
      <div data-testid="filter-menu">
        <button type="button" onClick={() => props.setSelectedTagIds(["t1"])}>
          pick-tag-t1
        </button>
        <button
          type="button"
          onClick={() => props.setSelectedAssistantIds(["a2"])}
        >
          pick-assistant-a2
        </button>
        <button type="button" onClick={() => props.onClear()}>
          menu-clear
        </button>
        <button type="button" onClick={() => props.onClose()}>
          menu-close
        </button>
      </div>
    ) : null,
}));

vi.mock("@/app/[locale]/(app)/users/components/QuickActions/QuickActions", () => ({
  default: (props) => (
    <div data-testid="quick-actions-bar">
      {`QuickActionsBar:${props.count}:${props.selectedIds.join(",")}`}
      <button type="button" onClick={() => props.clearSelection()}>
        qa-clear
      </button>
    </div>
  ),
}));

vi.mock("@/app/components/PillSelect/PillSelect", () => ({
  default: ({ value, options = [], onChange, disabled }) => (
    <select
      aria-label="pill-select"
      value={value ?? ""}
      disabled={disabled}
      onChange={(e) => onChange?.(e.target.value)}
    >
      <option value="">-</option>
      {options.map((o) => (
        <option key={String(o.value)} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  ),
}));

const ORG_ID = "org_1";
const listUrl = (page = 1, pageSize = 100) =>
  `/api/users?orgId=${ORG_ID}&page=${page}&pageSize=${pageSize}`;

const ASSISTANTS = [
  { id: "a1", name: "Assistant One" },
  { id: "a2", name: "Assistant Two" },
  { id: "a3", name: "Assistant Three" },
];

const TAGS = [
  { id: "t1", name: "VIP" },
  { id: "t2", name: "New" },
];

const ALICE = {
  id: "u1",
  name: "Alice",
  email: "alice@example.com",
  phone_country_code: "+351",
  phone_national: "912345678",
  tag_names: ["VIP"],
  tag_ids: ["t1"],
  assistant_id: "a1",
  organization_id: ORG_ID,
};

const BOB = {
  id: "u2",
  name: "Bob",
  email: "bob@example.com",
  phone_number: "+351987654321",
  tag_names: [],
  tag_ids: [],
  assistant_id: "a2",
  assistant_ids: ["a2", "a3"],
  organization_id: ORG_ID,
};

function respond(data, ok = true, status = ok ? 200 : 500) {
  return Promise.resolve({
    ok,
    status,
    json: () => Promise.resolve(data),
    text: () =>
      Promise.resolve(typeof data === "string" ? data : JSON.stringify(data)),
  });
}

let state;

function callsTo(prefix, method = "GET") {
  return mocks.fetch.mock.calls.filter(
    ([url, init]) =>
      String(url).startsWith(prefix) &&
      (init?.method || "GET").toUpperCase() === method,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();

  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: vi.fn((query) => ({
      matches: state?.compact ?? false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });

  state = {
    users: [ALICE, BOB],
    total: null,
    compact: false,
    assistantsOk: true,
    tagsOk: true,
    usersOk: true,
    limits: { plan: { name: "Free" }, limits: { users: 10 }, usage: { users: 2 } },
    weekly: { limit: null, usage: {} },
    createResponse: { ok: true, data: { id: "u9" } },
    patchResponse: { ok: true, data: { id: "u1" } },
  };

  mocks.createPayload = {
    userName: "Carla",
    phoneCode: "+351",
    phoneNational: "911111111",
    email: "",
    assistantId: "a1",
    assistantIds: ["a1"],
    teamsAadObjectId: "",
    teamsFromId: "",
  };
  mocks.createResult = null;

  mocks.useAuth.mockReturnValue({ user: { id: "auth_1" }, loading: false });
  mocks.useOrganization.mockReturnValue({
    org: { id: ORG_ID, default_phone_country_code: "+44" },
    loading: false,
  });
  mocks.confirm.mockResolvedValue(false);

  mocks.fetch.mockImplementation((url, init = {}) => {
    const method = (init?.method || "GET").toUpperCase();

    if (url.startsWith(`/api/users?orgId=${ORG_ID}`) && method === "GET") {
      if (!state.usersOk) return respond({ error: "boom" }, false);
      return respond({ items: state.users, total: state.total ?? state.users.length });
    }
    if (url === `/api/assistants?orgId=${ORG_ID}`) {
      return state.assistantsOk ? respond(ASSISTANTS) : respond({ error: "x" }, false);
    }
    if (url === `/api/tags?orgId=${ORG_ID}`) {
      return state.tagsOk ? respond(TAGS) : respond({ error: "x" }, false);
    }
    if (url.startsWith("/api/plans/limits")) return respond(state.limits);
    if (url.startsWith("/api/plans/collaborator-usage")) return respond(state.weekly);
    if (url === "/api/users" && method === "POST") {
      const r = state.createResponse;
      return respond(r.data, r.ok, r.status);
    }
    if (url === "/api/users" && method === "PATCH") {
      const r = state.patchResponse;
      return respond(r.data, r.ok);
    }
    return respond({});
  });

  vi.stubGlobal("fetch", mocks.fetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function renderLoaded() {
  render(<UsersPage />);
  await screen.findByText("Alice");
  /* Uma ao montar e outra quando a lista carrega (refreshUsers volta a pedir o limite). */
  await waitFor(() => expect(callsTo("/api/plans/limits")).toHaveLength(2));
}

function rowOf(name) {
  return screen.getByText(name).closest(`[class*="row"]`);
}

function openCreateMenu() {
  fireEvent.click(screen.getByRole("button", { name: "Users.newUser" }));
}

describe("UsersPage — criar", () => {
  it("cria com o corpo certo, fecha o modal e volta a pedir a lista e o limite", async () => {
    await renderLoaded();

    openCreateMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Users.newUser" }));
    expect(screen.getByText("defaultPhoneCode:+44")).toBeInTheDocument();

    fireEvent.click(screen.getByText("do-create"));

    await waitFor(() => expect(mocks.createResult).toEqual({ ok: true }));
    const [, init] = callsTo("/api/users", "POST")[0];
    expect(JSON.parse(init.body)).toEqual({
      organizationId: ORG_ID,
      name: "Carla",
      email: null,
      assistantId: "a1",
      assistantIds: ["a1"],
      phoneCountryCode: "+351",
      phoneNational: "911111111",
      teamsAadObjectId: null,
      teamsFromId: null,
    });
    expect(init.headers).toEqual({ "Content-Type": "application/json" });
    expect(screen.queryByTestId("create-user-modal")).not.toBeInTheDocument();
    expect(callsTo(`/api/users?orgId=${ORG_ID}`)).toHaveLength(2);
    await waitFor(() => expect(callsTo("/api/plans/limits")).toHaveLength(3));
  });

  it("no limite do plano mostra o aviso de atualizar e não o erro normal", async () => {
    state.createResponse = {
      ok: false,
      status: 403,
      data: { code: "USER_LIMIT_REACHED", plan: "Free", limit: 2, error: "limit" },
    };
    await renderLoaded();

    openCreateMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Users.newUser" }));
    fireEvent.click(screen.getByText("do-create"));

    await waitFor(() =>
      expect(mocks.createResult).toEqual({
        ok: false,
        code: "USER_LIMIT_REACHED",
        error: "limit",
      }),
    );
    expect(mocks.confirm).toHaveBeenCalledWith(
      expect.objectContaining({ title: "usersTitle", confirmText: "upgrade" }),
    );
    expect(mocks.alert).not.toHaveBeenCalled();
    expect(screen.getByTestId("create-user-modal")).toBeInTheDocument();
  });

  it("noutro erro mostra o aviso de falha", async () => {
    state.createResponse = { ok: false, status: 500, data: { error: "nope" } };
    await renderLoaded();

    openCreateMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Users.newUser" }));
    fireEvent.click(screen.getByText("do-create"));

    await waitFor(() =>
      expect(mocks.createResult).toEqual({ ok: false, code: null, error: "nope" }),
    );
    expect(mocks.alert).toHaveBeenCalledWith({
      title: "Users.alerts.createUserFailed.title",
      message: "Users.alerts.createUserFailed.message",
      tone: "danger",
    });
  });

  it("com a conta cheia, «Novo utilizador» do menu fica desativado e importar não", async () => {
    state.limits = { plan: { name: "Free" }, limits: { users: 2 }, usage: { users: 2 } };
    await renderLoaded();

    openCreateMenu();
    await waitFor(() =>
      expect(screen.getByRole("menuitem", { name: "Users.newUser" })).toBeDisabled(),
    );
    expect(screen.getByRole("menuitem", { name: "Users.importCsv" })).toBeEnabled();
    expect(screen.getAllByLabelText("Plans.usage.usersLabel: 2 / 2").length).toBeGreaterThan(0);
  });

  it("o menu de criar fecha com Esc e ao clicar fora", async () => {
    await renderLoaded();

    openCreateMenu();
    expect(screen.getByRole("menu")).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();

    openCreateMenu();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });
});

describe("UsersPage — importar", () => {
  it("importar volta a pedir a lista e mostra o aviso de sucesso", async () => {
    await renderLoaded();

    openCreateMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Users.importCsv" }));
    expect(screen.getByText(`import-org:${ORG_ID}`)).toBeInTheDocument();
    fireEvent.click(screen.getByText("do-import"));

    await waitFor(() =>
      expect(mocks.alert).toHaveBeenCalledWith({
        title: "Users.alerts.importSuccess.title",
        message: "Users.alerts.importSuccess.message",
        tone: "success",
      }),
    );
    expect(callsTo(`/api/users?orgId=${ORG_ID}`)).toHaveLength(2);
  });
});

describe("UsersPage — assistente na linha", () => {
  it("com um assistente troca-o (assistantId e assistantIds)", async () => {
    await renderLoaded();

    const select = within(rowOf("Alice")).getByLabelText("pill-select");
    expect([...select.options].map((o) => o.value)).toEqual(["", "a1", "a2", "a3"]);
    fireEvent.change(select, { target: { value: "a2" } });

    await waitFor(() => expect(callsTo("/api/users", "PATCH")).toHaveLength(1));
    const [, init] = callsTo("/api/users", "PATCH")[0];
    expect(JSON.parse(init.body)).toEqual({
      id: "u1",
      assistantId: "a2",
      assistantIds: ["a2"],
    });
    await waitFor(() =>
      expect(mocks.alert).toHaveBeenCalledWith({
        title: "Users.alerts.assistantUpdated.title",
        message: "Users.alerts.assistantUpdated.message:Alice",
        tone: "success",
      }),
    );
  });

  it("com vários só muda o ativo e só mostra os dele, com «+n»", async () => {
    await renderLoaded();

    const row = rowOf("Bob");
    const select = within(row).getByLabelText("pill-select");
    expect([...select.options].map((o) => o.value)).toEqual(["", "a2", "a3"]);
    expect(within(row).getByText("+1")).toBeInTheDocument();

    fireEvent.change(select, { target: { value: "a3" } });
    await waitFor(() => expect(callsTo("/api/users", "PATCH")).toHaveLength(1));
    expect(JSON.parse(callsTo("/api/users", "PATCH")[0][1].body)).toEqual({
      id: "u2",
      assistantId: "a3",
    });
  });

  it("se a gravação falha, mostra o aviso de erro", async () => {
    state.patchResponse = { ok: false, data: { error: "x" } };
    await renderLoaded();

    fireEvent.change(within(rowOf("Alice")).getByLabelText("pill-select"), {
      target: { value: "a2" },
    });
    await waitFor(() =>
      expect(mocks.alert).toHaveBeenCalledWith({
        title: "Users.alerts.assistantUpdateFailed.title",
        message: "Users.alerts.assistantUpdateFailed.message",
        tone: "danger",
      }),
    );
  });
});

describe("UsersPage — filtros", () => {
  it("tag (todas) e assistente (algum), com chips que se tiram um a um ou todos", async () => {
    await renderLoaded();

    fireEvent.click(screen.getByRole("button", { name: "Common.filter" }));
    fireEvent.click(screen.getByText("pick-tag-t1"));

    expect(screen.queryByText("Bob")).not.toBeInTheDocument();
    expect(screen.getByText("Alice")).toBeInTheDocument();
    const tagChip = screen.getByRole("button", { name: "VIP ×" });
    expect(screen.getByRole("button", { name: /Common\.filter/ })).toHaveTextContent("1");

    fireEvent.click(tagChip);
    expect(screen.getByText("Bob")).toBeInTheDocument();

    fireEvent.click(screen.getByText("pick-assistant-a2"));
    expect(screen.queryByText("Alice")).not.toBeInTheDocument();
    expect(screen.getByText("Bob")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Assistant Two ×" })).toBeInTheDocument();

    fireEvent.click(screen.getByText("pick-tag-t1"));
    expect(screen.queryByText("Alice")).not.toBeInTheDocument();
    expect(screen.queryByText("Bob")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Common.clearAll" }));
    expect(screen.getByText("Alice")).toBeInTheDocument();
    expect(screen.getByText("Bob")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Common.clearAll" })).not.toBeInTheDocument();
  });

  it("a pesquisa encontra pelo telefone e o «Limpar» do menu tira os filtros", async () => {
    await renderLoaded();

    fireEvent.change(screen.getByLabelText("Users.searchPlaceholder"), {
      target: { value: "98765" },
    });
    expect(screen.queryByText("Alice")).not.toBeInTheDocument();
    expect(screen.getByText("Bob")).toBeInTheDocument();
    /* Sem número nacional, mostra o número completo. */
    expect(screen.getByText("+351987654321")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Users.searchPlaceholder"), {
      target: { value: "" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Common.filter" }));
    fireEvent.click(screen.getByText("pick-tag-t1"));
    fireEvent.click(screen.getByText("menu-clear"));
    expect(screen.getByText("Bob")).toBeInTheDocument();
    fireEvent.click(screen.getByText("menu-close"));
    expect(screen.queryByTestId("filter-menu")).not.toBeInTheDocument();
  });
});

describe("UsersPage — seleção", () => {
  it("selecionar uma linha mostra a barra de ações com os ids", async () => {
    await renderLoaded();

    expect(screen.queryByTestId("quick-actions-bar")).not.toBeInTheDocument();
    fireEvent.click(within(rowOf("Bob")).getByRole("checkbox"));
    expect(screen.getByTestId("quick-actions-bar")).toHaveTextContent(
      "QuickActionsBar:1:u2",
    );

    fireEvent.click(screen.getByText("qa-clear"));
    expect(screen.queryByTestId("quick-actions-bar")).not.toBeInTheDocument();
  });
});

describe("UsersPage — paginação", () => {
  it("seguinte, anterior e mudar o tamanho da página", async () => {
    state.total = 250;
    await renderLoaded();

    expect(screen.getByText("Users.pagination.summary")).toBeInTheDocument();
    const previous = screen.getByRole("button", { name: "Users.pagination.previous" });
    const next = screen.getByRole("button", { name: "Users.pagination.next" });
    expect(previous).toBeDisabled();
    expect(next).toBeEnabled();

    fireEvent.click(next);
    await waitFor(() =>
      expect(mocks.fetch).toHaveBeenCalledWith(listUrl(2, 100)),
    );
    await screen.findByText("Alice");
    fireEvent.click(screen.getByRole("button", { name: "Users.pagination.next" }));
    await waitFor(() =>
      expect(mocks.fetch).toHaveBeenCalledWith(listUrl(3, 100)),
    );
    await screen.findByText("Alice");
    expect(screen.getByRole("button", { name: "Users.pagination.next" })).toBeDisabled();

    const sizeSelect = screen
      .getAllByLabelText("pill-select")
      .find((el) => [...el.options].some((o) => o.value === "50"));
    fireEvent.change(sizeSelect, { target: { value: "50" } });
    await waitFor(() =>
      expect(mocks.fetch).toHaveBeenCalledWith(listUrl(1, 50)),
    );
  });
});

describe("UsersPage — ver e editar", () => {
  it("clicar na linha abre o detalhe, e «editar» passa para o modal de edição", async () => {
    await renderLoaded();

    fireEvent.click(screen.getByText("Alice"));
    expect(screen.getByText("viewing:Alice")).toBeInTheDocument();
    expect(screen.getByText("assistantsById:3")).toBeInTheDocument();

    fireEvent.click(screen.getByText("go-edit"));
    expect(screen.queryByTestId("view-user-modal")).not.toBeInTheDocument();
    expect(screen.getByText("editing:Alice")).toBeInTheDocument();
  });

  it("o botão editar da linha abre a edição desse utilizador", async () => {
    await renderLoaded();

    fireEvent.click(
      within(rowOf("Bob")).getByRole("button", { name: "Users.row.edit" }),
    );
    expect(screen.getByText("editing:Bob")).toBeInTheDocument();
  });

  it("«Gerir tags» abre o modal com as tags carregadas", async () => {
    await renderLoaded();

    fireEvent.click(screen.getByRole("button", { name: "Users.manageTags" }));
    expect(screen.getByText("tags:VIP,New")).toBeInTheDocument();
  });
});

describe("UsersPage — falhas ao carregar", () => {
  it("assistentes, tags e lista: um aviso para cada um", async () => {
    state.assistantsOk = false;
    state.tagsOk = false;
    state.usersOk = false;
    render(<UsersPage />);

    await waitFor(() => expect(mocks.alert).toHaveBeenCalledTimes(3));
    const titles = mocks.alert.mock.calls.map(([a]) => a.title).sort();
    expect(titles).toEqual([
      "Users.alerts.assistantsLoadFailed.title",
      "Users.alerts.tagsLoadFailed.title",
      "Users.alerts.usersLoadFailed.title",
    ]);
    expect(screen.queryByText("Alice")).not.toBeInTheDocument();
  });
});

describe("UsersPage — tags e uso semanal na linha", () => {
  const MANY = ["a", "b", "c", "d", "e", "f", "g", "h"];

  it("mostra 6 tags e «+2» em ecrã largo", async () => {
    state.users = [{ ...ALICE, tag_names: MANY }];
    await renderLoaded();

    const row = rowOf("Alice");
    expect(within(row).getByText("f")).toBeInTheDocument();
    expect(within(row).queryByText("g")).not.toBeInTheDocument();
    expect(within(row).getByText("+2")).toBeInTheDocument();
  });

  it("mostra 2 tags e «+6» até 1400px", async () => {
    state.compact = true;
    state.users = [{ ...ALICE, tag_names: MANY }];
    await renderLoaded();

    const row = rowOf("Alice");
    expect(within(row).getByText("b")).toBeInTheDocument();
    expect(within(row).queryByText("c")).not.toBeInTheDocument();
    expect(within(row).getByText("+6")).toBeInTheDocument();
  });

  it("com limite semanal mostra WhatsApp e Teams de cada um", async () => {
    state.weekly = { limit: 100, usage: { u1: { whatsapp: 3, teams: 1 } } };
    await renderLoaded();

    const row = rowOf("Alice");
    await waitFor(() =>
      expect(within(row).getByText("WhatsApp")).toBeInTheDocument(),
    );
    expect(within(row).getByLabelText("Plans.usage.weeklyLabel: 3 / 100")).toBeInTheDocument();
    expect(within(row).getByLabelText("Plans.usage.weeklyLabel: 1 / 100")).toBeInTheDocument();
    expect(within(rowOf("Bob")).getAllByLabelText("Plans.usage.weeklyLabel: 0 / 100")).toHaveLength(2);
  });

  it("sem limite semanal não mostra a coluna preenchida", async () => {
    await renderLoaded();
    expect(within(rowOf("Alice")).queryByText("WhatsApp")).not.toBeInTheDocument();
  });
});
