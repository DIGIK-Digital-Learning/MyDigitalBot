/*
 * Comportamento da administração da plataforma (#208): ordem e pesquisa das
 * organizações, mudar de plano, prazo da Demo (aplicar, +7 dias, desfazer),
 * ligar WhatsApp e Teams, e editar os limites dos planos.
 *
 * Escrito antes de dividir a página (Fase 3 da arquitetura por camadas) e
 * passou igual na versão antiga e na nova.
 */
import React from "react";
import { render, screen, waitFor, fireEvent, within } from "@testing-library/react";
import { vi, describe, it, expect, beforeEach } from "vitest";

import AdminPage from "@/app/[locale]/(app)/platform-admin/page";

const mocks = vi.hoisted(() => ({
  api: {
    fetchAdminOverview: vi.fn(),
    changeOrganizationPlan: vi.fn(() => Promise.resolve()),
    extendOrganizationPlan: vi.fn(() => Promise.resolve()),
    setOrganizationPlanEnd: vi.fn(() => Promise.resolve()),
    updatePlanLimits: vi.fn(() => Promise.resolve()),
    updateOrganizationLimits: vi.fn(() => Promise.resolve()),
    createOffer: vi.fn(() => Promise.resolve()),
    changeOffer: vi.fn(() => Promise.resolve()),
    fetchOfferHistory: vi.fn(() => Promise.resolve({ items: [] })),
    announceAdminPlanChanged: vi.fn(),
    connectOrganizationWhatsapp: vi.fn(() => Promise.resolve()),
    connectOrganizationTeams: vi.fn(() => Promise.resolve()),
  },
  confirm: vi.fn(),
  alert: vi.fn(() => Promise.resolve()),
}));

/* Com os valores no texto, para distinguir as linhas; `has` para os erros conhecidos. */
vi.mock("next-intl", () => {
  const translate = (key, vars) => (vars ? `${key}|${JSON.stringify(vars)}` : key);
  translate.has = (key) => key === "Admin.organizations.whatsappErrors.CHANNEL_TAKEN";
  return {
    useLocale: () => "pt",
    useTranslations: () => translate,
  };
});

vi.mock("@/lib/admin/admin.api", () => mocks.api);
vi.mock("@/app/components/Confirm/ConfirmProvider", () => ({
  useConfirm: () => mocks.confirm,
}));
vi.mock("@/app/components/Alert/AlertProvider", () => ({
  useAlert: () => mocks.alert,
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...rest }) => <a {...rest}>{children}</a>,
}));
vi.mock("@/app/[locale]/(app)/platform-admin/components/PlanPricesSection", () => ({
  default: () => <section data-testid="plan-prices" />,
}));

const DAY = 24 * 60 * 60 * 1000;
const lisbon = (value) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Lisbon",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(value));

const LIMITS = {
  users: 10,
  teamMembers: 3,
  customUserTypes: 1,
  assistants: 2,
  assistantInstructionChars: 1000,
  filesPerAssistant: 5,
  automations: 4,
  scheduledMessages: 6,
  trackedLinks: 7,
  dailyMessagesPerChannel: 20,
  collaboratorWeeklyMessages: 100,
  messageChars: 500,
  filesPerMessage: 1,
  fileSizeMb: 5,
  chainMessages: 3,
};

function usage(overrides = {}) {
  return {
    users: 3,
    teamMembers: 1,
    customUserTypes: 0,
    assistants: 1,
    automations: 0,
    scheduledMessages: 2,
    trackedLinks: 0,
    dailySends: { whatsapp: 4, teams: 0 },
    ...overrides,
  };
}

const FREE = { id: 1, name: "Free", orgCount: 3, durationDays: null, limits: LIMITS };
const DEMO = { id: 2, name: "Demo", orgCount: 1, durationDays: 14, limits: { ...LIMITS, users: 5 } };
const INTERNAL = { id: 3, name: "Interno", orgCount: 1, durationDays: null, limits: {} };

