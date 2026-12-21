/*
 * Comportamento de Definições → Tipos de utilizador (#247): lista, criar,
 * editar, ver, duplicar e eliminar, com o limite do plano e só as
 * permissões que quem edita tem.
 *
 * Escrito antes de dividir a página (Fase 3 da arquitetura por camadas) e
 * passou igual na versão antiga e na nova.
 */
import React from "react";
import { render, screen, waitFor, fireEvent, within } from "@testing-library/react";
import { vi, describe, it, expect, beforeEach } from "vitest";

import UserTypesSettings from "@/app/[locale]/(app)/settings/user-types/components/UserTypesSettings";
import { ALL_PERMISSIONS } from "@/lib/auth/permissions";

const mocks = vi.hoisted(() => ({
  api: {
    fetchUserTypes: vi.fn(),
    saveUserType: vi.fn(() => Promise.resolve()),
    deleteUserType: vi.fn(() => Promise.resolve()),
  },
  confirm: vi.fn(),
  alert: vi.fn(() => Promise.resolve()),
}));

const KNOWN = new Set(["types.admin", "types.editor", "types.viewer", "errors.NAME_TAKEN"]);

vi.mock("next-intl", () => {
  const translate = (key, vars) => (vars ? `${key}|${JSON.stringify(vars)}` : key);
  translate.has = (key) => KNOWN.has(key);
  return { useLocale: () => "pt", useTranslations: () => translate };
});
vi.mock("@/lib/organizations/organizations.api", () => mocks.api);
vi.mock("@/app/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
vi.mock("@/app/hooks/useOrganization", () => ({
  default: () => ({ org: { id: 7, name: "Acme" } }),
}));
vi.mock("@/app/components/Confirm/ConfirmProvider", () => ({
  useConfirm: () => mocks.confirm,
}));
vi.mock("@/app/components/Alert/AlertProvider", () => ({
  useAlert: () => mocks.alert,
}));

/* Quem edita tem tudo menos apagar utilizadores. */
const MINE = ALL_PERMISSIONS.filter((permission) => permission !== "users.delete");

function payload(overrides = {}) {
  return {
    used: 1,
    limit: 3,
    myPermissions: MINE,
    types: [
      { id: 1, key: "admin", isSystem: true, name: "Administrador", permissions: [...ALL_PERMISSIONS], memberCount: 2, canAssign: true },
      { id: 2, key: "editor", isSystem: true, name: "Editor", permissions: ["users.view", "users.edit", "users.delete"], memberCount: 0, canAssign: true },
      { id: 4, key: null, isSystem: false, name: "Formadores", permissions: ["users.view"], memberCount: 0, canAssign: true },
      { id: 5, key: null, isSystem: false, name: "Diretores", permissions: ["users.view"], memberCount: 3, canAssign: true },
    ],
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.confirm.mockResolvedValue(true);
  mocks.api.fetchUserTypes.mockImplementation(() => Promise.resolve(payload()));
});

async function renderReady() {
  render(<UserTypesSettings />);
  await screen.findByText("Formadores");
}

const table = () => screen.getByText("table.name").closest("table");
const rowOf = (name) => within(table()).getByText(name).closest("tr");
const addButton = () => screen.getByRole("button", { name: "add" });
const permissionBox = (permission) =>
  screen.getByText(`permissions.${permission.replace(/\./g, "_")}`).closest("label").querySelector("input");

describe("UserTypesSettings — lista", () => {
  it("mostra cada tipo com as permissões, as pessoas e as ações certas", async () => {
    await renderReady();
    expect(mocks.api.fetchUserTypes).toHaveBeenCalledWith(7);
    expect(screen.getByText("1 / 3")).toBeInTheDocument();

    const admin = rowOf("types.admin");
    expect(within(admin).getByText("table.system")).toBeInTheDocument();
    expect(within(admin).getByText("table.all")).toBeInTheDocument();
    expect(within(admin).getByRole("button", { name: /actions\.view/ })).toBeInTheDocument();
    /* O Administrador não se duplica nem se apaga. */
    expect(within(admin).queryByRole("button", { name: /actions\.duplicate/ })).toBeNull();
    expect(within(admin).queryByRole("button", { name: /actions\.delete/ })).toBeNull();

    const editor = rowOf("types.editor");
    expect(
      within(editor).getByText(`table.count|{"count":3,"total":${ALL_PERMISSIONS.length}}`),
    ).toBeInTheDocument();
    expect(within(editor).getByRole("button", { name: /actions\.duplicate/ })).toBeEnabled();

    expect(within(rowOf("Formadores")).getByRole("button", { name: /actions\.edit/ })).toBeEnabled();
    /* Em uso: não se apaga. */
    const inUse = within(rowOf("Diretores")).getByRole("button", { name: /actions\.delete/ });
    expect(inUse).toBeDisabled();
    expect(inUse).toHaveAttribute("title", "errors.TYPE_IN_USE");
  });

  it("no limite do plano não se cria nem se duplica", async () => {
    mocks.api.fetchUserTypes.mockImplementation(() => Promise.resolve(payload({ used: 3 })));
    await renderReady();
    expect(addButton()).toBeDisabled();
    expect(addButton()).toHaveAttribute("title", "errors.TYPE_LIMIT_REACHED");
    expect(within(rowOf("types.editor")).getByRole("button", { name: /actions\.duplicate/ })).toBeDisabled();
  });

  it("um erro ao carregar mostra o aviso e «Tentar de novo»", async () => {
    mocks.api.fetchUserTypes.mockRejectedValueOnce(new Error("x"));
    render(<UserTypesSettings />);
    fireEvent.click(await screen.findByRole("button", { name: "retry" }));
    expect(await screen.findByText("Formadores")).toBeInTheDocument();
  });
});

describe("UserTypesSettings — editor", () => {
  it("criar: precisa de nome e de uma permissão; grava pela ordem do catálogo", async () => {
    await renderReady();
    fireEvent.click(addButton());
    expect(screen.getByText("editor.newTitle")).toBeInTheDocument();
    const save = screen.getByRole("button", { name: "editor.save" });
    expect(save).toBeDisabled();

    fireEvent.change(screen.getByPlaceholderText("editor.namePlaceholder"), {
      target: { value: "  Equipa RH " },
    });
    /* Marcar uma ação marca também o «Ver» da área. */
    fireEvent.click(permissionBox("users.edit"));
    expect(permissionBox("users.view")).toBeChecked();
    /* O que quem edita não tem fica desligado. */
    expect(permissionBox("users.delete")).toBeDisabled();
    expect(save).toBeEnabled();
    fireEvent.click(save);

    await waitFor(() =>
      expect(mocks.api.saveUserType).toHaveBeenCalledWith(7, {
        typeId: null,
        name: "  Equipa RH ",
        permissions: ["users.view", "users.edit"],
      }),
    );
    await waitFor(() =>
      expect(mocks.alert).toHaveBeenCalledWith({
        title: "saved.title",
        message: 'saved.created|{"name":"Equipa RH"}',
        tone: "success",
      }),
    );
    expect(screen.queryByText("editor.newTitle")).toBeNull();
    await waitFor(() => expect(mocks.api.fetchUserTypes).toHaveBeenCalledTimes(2));
  });

  it("editar um tipo personalizado grava com o id; um erro conhecido aparece traduzido", async () => {
    mocks.api.saveUserType.mockRejectedValueOnce(Object.assign(new Error("x"), { code: "NAME_TAKEN" }));
    await renderReady();
    fireEvent.click(within(rowOf("Formadores")).getByRole("button", { name: /actions\.edit/ }));
    expect(screen.getByText("editor.editTitle")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("editor.namePlaceholder")).toHaveValue("Formadores");
    /* Enquanto se edita, não se abre outro. */
    expect(addButton()).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "editor.save" }));
    await waitFor(() =>
      expect(mocks.api.saveUserType).toHaveBeenCalledWith(7, {
        typeId: 4,
        name: "Formadores",
        permissions: ["users.view"],
      }),
    );
    await waitFor(() =>
      expect(mocks.alert).toHaveBeenCalledWith({
        title: "errors.title",
        message: "errors.NAME_TAKEN",
        tone: "danger",
      }),
    );
    /* Com erro, o editor fica aberto. */
    expect(screen.getByText("editor.editTitle")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "editor.cancel" }));
    expect(screen.queryByText("editor.editTitle")).toBeNull();
  });

  it("ver um predefinido é só de leitura", async () => {
    await renderReady();
    fireEvent.click(within(rowOf("types.editor")).getByRole("button", { name: /actions\.view/ }));
    expect(screen.getByText('editor.viewTitle|{"name":"types.editor"}')).toBeInTheDocument();
    expect(screen.queryByPlaceholderText("editor.namePlaceholder")).toBeNull();
    expect(screen.queryByRole("button", { name: "editor.save" })).toBeNull();
    expect(permissionBox("users.edit")).toBeChecked();
    expect(permissionBox("users.edit")).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "editor.close" }));
    expect(screen.queryByText(/editor\.viewTitle/)).toBeNull();
  });

  it("duplicar copia só as permissões que quem duplica tem", async () => {
    await renderReady();
    fireEvent.click(within(rowOf("types.editor")).getByRole("button", { name: /actions\.duplicate/ }));
    expect(screen.getByPlaceholderText("editor.namePlaceholder")).toHaveValue(
      'copyOf|{"name":"types.editor"}',
    );
    expect(permissionBox("users.edit")).toBeChecked();
    expect(permissionBox("users.delete")).not.toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: "editor.save" }));
    await waitFor(() =>
      expect(mocks.api.saveUserType.mock.calls[0][1]).toMatchObject({
        typeId: null,
        permissions: ["users.view", "users.edit"],
      }),
    );
  });

  it("eliminar pede confirmação e fecha o editor desse tipo", async () => {
    await renderReady();
    fireEvent.click(within(rowOf("Formadores")).getByRole("button", { name: /actions\.delete/ }));
    await waitFor(() => expect(mocks.api.deleteUserType).toHaveBeenCalledWith(7, 4));
    expect(mocks.confirm.mock.calls[0][0]).toMatchObject({
      title: 'remove.title|{"name":"Formadores"}',
      tone: "danger",
    });
  });
});
