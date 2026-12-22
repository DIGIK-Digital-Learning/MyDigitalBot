/*
 * Pedidos e respostas dos modais de editar, ver e importar utilizadores.
 *
 * Escrito antes de tirar os fetch destes modais para users.api.js (Fase 3
 * da arquitetura por camadas); passou igual antes e depois.
 */
import React from "react";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";

import EditUserModal from "@/app/[locale]/(app)/users/components/EditUserModal";
import useUserActions from "@/app/[locale]/(app)/users/hooks/useUserActions";
import ViewUserModal from "@/app/[locale]/(app)/users/components/ViewUserModal";
import ImportUsersModal from "@/app/[locale]/(app)/users/components/ImportUsersModal/ImportUsersModal";

const mocks = vi.hoisted(() => ({
  confirm: vi.fn(),
  router: { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() },
  fetch: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => mocks.router,
  usePathname: () => "/pt/users",
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/app/components/Confirm/ConfirmProvider", () => ({
  useConfirm: () => mocks.confirm,
}));

vi.mock("@/app/PermissionsContext", () => ({
  default: () => ({ can: () => true, lock: () => ({}) }),
}));

function respond(data, ok = true) {
  return Promise.resolve({
    ok,
    status: ok ? 200 : 500,
    json: () => Promise.resolve(data),
    text: () =>
      Promise.resolve(typeof data === "string" ? data : JSON.stringify(data)),
  });
}

let routes;

