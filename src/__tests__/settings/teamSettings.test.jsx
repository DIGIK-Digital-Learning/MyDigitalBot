/*
 * Comportamento de Definições → Equipa (#247): lista, convidar, mudar o
 * tipo, reenviar o convite e remover, com os limites do plano e as
 * permissões de quem está na página.
 *
 * Escrito antes de dividir a página (Fase 3 da arquitetura por camadas) e
 * passou igual na versão antiga e na nova.
 */
import React from "react";
import { render, screen, waitFor, fireEvent, within } from "@testing-library/react";
import { vi, describe, it, expect, beforeEach } from "vitest";

import TeamSettings from "@/app/[locale]/(app)/settings/team/components/TeamSettings";

const mocks = vi.hoisted(() => ({
  api: {
    fetchTeam: vi.fn(),
    inviteTeamMember: vi.fn(),
    changeTeamMemberType: vi.fn(() => Promise.resolve()),
    resendTeamInvite: vi.fn(),
    removeTeamMember: vi.fn(() => Promise.resolve()),
  },
  can: vi.fn(() => true),
  confirm: vi.fn(),
  alert: vi.fn(() => Promise.resolve()),
}));

const KNOWN = new Set([
  "types.admin",
  "types.editor",
  "types.viewer",
  "errors.EMAIL_TAKEN",
  "errors.TEAM_LIMIT_REACHED",
  "errors.USER_LIMIT_REACHED",
]);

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
vi.mock("@/app/PermissionsContext", () => ({
  default: () => ({ can: mocks.can, lock: () => null }),
}));
vi.mock("@/app/components/Confirm/ConfirmProvider", () => ({
  useConfirm: () => mocks.confirm,
}));
vi.mock("@/app/components/Alert/AlertProvider", () => ({
  useAlert: () => mocks.alert,
}));

const TYPES = [
  { id: 1, key: "admin", isSystem: true, name: "Administrador", canAssign: true },
  { id: 2, key: "editor", isSystem: true, name: "Editor", canAssign: true },
  { id: 3, key: "viewer", isSystem: true, name: "Leitor", canAssign: true },
  { id: 4, key: null, isSystem: false, name: "Formadores", canAssign: true },
  { id: 5, key: null, isSystem: false, name: "Diretores", canAssign: false },
];

function team(overrides = {}) {
  return {
    types: TYPES,
    limits: { teamMembers: 5, users: 10 },
    usage: { teamMembers: 4, users: 3 },
    members: [
      { id: "m1", email: "dono@acme.pt", typeId: 1, typeKey: "admin", isOwner: true, canManage: true, lastSignInAt: "2026-11-02T10:00:00Z" },
      { id: "m2", email: "eu@acme.pt", typeId: 1, typeKey: "admin", isYou: true, canManage: true, lastSignInAt: null },
      { id: "m3", email: "ana@acme.pt", typeId: 4, typeName: "Formadores", canManage: true, lastSignInAt: "2026-11-03T10:00:00Z" },
      { id: "m4", email: "novo@acme.pt", typeId: 3, typeKey: "viewer", pending: true, canManage: true, lastSignInAt: null },
      { id: "m5", email: "chefe@acme.pt", typeId: 5, typeName: "Diretores", canManage: false, lastSignInAt: null },
    ],
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.can.mockReturnValue(true);
  mocks.confirm.mockResolvedValue(true);
  mocks.api.fetchTeam.mockImplementation(() => Promise.resolve(team()));
  mocks.api.inviteTeamMember.mockResolvedValue({ email: "x@acme.pt", emailSent: true });
  mocks.api.resendTeamInvite.mockResolvedValue({ email: "novo@acme.pt" });
});

async function renderReady() {
  render(<TeamSettings />);
  await screen.findByText("dono@acme.pt");
}

const rowOf = (email) => screen.getByText(email).closest("tr");
const inviteButton = () => screen.getByRole("button", { name: /invite\.button/ });