let alphaEnds;

function overview() {
  alphaEnds = new Date(Date.now() + 5 * DAY).toISOString();
  const org = (id, name, extra = {}) => ({
    id,
    name,
    ownerEmail: `${name.toLowerCase()}@example.com`,
    plan: { id: 1, name: "Free" },
    limits: LIMITS,
    usage: usage(),
    overLimits: [],
    ...extra,
  });

  return {
    adminOrgId: 99,
    plans: [FREE, DEMO, INTERNAL],
    organizations: [
      org(10, "Zeta"),
      org(11, "Alpha", {
        plan: { id: 2, name: "Demo" },
        expiresAt: alphaEnds,
        daysLeft: 5,
      }),
      org(12, "Beta", {
        plan: { id: 2, name: "Demo" },
        expired: true,
        expiresAt: new Date(Date.now() - DAY).toISOString(),
        daysLeft: 0,
      }),
      org(13, "Gamma", { whatsappConnected: false, teamsConnected: false }),
      org(14, "Delta", { overLimits: ["users"] }),
      org(99, "DIGIK", {
        isPlatformOrg: true,
        plan: { id: 3, name: "Interno" },
        limits: {},
        usage: usage({ users: 8 }),
      }),
    ],
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.api.fetchAdminOverview.mockImplementation(() => Promise.resolve(overview()));
  mocks.confirm.mockResolvedValue(true);
});

async function renderReady() {
  render(<AdminPage />);
  await screen.findByText("Admin.organizations.title");
}

function orgRows() {
  return within(screen.getByRole("list", { name: "Admin.organizations.title" })).getAllByRole("listitem");
}

function rowOf(name) {
  return orgRows().find((row) => within(row).queryByText(name, { selector: "strong" }));
}

it("tem a entrada para «Serviços e custos» (#362)", async () => {
  render(<AdminPage />);
  expect(await screen.findByRole("link", { name: /Admin\.services\.title/ })).toHaveAttribute(
    "href",
    "/platform-admin/services",
  );
});

describe("AdminPage — Teams sem Tenant ID (#344)", () => {
  async function renderWith(extra) {
    const data = overview();
    data.organizations = [{ ...data.organizations[0], teamsConnected: false, ...extra }];
    mocks.api.fetchAdminOverview.mockResolvedValue(data);
    await renderReady();
    return rowOf("Zeta");
  }

  it("por ligar e sem Tenant ID: o botão fica desativado", async () => {
    const row = await renderWith({ teamsDisabled: true, teamsTenantMissing: true });
    expect(within(row).getByText("Admin.organizations.teamsTenantMissing")).toBeInTheDocument();
    expect(
      within(row).getByRole("button", { name: "Admin.organizations.teamsConnect" }),
    ).toBeDisabled();
  });

  it("já ativo e sem Tenant ID: só o aviso, sem botão", async () => {
    const row = await renderWith({ teamsDisabled: false, teamsTenantMissing: true });
    expect(within(row).getByText("Admin.organizations.teamsTenantMissing")).toBeInTheDocument();
    expect(
      within(row).queryByRole("button", { name: "Admin.organizations.teamsConnect" }),
    ).toBeNull();
  });

  it("com Tenant ID e por ligar: pode ligar-se", async () => {
    const row = await renderWith({ teamsDisabled: true, teamsTenantMissing: false });
    expect(within(row).getByText("Admin.organizations.teamsPending")).toBeInTheDocument();
    expect(
      within(row).getByRole("button", { name: "Admin.organizations.teamsConnect" }),
    ).toBeEnabled();
  });
});