beforeEach(() => {
  vi.clearAllMocks();
  routes = {};
  mocks.confirm.mockResolvedValue(false);
  mocks.fetch.mockImplementation((url, init = {}) => {
    const method = (init?.method || "GET").toUpperCase();
    const handler = routes[`${method} ${url}`];
    return handler ? handler(init) : respond({});
  });
  vi.stubGlobal("fetch", mocks.fetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const ALICE = {
  id: "u1",
  name: "Alice",
  email: "alice@example.com",
  phoneCountryCode: "+351",
  phoneNational: "912345678",
  tags: ["VIP"],
  tagIds: ["t1"],
  assistantId: "a1",
  assistantIds: ["a1"],
  teamsAadObjectId: null,
  teamsFromId: "",
};

describe("EditUserModal", () => {
  const ASSISTANTS = [
    { id: "a1", name: "Assistant One" },
    { id: "a2", name: "Assistant Two" },
  ];

  it("ao abrir pede as tags da organização e mostra-as", async () => {
    routes["GET /api/tags?orgId=org_1"] = () =>
      respond([
        { id: "t1", name: "VIP" },
        { id: "t2", name: "Novos" },
      ]);

    render(
      <EditUserModal open user={ALICE} orgId="org_1" assistants={ASSISTANTS} onClose={vi.fn()} />,
    );

    expect(await screen.findByText("Novos")).toBeInTheDocument();
    expect(mocks.fetch).toHaveBeenCalledWith("/api/tags?orgId=org_1");
  });

  it("guardar envia o PATCH com todos os campos, chama onSaved e fecha", async () => {
    const onSaved = vi.fn();
    const onClose = vi.fn();
    routes["PATCH /api/users"] = () => respond({ id: "u1", name: "Alice B" });

    render(
      <EditUserModal
        open
        user={ALICE}
        orgId="org_1"
        assistants={ASSISTANTS}
        onClose={onClose}
        onSaved={onSaved}
      />,
    );

    fireEvent.change(screen.getByPlaceholderText("EditUserModal.name"), {
      target: { value: "Alice B" },
    });
    fireEvent.click(screen.getByRole("button", { name: "EditUserModal.save" }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith({ id: "u1", name: "Alice B" }));
    expect(onClose).toHaveBeenCalled();

    const call = mocks.fetch.mock.calls.find(([, init]) => init?.method === "PATCH");
    expect(call[0]).toBe("/api/users");
    expect(call[1].headers).toEqual({ "Content-Type": "application/json" });
    expect(JSON.parse(call[1].body)).toEqual({
      id: "u1",
      name: "Alice B",
      email: "alice@example.com",
      assistantId: "a1",
      assistantIds: ["a1"],
      tagIds: ["t1"],
      phoneCountryCode: "+351",
      phoneNational: "912345678",
      phoneNumber: "+351912345678",
      teamsAadObjectId: null,
      teamsFromId: "",
    });
  });

  it("se guardar falha, não fecha nem chama onSaved", async () => {
    const onSaved = vi.fn();
    const onClose = vi.fn();
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    routes["PATCH /api/users"] = () => respond("bad", false);

    render(
      <EditUserModal
        open
        user={ALICE}
        orgId="org_1"
        assistants={ASSISTANTS}
        onClose={onClose}
        onSaved={onSaved}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "EditUserModal.save" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "EditUserModal.save" })).toBeEnabled(),
    );
    await waitFor(() => expect(errorSpy).toHaveBeenCalled());
    expect(onSaved).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });
});

describe("eliminar na janela Editar", () => {
  /* A janela com as ações verdadeiras da página, até ao pedido à API. */
  function EditWithActions({ onClose, refreshUsers }) {
    const { deleteUser } = useUserActions({
      orgId: "org_1",
      translation: (key) => key,
      showAlert: vi.fn(),
      confirm: mocks.confirm,
      refreshUsers,
    });
    return (
      <EditUserModal open user={ALICE} orgId="org_1" assistants={[]} onClose={onClose} onDelete={deleteUser} />
    );
  }

  async function clickDelete({ confirmed, ok = true }) {
    const onClose = vi.fn();
    const refreshUsers = vi.fn();
    mocks.confirm.mockResolvedValue(confirmed);
    mocks.fetch.mockImplementation((_url, init) =>
      init?.method === "DELETE" ? respond({}, ok) : respond([]),
    );
    render(<EditWithActions onClose={onClose} refreshUsers={refreshUsers} />);
    const button = screen.getByRole("button", { name: /delete/i });
    fireEvent.click(button);
    await waitFor(() => expect(mocks.confirm).toHaveBeenCalled());
    await waitFor(() => expect(button).toBeEnabled());
    const calls = mocks.fetch.mock.calls.filter(([, init]) => init?.method === "DELETE");
    return { onClose, refreshUsers, calls };
  }

  it("confirma uma vez, apaga a pessoa certa e fecha", async () => {
    const { onClose, refreshUsers, calls } = await clickDelete({ confirmed: true });

    expect(mocks.confirm).toHaveBeenCalledTimes(1);
    expect(calls).toHaveLength(1);
    expect(calls[0][0]).toContain("u1");
    expect(refreshUsers).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it("cancelar não apaga e deixa a janela aberta", async () => {
    const { onClose, calls } = await clickDelete({ confirmed: false });

    expect(calls).toHaveLength(0);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("se falhar, a janela fica aberta", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { onClose, calls } = await clickDelete({ confirmed: true, ok: false });

    expect(calls).toHaveLength(1);
    expect(onClose).not.toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe("ViewUserModal", () => {
  const assistantsById = new Map([["a1", { id: "a1", name: "Assistente Um" }]]);

  function threadsRoute() {
    routes["GET /api/threads?userId=u1"] = () =>
      respond({
        threads: [
          {
            id: 11,
            openai_conversation_id: "conv_1234567890abcdef",
            assistant_id: "a1",
            channel: "whatsapp",
            created_at: "2026-12-01T10:00:00Z",
          },
          { id: 12, ai_thread_id: "th_2", assistant_id: null, channel: "teams" },
        ],
      });
  }

  it("carrega as conversas, escolhe a primeira e mostra as mensagens com o estado", async () => {
    threadsRoute();
    routes["GET /api/threads/11/messages"] = () =>
      respond({
        messages: [
          { id: "m1", role: "user", content: "Olá", channel: "whatsapp" },
          {
            id: "m2",
            role: "assistant",
            content: "Bom dia",
            channel: "whatsapp",
            read_at: "2026-12-01T10:05:00Z",
          },
          { id: "m3", role: "assistant", content: "Falhou", channel: "whatsapp", delivery_status: "failed" },
        ],
      });
    routes["GET /api/threads/12/messages"] = () => respond([{ id: "m9", role: "assistant", text: "Pelo Teams" }]);

    render(
      <ViewUserModal open user={ALICE} orgId="org_1" assistantsById={assistantsById} onClose={vi.fn()} />,
    );

    expect(await screen.findByText("Bom dia")).toBeInTheDocument();
    expect(screen.getByText("Olá")).toBeInTheDocument();
    expect(screen.getByText("Assistente Um")).toBeInTheDocument();
    expect(screen.getByText("conv_123…cdef")).toBeInTheDocument();
    expect(screen.getByText("WhatsApp")).toBeInTheDocument();
    expect(screen.getByLabelText("read")).toBeInTheDocument();
    expect(screen.getByLabelText("failed")).toBeInTheDocument();
    expect(screen.getByText("alice@example.com · +351 912345678", { exact: false })).toBeInTheDocument();

    fireEvent.click(screen.getByText("_"));
    expect(await screen.findByText("Pelo Teams")).toBeInTheDocument();
    expect(screen.queryByText("Bom dia")).not.toBeInTheDocument();
    /* Pelo Teams não há recibos. */
    expect(screen.queryByLabelText("read")).not.toBeInTheDocument();
  });

  it("mostra o erro devolvido pelas conversas", async () => {
    routes["GET /api/threads?userId=u1"] = () => respond({ error: "sem acesso" }, false);

    render(<ViewUserModal open user={ALICE} orgId="org_1" assistantsById={assistantsById} />);

    expect(await screen.findByText("sem acesso")).toBeInTheDocument();
  });

  it("mostra o erro das mensagens e o vazio quando não há conversas", async () => {
    threadsRoute();
    routes["GET /api/threads/11/messages"] = () => respond({ error: "rebentou" }, false);

    const { rerender } = render(
      <ViewUserModal open user={ALICE} orgId="org_1" assistantsById={assistantsById} />,
    );
    expect(await screen.findByText("rebentou")).toBeInTheDocument();

    routes["GET /api/threads?userId=u2"] = () => respond({ threads: [] });
    rerender(
      <ViewUserModal
        open
        user={{ ...ALICE, id: "u2", name: "Bob" }}
        orgId="org_1"
        assistantsById={assistantsById}
      />,
    );
    expect(await screen.findByText("noThreads")).toBeInTheDocument();
    expect(screen.getByText("noMessages")).toBeInTheDocument();
  });

  it("editar chama onEdit", async () => {
    routes["GET /api/threads?userId=u1"] = () => respond({ threads: [] });
    const onEdit = vi.fn();
    render(<ViewUserModal open user={ALICE} orgId="org_1" onEdit={onEdit} assistantsById={assistantsById} />);

    fireEvent.click(screen.getByTitle("edit"));
    expect(onEdit).toHaveBeenCalled();
    await screen.findByText("noThreads");
  });
});

describe("ImportUsersModal", () => {
  const CSV = "name,email\nAna,ana@example.com\nRui,rui@example.com\n";

  async function chooseCsv(user) {
    const file = new File([CSV], "pessoas.csv", { type: "text/csv" });
    /* O jsdom destes testes não tem File.text(). */
    file.text = () => Promise.resolve(CSV);
    await user.upload(document.getElementById("importFile"), file);
    await screen.findByText("ready");
  }

  it("lê o CSV, envia as linhas para importar e mostra o resultado", async () => {
    const user = userEvent.setup();
    const onImported = vi.fn();
    routes["POST /api/users/import"] = () =>
      respond({ created: 2, updated: 0, skipped: 0, failed: 0, totalReceived: 2 });

    render(<ImportUsersModal isOpen orgId="org_1" onClose={vi.fn()} onImported={onImported} />);
    await chooseCsv(user);

    fireEvent.click(screen.getByRole("button", { name: "submit" }));
    await waitFor(() => expect(onImported).toHaveBeenCalled());
    expect(screen.getByText("resultSection")).toBeInTheDocument();

    const call = mocks.fetch.mock.calls.find(([url]) => url === "/api/users/import");
    expect(call[1].method).toBe("POST");
    expect(call[1].headers).toEqual({ "Content-Type": "application/json" });
    const body = JSON.parse(call[1].body);
    expect(body.organizationId).toBe("org_1");
    expect(body.users.map((u) => [u.name, u.email, u.assistantId])).toEqual([
      ["Ana", "ana@example.com", null],
      ["Rui", "rui@example.com", null],
    ]);
  });

  it("um erro do servidor aparece na caixa de erro", async () => {
    const user = userEvent.setup();
    routes["POST /api/users/import"] = () => respond({ error: "Ficheiro grande demais" }, false);

    render(<ImportUsersModal isOpen orgId="org_1" onClose={vi.fn()} />);
    await chooseCsv(user);
    fireEvent.click(screen.getByRole("button", { name: "submit" }));

    expect(await screen.findByText("Ficheiro grande demais")).toBeInTheDocument();
  });

  it("com a Demo terminada mostra o aviso de ativar o plano em vez do erro", async () => {
    const user = userEvent.setup();
    routes["POST /api/users/import"] = () =>
      respond({ code: "PLAN_EXPIRED", error: "expired" }, false);

    render(<ImportUsersModal isOpen orgId="org_1" onClose={vi.fn()} />);
    await chooseCsv(user);
    fireEvent.click(screen.getByRole("button", { name: "submit" }));

    await waitFor(() => expect(mocks.confirm).toHaveBeenCalled());
    expect(screen.queryByText("expired")).not.toBeInTheDocument();
  });
});