describe("TeamSettings — lista", () => {
  it("mostra contadores, dono, «tu» e o tipo de cada pessoa", async () => {
    await renderReady();
    expect(mocks.api.fetchTeam).toHaveBeenCalledWith(7);
    expect(screen.getByText("4 / 5")).toBeInTheDocument();
    expect(screen.getByText("3 / 10")).toBeInTheDocument();

    expect(within(rowOf("dono@acme.pt")).getByText("owner")).toBeInTheDocument();
    expect(within(rowOf("eu@acme.pt")).getByText("you")).toBeInTheDocument();
    /* Dono, «tu» e quem tem mais poder que eu: só o texto do tipo, sem ações. */
    expect(within(rowOf("dono@acme.pt")).getByTitle("ownerLocked")).toHaveTextContent("types.admin");
    expect(within(rowOf("eu@acme.pt")).getByTitle("selfLocked")).toBeInTheDocument();
    expect(within(rowOf("chefe@acme.pt")).getByTitle("strongerLocked")).toHaveTextContent("Diretores");
    expect(within(rowOf("chefe@acme.pt")).queryByRole("group")).toBeNull();

    expect(within(rowOf("novo@acme.pt")).getByText("status.pending")).toBeInTheDocument();
    expect(within(rowOf("ana@acme.pt")).getByText("status.active")).toBeInTheDocument();
    expect(within(rowOf("eu@acme.pt")).getAllByRole("cell")[3]).toHaveTextContent("—");
  });

  it("só se podem dar os tipos que quem está na página pode dar; por omissão o Editor", async () => {
    await renderReady();
    const select = screen.getByText("invite.type").closest("label").querySelector("select");
    expect([...select.options].map((o) => o.textContent)).toEqual([
      "types.admin",
      "types.editor",
      "types.viewer",
      "Formadores",
    ]);
    await waitFor(() => expect(select).toHaveValue("2"));
  });

  it("um erro ao carregar mostra o aviso e «Tentar de novo»", async () => {
    mocks.api.fetchTeam.mockRejectedValueOnce(new Error("x"));
    render(<TeamSettings />);
    fireEvent.click(await screen.findByRole("button", { name: "retry" }));
    expect(await screen.findByText("dono@acme.pt")).toBeInTheDocument();
    expect(screen.queryByText("errors.load")).toBeNull();
  });
});

describe("TeamSettings — convidar", () => {
  it("envia o email, o tipo e a língua; avisa e volta a carregar", async () => {
    await renderReady();
    const email = screen.getByPlaceholderText("invite.emailPlaceholder");
    fireEvent.change(email, { target: { value: "x@acme.pt" } });
    fireEvent.submit(email.closest("form"));

    await waitFor(() =>
      expect(mocks.api.inviteTeamMember).toHaveBeenCalledWith(7, {
        email: "x@acme.pt",
        typeId: 2,
        locale: "pt",
      }),
    );
    await waitFor(() =>
      expect(mocks.alert).toHaveBeenCalledWith({
        title: "invite.sentTitle",
        message: 'invite.sent|{"email":"x@acme.pt"}',
        tone: "success",
      }),
    );
    expect(email).toHaveValue("");
    await waitFor(() => expect(mocks.api.fetchTeam).toHaveBeenCalledTimes(2));
  });

  it("sem email enviado diz que a pessoa foi acrescentada; um erro conhecido aparece traduzido", async () => {
    mocks.api.inviteTeamMember.mockResolvedValueOnce({ email: "x@acme.pt", emailSent: false });
    await renderReady();
    const email = screen.getByPlaceholderText("invite.emailPlaceholder");
    fireEvent.change(email, { target: { value: "x@acme.pt" } });
    fireEvent.submit(email.closest("form"));
    await waitFor(() =>
      expect(mocks.alert.mock.calls[0][0].message).toBe('invite.added|{"email":"x@acme.pt"}'),
    );

    mocks.api.inviteTeamMember.mockRejectedValueOnce(Object.assign(new Error("x"), { code: "EMAIL_TAKEN" }));
    fireEvent.change(email, { target: { value: "y@acme.pt" } });
    fireEvent.submit(email.closest("form"));
    await waitFor(() =>
      expect(mocks.alert).toHaveBeenLastCalledWith({
        title: "invite.errorTitle",
        message: "errors.EMAIL_TAKEN",
        tone: "danger",
      }),
    );

    mocks.api.inviteTeamMember.mockRejectedValueOnce(Object.assign(new Error("x"), { code: "WHAT" }));
    fireEvent.submit(email.closest("form"));
    await waitFor(() => expect(mocks.alert.mock.lastCall[0].message).toBe("errors.generic"));
  });

  it("equipa cheia ou lugares cheios desligam o convite, com a razão", async () => {
    mocks.api.fetchTeam.mockImplementation(() =>
      Promise.resolve(team({ usage: { teamMembers: 5, users: 3 } })),
    );
    await renderReady();
    expect(inviteButton()).toBeDisabled();
    expect(inviteButton()).toHaveAttribute("title", "errors.TEAM_LIMIT_REACHED");
  });

  it("lugares de colaborador cheios também desligam o convite", async () => {
    mocks.api.fetchTeam.mockImplementation(() =>
      Promise.resolve(team({ usage: { teamMembers: 1, users: 10 } })),
    );
    await renderReady();
    expect(inviteButton()).toHaveAttribute("title", "errors.USER_LIMIT_REACHED");
  });

  it("sem «Gerir equipa» fica tudo desligado", async () => {
    mocks.can.mockReturnValue(false);
    await renderReady();
    expect(screen.getByPlaceholderText("invite.emailPlaceholder")).toBeDisabled();
    expect(inviteButton()).toBeDisabled();
    expect(within(rowOf("ana@acme.pt")).getByRole("combobox")).toBeDisabled();
  });
});