describe("AdminPage — estados", () => {
  it("mostra o skeleton e depois a página", async () => {
    render(<AdminPage />);
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(await screen.findByText("Admin.organizations.title")).toBeInTheDocument();
    expect(screen.getByTestId("plan-prices")).toBeInTheDocument();
  });

  it("403 mostra «sem acesso»", async () => {
    mocks.api.fetchAdminOverview.mockRejectedValue(Object.assign(new Error("x"), { status: 403 }));
    render(<AdminPage />);
    expect(await screen.findByText("Admin.forbidden")).toBeInTheDocument();
  });

  it("outro erro mostra «falhou» e «Tentar de novo» volta a pedir", async () => {
    mocks.api.fetchAdminOverview.mockRejectedValueOnce(new Error("x"));
    render(<AdminPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Admin.retry" }));
    expect(await screen.findByText("Admin.organizations.title")).toBeInTheDocument();
    expect(mocks.api.fetchAdminOverview).toHaveBeenCalledTimes(2);
  });
});

describe("AdminPage — lista das organizações", () => {
  it("põe primeiro o que pede atenção e depois por nome", async () => {
    await renderReady();
    const names = orgRows().map((row) => row.querySelector("strong").textContent);
    expect(names).toEqual(["Beta", "Gamma", "Alpha", "Delta", "DIGIK", "Zeta"]);
    expect(rowOf("Delta").className).toMatch(/orgAttention/);
    expect(rowOf("Beta").className).toMatch(/orgAttention/);
    expect(rowOf("Zeta").className).not.toMatch(/orgAttention/);
  });

  it("pesquisa pelo nome ou pelo email do dono", async () => {
    await renderReady();
    const search = screen.getByLabelText("Admin.organizations.search");

    fireEvent.change(search, { target: { value: "zeta@" } });
    expect(orgRows()).toHaveLength(1);
    fireEvent.change(search, { target: { value: "ALP" } });
    expect(orgRows().map((r) => r.querySelector("strong").textContent)).toEqual(["Alpha"]);
  });

  it("mostra o uso com o limite e, sem limite, só o número", async () => {
    await renderReady();
    expect(within(rowOf("Zeta")).getByText("3 / 10")).toBeInTheDocument();
    expect(within(rowOf("Zeta")).getByText("4 / 20")).toBeInTheDocument();
    expect(within(rowOf("DIGIK")).getByText("8")).toBeInTheDocument();
  });

  it("o plano Interno só aparece às organizações da DIGIK", async () => {
    await renderReady();
    const options = (name) =>
      [...within(rowOf(name)).getByRole("combobox").options].map((o) => o.textContent);
    expect(options("Zeta")).toEqual(["Free", "Demo"]);
    expect(options("DIGIK")).toEqual(["Free", "Demo", "Interno"]);
  });
});

describe("AdminPage — mudar de plano", () => {
  it("confirma e muda o plano de outra organização", async () => {
    await renderReady();
    fireEvent.change(within(rowOf("Zeta")).getByRole("combobox"), { target: { value: "2" } });

    await waitFor(() => expect(mocks.api.changeOrganizationPlan).toHaveBeenCalledWith(10, 2));
    expect(mocks.confirm.mock.calls[0][0].message).toContain("Admin.organizations.confirmMessage");
    expect(mocks.api.announceAdminPlanChanged).not.toHaveBeenCalled();
    await waitFor(() => expect(mocks.api.fetchAdminOverview).toHaveBeenCalledTimes(2));
  });

  it("na própria organização avisa a app («experimentar como»)", async () => {
    await renderReady();
    const trySelect = screen.getByText("Admin.try.label").closest("label").querySelector("select");
    fireEvent.change(trySelect, { target: { value: "1" } });

    await waitFor(() => expect(mocks.api.changeOrganizationPlan).toHaveBeenCalledWith(99, 1));
    expect(mocks.confirm.mock.calls[0][0].message).toContain("Admin.organizations.confirmOwn");
    expect(mocks.api.announceAdminPlanChanged).toHaveBeenCalled();
  });

  it("cancelar não muda nada; um erro aparece no aviso", async () => {
    mocks.confirm.mockResolvedValueOnce(false);
    await renderReady();
    fireEvent.change(within(rowOf("Zeta")).getByRole("combobox"), { target: { value: "2" } });
    await waitFor(() => expect(mocks.confirm).toHaveBeenCalled());
    expect(mocks.api.changeOrganizationPlan).not.toHaveBeenCalled();

    mocks.api.changeOrganizationPlan.mockRejectedValueOnce(new Error("Recusado"));
    fireEvent.change(within(rowOf("Zeta")).getByRole("combobox"), { target: { value: "2" } });
    await waitFor(() =>
      expect(mocks.alert).toHaveBeenCalledWith({
        title: "Common.error",
        message: "Recusado",
        tone: "danger",
      }),
    );
  });
});

describe("AdminPage — prazo da Demo", () => {
  it("aplicar uma data nova, e desfazer volta à anterior", async () => {
    await renderReady();
    const row = rowOf("Alpha");
    const dateInput = row.querySelector('input[type="date"]');
    expect(dateInput.value).toBe(lisbon(alphaEnds));
    expect(within(row).queryByRole("button", { name: "Admin.organizations.apply" })).toBeNull();

    const newDate = lisbon(Date.now() + 10 * DAY);
    fireEvent.change(dateInput, { target: { value: newDate } });
    fireEvent.click(within(row).getByRole("button", { name: "Admin.organizations.apply" }));

    await waitFor(() =>
      expect(mocks.api.setOrganizationPlanEnd).toHaveBeenCalledWith(11, newDate),
    );
    const [year, month, day] = newDate.split("-");
    expect(mocks.confirm.mock.calls[0][0].message).toContain(`"date":"${day}/${month}/${year}"`);

    const undo = await within(rowOf("Alpha")).findByRole("button", {
      name: "Admin.organizations.undo",
    });
    fireEvent.click(undo);
    await waitFor(() =>
      expect(mocks.api.setOrganizationPlanEnd).toHaveBeenLastCalledWith(11, lisbon(alphaEnds)),
    );
    await waitFor(() =>
      expect(
        within(rowOf("Alpha")).queryByRole("button", { name: "Admin.organizations.undo" }),
      ).toBeNull(),
    );
  });

  it("+7 dias pede confirmação e permite desfazer", async () => {
    await renderReady();
    fireEvent.click(
      within(rowOf("Alpha")).getByRole("button", { name: "Admin.organizations.extendShort" }),
    );

    await waitFor(() => expect(mocks.api.extendOrganizationPlan).toHaveBeenCalledWith(11, 7));
    expect(
      await within(rowOf("Alpha")).findByRole("button", { name: "Admin.organizations.undo" }),
    ).toBeInTheDocument();
  });

  it("desfazer um prazo que já passou volta a hoje", async () => {
    await renderReady();
    fireEvent.click(
      within(rowOf("Beta")).getByRole("button", { name: "Admin.organizations.extendShort" }),
    );
    fireEvent.click(
      await within(rowOf("Beta")).findByRole("button", { name: "Admin.organizations.undo" }),
    );
    await waitFor(() =>
      expect(mocks.api.setOrganizationPlanEnd).toHaveBeenCalledWith(12, lisbon(Date.now())),
    );
  });
});

describe("AdminPage — canais", () => {
  it("ligar o WhatsApp envia o canal e a WABA", async () => {
    await renderReady();
    const row = rowOf("Gamma");
    fireEvent.click(within(row).getByRole("button", { name: "Admin.organizations.whatsappConnect" }));

    const save = within(rowOf("Gamma")).getByRole("button", { name: "Admin.organizations.whatsappSave" });
    expect(save).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Admin.organizations.whatsappChannel"), {
      target: { value: "chan-1" },
    });
    fireEvent.change(screen.getByLabelText("Admin.organizations.whatsappWaba"), {
      target: { value: "123" },
    });
    fireEvent.click(save);

    await waitFor(() =>
      expect(mocks.api.connectOrganizationWhatsapp).toHaveBeenCalledWith(13, {
        channelId: "chan-1",
        wabaId: "123",
      }),
    );
    await waitFor(() =>
      expect(screen.queryByLabelText("Admin.organizations.whatsappChannel")).toBeNull(),
    );
  });

  it("um erro conhecido do WhatsApp mostra o texto traduzido", async () => {
    mocks.api.connectOrganizationWhatsapp.mockRejectedValueOnce(
      Object.assign(new Error("raw"), { code: "CHANNEL_TAKEN" }),
    );
    await renderReady();
    fireEvent.click(
      within(rowOf("Gamma")).getByRole("button", { name: "Admin.organizations.whatsappConnect" }),
    );
    fireEvent.change(screen.getByLabelText("Admin.organizations.whatsappChannel"), {
      target: { value: "chan-1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Admin.organizations.whatsappSave" }));

    await waitFor(() =>
      expect(mocks.alert).toHaveBeenCalledWith({
        title: "Common.error",
        message: "Admin.organizations.whatsappErrors.CHANNEL_TAKEN",
        tone: "danger",
      }),
    );
  });

  it("ligar o Teams pede confirmação", async () => {
    await renderReady();
    fireEvent.click(
      within(rowOf("Gamma")).getByRole("button", { name: "Admin.organizations.teamsConnect" }),
    );
    await waitFor(() => expect(mocks.api.connectOrganizationTeams).toHaveBeenCalledWith(13));
  });
});

describe("AdminPage — limites dos planos", () => {
  it("só aceita dígitos, vazio = sem limite, e grava depois de confirmar", async () => {
    await renderReady();
    const users = screen.getByLabelText("Free: Admin.limits.users");
    expect(users).toHaveValue("10");
    fireEvent.change(users, { target: { value: "2a5" } });
    expect(users).toHaveValue("25");
    fireEvent.change(screen.getByLabelText("Free: Admin.limits.trackedLinks"), {
      target: { value: "" },
    });

    const saveButtons = screen.getAllByRole("button", { name: "Admin.plans.save" });
    fireEvent.click(saveButtons[0]);

    await waitFor(() => expect(mocks.api.updatePlanLimits).toHaveBeenCalled());
    const [planId, body] = mocks.api.updatePlanLimits.mock.calls[0];
    expect(planId).toBe(1);
    expect(body).toEqual({
      limits: { ...LIMITS, users: 25, trackedLinks: null },
      durationDays: null,
    });
  });

  it("o Interno não se edita", async () => {
    await renderReady();
    expect(screen.getByLabelText("Interno: Admin.limits.users")).toBeDisabled();
    expect(screen.getByText("Admin.plans.locked")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Admin.plans.save" })).toHaveLength(2);
  });
});

describe("AdminPage — limites próprios de uma organização (#331)", () => {
  const NONE = {
    users: null,
    teamMembers: null,
    assistants: null,
    automations: null,
    dailyMessagesPerChannel: null,
    collaboratorWeeklyMessages: null,
  };
  const openPanel = (name) => {
    fireEvent.click(within(rowOf(name)).getByRole("button", { name: /Admin\.ownLimits\.openFor/ }));
    return screen.getByRole("form");
  };
  const field = (panel, name) =>
    within(panel).getAllByRole("textbox").find((input) =>
      input.getAttribute("aria-label").includes(`Admin.limits.${name}`),
    );
  const withOwn = (ownLimits) =>
    mocks.api.fetchAdminOverview.mockImplementation(async () => {
      const data = overview();
      data.organizations[0].ownLimits = { ...NONE, ...ownLimits };
      return data;
    });

  it("grava só para esse cliente, com os campos vazios iguais ao plano", async () => {
    await renderReady();
    const panel = openPanel("Zeta");
    fireEvent.change(field(panel, "assistants"), { target: { value: "4x0" } });
    fireEvent.change(field(panel, "automations"), { target: { value: "0" } });
    expect(field(panel, "assistants")).toHaveValue("40");
    expect(field(panel, "automations")).toHaveValue("");

    fireEvent.submit(panel);
    await waitFor(() =>
      expect(mocks.api.updateOrganizationLimits).toHaveBeenCalledWith(10, { ...NONE, assistants: 40 }),
    );
    expect(mocks.confirm.mock.calls[0][0].message).toContain("confirmMessage");
    await waitFor(() => expect(screen.queryByRole("form")).toBeNull());
    expect(mocks.api.fetchAdminOverview).toHaveBeenCalledTimes(2);
  });

  it("avisa quando o limite fica abaixo do que já usa", async () => {
    await renderReady();
    const panel = openPanel("Zeta");
    fireEvent.change(field(panel, "users"), { target: { value: "2" } });
    expect(within(panel).getByText(/Admin\.ownLimits\.belowUsage/)).toBeInTheDocument();

    fireEvent.submit(panel);
    await waitFor(() => expect(mocks.confirm).toHaveBeenCalled());
    expect(mocks.confirm.mock.calls[0][0].message).toContain("confirmBelow");
  });

  it("cancelar a confirmação não grava e deixa o painel aberto", async () => {
    mocks.confirm.mockResolvedValue(false);
    await renderReady();
    const panel = openPanel("Zeta");
    fireEvent.submit(panel);
    await waitFor(() => expect(mocks.confirm).toHaveBeenCalled());
    expect(mocks.api.updateOrganizationLimits).not.toHaveBeenCalled();
    expect(screen.getByRole("form")).toBeInTheDocument();
  });

  it("mostra a etiqueta e permite voltar aos limites do plano", async () => {
    withOwn({ assistants: 40 });
    await renderReady();
    expect(within(rowOf("Zeta")).getByText("Admin.ownLimits.badge")).toBeInTheDocument();
    expect(within(rowOf("Alpha")).queryByText("Admin.ownLimits.badge")).toBeNull();

    const panel = openPanel("Zeta");
    expect(field(panel, "assistants")).toHaveValue("40");
    fireEvent.click(within(panel).getByRole("button", { name: "Admin.ownLimits.reset" }));
    await waitFor(() =>
      expect(mocks.api.updateOrganizationLimits).toHaveBeenCalledWith(10, NONE),
    );
  });

  it("ao mudar de plano, avisa que os limites próprios ficam", async () => {
    withOwn({ assistants: 40 });
    await renderReady();
    fireEvent.change(within(rowOf("Zeta")).getByRole("combobox"), { target: { value: "2" } });
    await waitFor(() => expect(mocks.confirm).toHaveBeenCalled());
    expect(mocks.confirm.mock.calls[0][0].message).toContain("Admin.ownLimits.keptOnPlanChange");
  });
});

describe("AdminPage — proposta à medida (#332)", () => {
  const openOffer = (name) => {
    fireEvent.click(within(rowOf(name)).getByRole("button", { name: /Admin\.offer\.openFor/ }));
    return screen.getByRole("form");
  };
  const withOffer = (offer) =>
    mocks.api.fetchAdminOverview.mockImplementation(async () => {
      const data = overview();
      data.organizations[0].offer = {
        id: 7,
        planId: 1,
        name: "À medida",
        amountCents: 45050,
        limits: { users: 50 },
        expiresAt: "2027-01-27T10:00:00Z",
        ...offer,
      };
      return data;
    });

  it("com os emails ligados envia ao cliente e avisa se o email falhar (#333)", async () => {
    withOffer({ status: "draft" });
    const withoutEmails = mocks.api.fetchAdminOverview.getMockImplementation();
    mocks.api.fetchAdminOverview.mockImplementation(async () => ({
      ...(await withoutEmails()),
      offerEmails: true,
    }));
    mocks.api.changeOffer.mockResolvedValue({ email: "failed" });
    await renderReady();
    const panel = openOffer("Zeta");
    expect(within(panel).queryByRole("button", { name: "Admin.offer.send" })).toBeNull();
    fireEvent.click(within(panel).getByRole("button", { name: "Admin.offer.sendEmail" }));
    await waitFor(() =>
      expect(mocks.alert).toHaveBeenCalledWith(
        expect.objectContaining({ message: "Admin.offer.emailFailedMessage" }),
      ),
    );
  });

  it("uma aceite pelo cliente já não se renova, mas cancela-se", async () => {
    withOffer({ status: "accepted", acceptedAt: "2026-12-28T10:00:00Z" });
    await renderReady();
    const panel = openOffer("Zeta");
    expect(within(panel).getByText(/acceptedHint/)).toBeInTheDocument();
    expect(within(panel).queryByRole("button", { name: "Admin.offer.renew" })).toBeNull();
    expect(within(panel).getByRole("button", { name: "Admin.offer.cancel" })).toBeEnabled();
  });

  it("guarda um rascunho com os limites e o preço", async () => {
    await renderReady();
    const panel = openOffer("Zeta");
    const save = within(panel).getByRole("button", { name: "Admin.offer.save" });
    expect(save).toBeDisabled();
    expect([...within(panel).getByRole("combobox").options].map((o) => o.text)).toEqual(["Free"]);

    fireEvent.change(within(panel).getByLabelText("Admin.offer.name"), {
      target: { value: "À medida" },
    });
    fireEvent.change(within(panel).getByLabelText("Admin.offer.price"), {
      target: { value: "10" },
    });
    fireEvent.change(within(panel).getByLabelText(/^Admin\.limits\.users/), {
      target: { value: "50" },
    });
    expect(within(panel).getByRole("status")).toHaveTextContent("Admin.offer.verdict.loss");

    fireEvent.submit(panel);
    await waitFor(() => expect(mocks.api.createOffer).toHaveBeenCalled());
    const [orgId, body] = mocks.api.createOffer.mock.calls[0];
    expect(orgId).toBe(10);
    expect(body).toMatchObject({ name: "À medida", planId: 1, amount: "10" });
    expect(body.limits).toMatchObject({ users: 50, assistants: null });
  });

  it("ao enviar, grava antes o que está nos campos", async () => {
    withOffer({ status: "draft" });
    await renderReady();
    const panel = openOffer("Zeta");
    fireEvent.change(within(panel).getByLabelText("Admin.offer.price"), {
      target: { value: "500" },
    });
    fireEvent.click(within(panel).getByRole("button", { name: "Admin.offer.send" }));
    await waitFor(() => expect(mocks.api.changeOffer).toHaveBeenCalledTimes(2));
    expect(mocks.api.changeOffer.mock.calls[0]).toMatchObject([7, "edit", { amount: "500" }]);
    expect(mocks.api.changeOffer.mock.calls[1]).toEqual([7, "send"]);
  });

  it("depois de enviada não se edita: só renovar ou cancelar", async () => {
    withOffer({ status: "expired" });
    await renderReady();
    expect(within(rowOf("Zeta")).getByText("Admin.offer.status.expired")).toBeInTheDocument();
    const panel = openOffer("Zeta");
    expect(within(panel).queryByRole("textbox")).toBeNull();
    expect(within(panel).queryByRole("button", { name: "Admin.offer.save" })).toBeNull();
    fireEvent.click(within(panel).getByRole("button", { name: "Admin.offer.renew" }));
    await waitFor(() => expect(mocks.api.changeOffer).toHaveBeenCalledWith(7, "renew"));
  });

  it("sem confirmar não cancela", async () => {
    mocks.confirm.mockResolvedValue(false);
    withOffer({ status: "sent" });
    await renderReady();
    fireEvent.click(
      within(openOffer("Zeta")).getByRole("button", { name: "Admin.offer.cancel" }),
    );
    await waitFor(() => expect(mocks.confirm).toHaveBeenCalled());
    expect(mocks.api.changeOffer).not.toHaveBeenCalled();
  });
});

describe("AdminPage — histórico de propostas (#358)", () => {
  const T = "Admin.offer.history";
  const open = (name) =>
    fireEvent.click(within(rowOf(name)).getByRole("button", { name: /Admin\.offer\.openFor/ }));
  const history = () => screen.getByRole("region", { name: `${T}.title` });

  it("só pede o histórico quando se abre a proposta, e só dessa organização", async () => {
    await renderReady();
    expect(mocks.api.fetchOfferHistory).not.toHaveBeenCalled();
    open("Zeta");
    expect(await within(history()).findByText(`${T}.empty`)).toBeInTheDocument();
    expect(mocks.api.fetchOfferHistory.mock.calls).toEqual([[10]]);
  });

  it("mostra todas, com preço, limites combinados, estado e datas, sem nada para mudar", async () => {
    mocks.api.fetchOfferHistory.mockResolvedValueOnce({
      items: [
        {
          id: 8,
          planId: 1,
          name: "Segunda",
          amountCents: 45050,
          limits: { users: 50, assistants: null },
          status: "sent",
          createdAt: "2026-12-20T10:00:00Z",
          sentAt: "2026-12-21T10:00:00Z",
          expiresAt: "2027-01-20T10:00:00Z",
        },
        {
          id: 7,
          planId: 77,
          name: "Primeira",
          amountCents: 30000,
          limits: {},
          status: "canceled",
          createdAt: "2026-11-01T10:00:00Z",
          acceptedAt: "2026-11-05T10:00:00Z",
          canceledAt: "2026-11-09T10:00:00Z",
        },
      ],
    });
    await renderReady();
    open("Zeta");
    const second = await within(history()).findByRole("row", { name: /Segunda/ });
    expect(second).toHaveTextContent(/450,50/);
    expect(second).toHaveTextContent("Admin.limits.users: 50");
    expect(second).not.toHaveTextContent("Admin.limits.assistants");
    expect(second).toHaveTextContent(`${T}.status.sent`);
    expect(second).toHaveTextContent(`${T}.dates.expiresAt|{"date":"20/01/2027"}`);

    const first = within(history()).getByRole("row", { name: /Primeira/ });
    expect(first).toHaveTextContent(`${T}.samePlan`);
    expect(first).toHaveTextContent(`${T}.status.acceptedCanceled`);
    expect(first).toHaveTextContent(`${T}.dates.canceledAt|{"date":"09/11/2026"}`);
    expect(first).not.toHaveTextContent(`${T}.dates.sentAt`);
    expect(within(history()).queryByRole("button")).toBeNull();
    expect(within(history()).queryByRole("textbox")).toBeNull();
  });

  it("se falhar, avisa e deixa tentar outra vez", async () => {
    mocks.api.fetchOfferHistory.mockRejectedValueOnce(new Error("x"));
    await renderReady();
    open("Zeta");
    fireEvent.click(await within(history()).findByRole("button", { name: `${T}.retry` }));
    expect(await within(history()).findByText(`${T}.empty`)).toBeInTheDocument();
    expect(mocks.api.fetchOfferHistory).toHaveBeenCalledTimes(2);
  });

  it("depois de guardar uma proposta, volta a pedir o histórico", async () => {
    await renderReady();
    open("Zeta");
    await within(history()).findByText(`${T}.empty`);
    mocks.api.fetchAdminOverview.mockImplementation(async () => {
      const data = overview();
      data.organizations[0].offer = {
        id: 9,
        planId: 1,
        name: "Nova",
        amountCents: 1000,
        limits: {},
        status: "draft",
      };
      return data;
    });
    const form = screen.getByRole("form");
    fireEvent.change(within(form).getByLabelText("Admin.offer.name"), { target: { value: "Nova" } });
    fireEvent.change(within(form).getByLabelText("Admin.offer.price"), { target: { value: "10" } });
    fireEvent.submit(form);
    await waitFor(() => expect(mocks.api.fetchOfferHistory).toHaveBeenCalledTimes(2));
  });
});