describe("TeamSettings — cada pessoa", () => {
  it("mudar o tipo grava e volta a carregar", async () => {
    await renderReady();
    fireEvent.change(within(rowOf("ana@acme.pt")).getByRole("combobox"), { target: { value: "3" } });
    await waitFor(() => expect(mocks.api.changeTeamMemberType).toHaveBeenCalledWith(7, "m3", 3));
    await waitFor(() => expect(mocks.api.fetchTeam).toHaveBeenCalledTimes(2));
  });

  it("reenviar só aparece a quem ainda não entrou", async () => {
    await renderReady();
    expect(within(rowOf("ana@acme.pt")).queryByRole("button", { name: /resend\.action/ })).toBeNull();
    fireEvent.click(within(rowOf("novo@acme.pt")).getByRole("button", { name: /resend\.action/ }));
    await waitFor(() => expect(mocks.api.resendTeamInvite).toHaveBeenCalledWith(7, "m4", "pt"));
    await waitFor(() =>
      expect(mocks.alert).toHaveBeenCalledWith({
        title: "resend.sentTitle",
        message: 'resend.sent|{"email":"novo@acme.pt"}',
        tone: "success",
      }),
    );
  });

  it("remover pede confirmação; cancelar não remove; um erro aparece", async () => {
    mocks.confirm.mockResolvedValueOnce(false);
    await renderReady();
    const removeButton = () => within(rowOf("ana@acme.pt")).getByRole("button", { name: /remove\.action/ });
    fireEvent.click(removeButton());
    await waitFor(() => expect(mocks.confirm).toHaveBeenCalled());
    expect(mocks.confirm.mock.calls[0][0]).toMatchObject({
      title: 'remove.title|{"email":"ana@acme.pt"}',
      tone: "danger",
    });
    expect(mocks.api.removeTeamMember).not.toHaveBeenCalled();

    fireEvent.click(removeButton());
    await waitFor(() => expect(mocks.api.removeTeamMember).toHaveBeenCalledWith(7, "m3"));

    mocks.api.removeTeamMember.mockRejectedValueOnce(Object.assign(new Error("x"), { code: "WHAT" }));
    fireEvent.click(removeButton());
    await waitFor(() =>
      expect(mocks.alert).toHaveBeenLastCalledWith({
        title: "errors.title",
        message: "errors.generic",
        tone: "danger",
      }),
    );
  });
});
