/* Página «Serviços e custos» (#362), com os textos reais em PT e EN. */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";

import en from "@/messages/en.json";
import pt from "@/messages/pt.json";
import ServicesPage from "@/app/[locale]/(app)/platform-admin/services/page";
import { addMonths, currentMonth } from "@/lib/platform/serviceCosts";

vi.unmock("next-intl");

const mocks = vi.hoisted(() => ({
  api: {
    fetchServices: vi.fn(),
    createService: vi.fn(),
    updateService: vi.fn(),
    deleteService: vi.fn(),
    fetchCosts: vi.fn(),
    saveCost: vi.fn(),
    clearCost: vi.fn(),
    fetchCostHistory: vi.fn(),
  },
  confirm: vi.fn(),
}));
vi.mock("@/app/[locale]/(app)/platform-admin/services/lib/services.api", () => mocks.api);
vi.mock("@/app/components/Confirm/ConfirmProvider", () => ({ useConfirm: () => mocks.confirm }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...rest }) => <a href={href} {...rest}>{children}</a>,
}));

const MONTH = currentMonth();
const AT = "2026-12-20T10:00:00Z";
const service = (id, name, extra = {}) => ({
  id, name, purpose: null, planName: null, isActive: true, ownerName: null, panelUrl: null, notes: null, freeFrom: null, paidFrom: null, ...extra,
});
const cost = (serviceId, extra = {}) => ({
  serviceId, month: MONTH, amountCents: 2345, source: "invoice", originalAmountCents: null,
  originalCurrency: null, note: null, updatedAt: AT, updatedBy: "ana@digik.test", ...extra,
});
const refusal = (code, status = 400) => Object.assign(new Error(code), { code, status });

let missing;
async function open(locale = "pt") {
  missing = vi.fn();
  render(
    <NextIntlClientProvider locale={locale} messages={locale === "pt" ? pt : en} timeZone="Europe/Lisbon" onError={missing}>
      <ServicesPage />
    </NextIntlClientProvider>,
  );
  await screen.findByRole("heading", { level: 1 });
}
const row = (name) =>
  screen.getAllByText(name, { selector: "strong" }).map((item) => item.closest("li")).find(Boolean);
const summary = () => within(screen.getByRole("region", { name: "Resumo do mês" }));
const button = (name) => screen.getByRole("button", { name });
/* Abre um formulário e espera por ele. */
const openForm = async (name) => {
  fireEvent.click(button(name));
  await screen.findByRole("form");
};
const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.confirm.mockResolvedValue(true);
  mocks.api.fetchServices.mockResolvedValue({
    items: [service(1, "Supabase"), service(2, "Vercel"), service(3, "Stripe", { isActive: false })],
  });
  mocks.api.fetchCosts.mockResolvedValue({ items: [cost(2)] });
  mocks.api.fetchCostHistory.mockResolvedValue({ items: [] });
});

describe("lista do mês", () => {
  it("distingue o que falta do que está registado, sem contar os inativos", async () => {
    await open();
    expect(await screen.findByText("Falta 1 valor", { selector: "p" })).toBeInTheDocument();
    expect(within(row("Supabase")).getByText("Por registar")).toBeInTheDocument();
    expect(row("Vercel")).toHaveTextContent(/23,45\s€/);
    expect(row("Vercel")).toHaveTextContent("Fatura");
    expect(row("Vercel")).toHaveTextContent("ana@digik.test");
    expect(screen.getByText("1 serviço inativo")).toBeInTheDocument();
    expect(row("Supabase")).not.toHaveTextContent(/0,00\s€/);
  });

  it("um inativo com custo nesse mês aparece na lista", async () => {
    mocks.api.fetchCosts.mockResolvedValue({ items: [cost(1), cost(2), cost(3, { amountCents: 0 })] });
    await open();
    expect(await screen.findByText("Mês completo")).toBeInTheDocument();
    expect(row("Stripe")).toHaveTextContent("Inativo");
    expect(row("Stripe")).toHaveTextContent(/0,00\s€/);
    expect(screen.queryByText("1 serviço inativo")).toBeNull();
  });

  it("muda de mês e não passa do atual", async () => {
    await open();
    await screen.findByText("Falta 1 valor", { selector: "p" });
    expect(button("Mês seguinte")).toBeDisabled();
    fireEvent.click(button("Mês anterior"));
    expect(await screen.findByText("Faltam 2 valores", { selector: "p" })).toBeInTheDocument();
    expect(mocks.api.fetchCosts).toHaveBeenCalledTimes(1);
    expect(mocks.api.fetchCosts).toHaveBeenCalledWith(addMonths(MONTH, -23), MONTH);
  });

  it("se os valores não carregarem, não diz que faltam nem deixa registar", async () => {
    mocks.api.fetchCosts.mockRejectedValueOnce(new Error("x"));
    await open();
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível carregar os valores");
    expect(screen.queryByText("Por registar")).toBeNull();
    expect(button("Registar o valor de Supabase")).toBeDisabled();
    fireEvent.click(button("Tentar novamente"));
    expect(await screen.findByText("Falta 1 valor", { selector: "p" })).toBeInTheDocument();
  });

  it.each([[403, "Esta página é só para a equipa DIGIK."], [500, "Não foi possível carregar os serviços."]])(
    "erro %i explicado",
    async (status, text) => {
      mocks.api.fetchServices.mockRejectedValue(refusal("x", status));
      await open();
      expect(screen.getByText(text)).toBeInTheDocument();
      expect(screen.queryByRole("list")).toBeNull();
    },
  );
});

describe("valor do mês", () => {
  it("regista uma estimativa com o valor original", async () => {
    mocks.api.saveCost.mockResolvedValue({ item: cost(1, { amountCents: 1000, source: "estimate" }) });
    await open();
    await screen.findByText("Falta 1 valor", { selector: "p" });
    await openForm("Registar o valor de Supabase");
    expect(button("Guardar")).toBeDisabled();
    type("Valor em euros, sem IVA", "10");
    fireEvent.click(screen.getByLabelText("Estimativa"));
    type("Valor noutra moeda (opcional)", "11,50");
    fireEvent.click(button("Guardar"));

    expect(await screen.findByText("Mês completo")).toBeInTheDocument();
    expect(mocks.api.saveCost).toHaveBeenCalledWith(1, MONTH, {
      amount: "10", source: "estimate", originalAmount: "11,50", originalCurrency: "USD", note: "",
    });
    expect(screen.queryByRole("form")).toBeNull();
  });

  it("corrige a partir do valor que lá está e mostra as alterações", async () => {
    mocks.api.fetchCostHistory.mockResolvedValue({
      items: [{ id: 1, before: null, after: { amountCents: 2345, source: "invoice" }, changedAt: AT, changedBy: null }],
    });
    await open();
    await screen.findByText("Falta 1 valor", { selector: "p" });
    await openForm("Corrigir o valor de Vercel");
    expect(screen.getByLabelText("Valor em euros, sem IVA")).toHaveValue("23,45");
    expect(await screen.findByText(/Conta desconhecida/)).toBeInTheDocument();
  });

  it("se for recusado, diz porquê e não perde o que se escreveu", async () => {
    mocks.api.saveCost.mockRejectedValue(refusal("INVALID_AMOUNT"));
    await open();
    await screen.findByText("Falta 1 valor", { selector: "p" });
    await openForm("Registar o valor de Supabase");
    type("Valor em euros, sem IVA", "abc");
    fireEvent.click(button("Guardar"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Escreve um valor válido");
    expect(screen.getByLabelText("Valor em euros, sem IVA")).toHaveValue("abc");
    expect(screen.getByText("Falta 1 valor", { selector: "p" })).toBeInTheDocument();
  });

  it("retira o valor só depois de confirmar", async () => {
    mocks.api.clearCost.mockResolvedValue({ ok: true });
    mocks.confirm.mockResolvedValueOnce(false);
    await open();
    await screen.findByText("Falta 1 valor", { selector: "p" });
    await openForm("Corrigir o valor de Vercel");
    fireEvent.click(button("Retirar valor"));
    await waitFor(() => expect(mocks.confirm).toHaveBeenCalledTimes(1));
    expect(mocks.api.clearCost).not.toHaveBeenCalled();
    fireEvent.click(button("Retirar valor"));
    expect(await screen.findByText("Faltam 2 valores", { selector: "p" })).toBeInTheDocument();
  });

  it("pergunta antes de mudar de mês com texto por guardar", async () => {
    mocks.confirm.mockResolvedValue(false);
    await open();
    await screen.findByText("Falta 1 valor", { selector: "p" });
    await openForm("Registar o valor de Supabase");
    type("Valor em euros, sem IVA", "10");
    fireEvent.click(button("Mês anterior"));
    await waitFor(() => expect(mocks.confirm).toHaveBeenCalled());
    expect(screen.getByLabelText("Valor em euros, sem IVA")).toHaveValue("10");
    expect(screen.getByLabelText("Mês")).toHaveValue(MONTH);
  });
});

describe("resumo (#363)", () => {
  const PREVIOUS = addMonths(MONTH, -1);
  const open12 = async (items) => {
    mocks.api.fetchCosts.mockResolvedValue({ items });
    await open();
    await screen.findByRole("region", { name: "Resumo do mês" });
  };
  const column = (month) =>
    within(screen.getByRole("list", { name: "Evolução em 12 meses" })).getAllByRole("button").at(month);

  it("separa faturas e estimativas, compara e avisa do que falta", async () => {
    await open12([
      cost(1, { amountCents: 6000 }),
      cost(2, { amountCents: 3000, source: "estimate" }),
      cost(1, { month: PREVIOUS, amountCents: 7200 }),
    ]);
    const region = summary();
    expect(region.getByText(/^Total de /)).toBeInTheDocument();
    expect(region.getByRole("heading", { name: /^Total de / }).nextSibling).toHaveTextContent(/^90,00\s€$/);
    expect(region.getByText(/^Mais 18,00\s€$/).parentElement).toHaveTextContent(/\+25\s?%/);
    expect(region.getByText(/Faltam valores em pelo menos um/)).toBeInTheDocument();
    expect(region.getByText(/60,00\s€ · 66,7\s?%/)).toBeInTheDocument();
    expect(region.getByText(/30,00\s€ · 33,3\s?%/)).toBeInTheDocument();
  });

  it("sem valores, não diz que se gastou 0 €", async () => {
    await open12([]);
    expect(summary().getByText("Ainda não há valores registados neste mês.")).toBeInTheDocument();
    expect(summary().getByText(/O gráfico aparece/)).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(/0,00\s€/);
  });

  it("clicar numa coluna abre esse mês", async () => {
    await open12([cost(2), cost(1, { month: PREVIOUS, amountCents: 5000 })]);
    expect(column(-1)).toHaveAttribute("aria-pressed", "true");
    expect(column(-2)).toHaveAccessibleName(/50,00\s€.*Falta 1 valor/);
    expect(column(0)).toHaveAccessibleName(/Sem valores registados/);
    fireEvent.click(column(-2));
    await waitFor(() => expect(screen.getByLabelText("Mês")).toHaveValue(PREVIOUS));
    expect(column(-2)).toHaveAttribute("aria-pressed", "true");
  });

  it("registar um valor muda logo o total", async () => {
    mocks.api.saveCost.mockResolvedValue({ item: cost(1, { amountCents: 1000 }) });
    await open12([cost(2)]);
    expect(summary().getByText(/^Total provisório/)).toBeInTheDocument();
    await openForm("Registar o valor de Supabase");
    type("Valor em euros, sem IVA", "10");
    fireEvent.click(button("Guardar"));
    expect(await summary().findByText(/^Total de /)).toBeInTheDocument();
    expect(summary().getAllByText(/^33,45\s€$/).length).toBeGreaterThan(0);
  });
});

describe("serviços", () => {
  it("acrescenta um serviço, que fica por registar", async () => {
    mocks.api.createService.mockResolvedValue({ item: service(4, "Sentry") });
    await open();
    await screen.findByText("Falta 1 valor", { selector: "p" });
    await openForm("Novo serviço");
    type("Nome", "Sentry");
    fireEvent.click(button("Guardar"));
    expect(await screen.findByText("Faltam 2 valores", { selector: "p" })).toBeInTheDocument();
    expect(mocks.api.createService).toHaveBeenCalledWith(expect.objectContaining({ name: "Sentry", planName: "" }));
  });

  it("desativa e reativa", async () => {
    mocks.api.updateService.mockImplementation(async (id, body) => ({ item: service(id, "Supabase", body) }));
    await open();
    await screen.findByText("Falta 1 valor", { selector: "p" });
    await openForm("Editar Supabase");
    fireEvent.click(button("Desativar"));
    expect(await screen.findByText("2 serviços inativos")).toBeInTheDocument();
    expect(mocks.api.updateService).toHaveBeenCalledWith(1, { isActive: false });
    expect(screen.getByText("Mês completo")).toBeInTheDocument();
  });

  it("explica porque não apaga um serviço com valores", async () => {
    mocks.api.deleteService.mockRejectedValue(refusal("SERVICE_HAS_COSTS", 409));
    await open();
    await screen.findByText("Falta 1 valor", { selector: "p" });
    await openForm("Editar Vercel");
    fireEvent.click(button("Eliminar"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Podes desativá-lo");
    expect(row("Vercel")).toBeInTheDocument();
  });
});

describe("plano gratuito", () => {
  const PREVIOUS = addMonths(MONTH, -1);
  const items = (extra) => ({ items: [service(1, "Supabase", extra), service(2, "Vercel")] });
  beforeEach(() => {
    mocks.api.fetchCosts.mockResolvedValue({ items: [cost(2), cost(2, { month: PREVIOUS })] });
  });

  it("um mês gratuito conta 0 € e não fica por registar; antes disso, fica", async () => {
    mocks.api.fetchServices.mockResolvedValue(items({ freeFrom: MONTH }));
    await open();
    expect(await screen.findByText("Mês completo")).toBeInTheDocument();
    expect(row("Supabase")).toHaveTextContent(/0,00\s€/);
    expect(row("Supabase")).toHaveTextContent("Plano gratuito desde");
    fireEvent.click(button("Mês anterior"));
    expect(await screen.findByText("Falta 1 valor", { selector: "p" })).toBeInTheDocument();
    expect(row("Supabase")).toHaveTextContent("Por registar");
  });

  it("depois de passar a pago, volta a pedir o valor", async () => {
    mocks.api.fetchServices.mockResolvedValue(items({ freeFrom: PREVIOUS, paidFrom: MONTH }));
    await open();
    expect(await screen.findByText("Falta 1 valor", { selector: "p" })).toBeInTheDocument();
    fireEvent.click(button("Mês anterior"));
    expect(await screen.findByText("Mês completo")).toBeInTheDocument();
  });

  it("um valor registado vale mais do que a marca", async () => {
    mocks.api.fetchServices.mockResolvedValue({ items: [service(2, "Vercel", { freeFrom: MONTH })] });
    await open();
    await screen.findByText("Mês completo");
    expect(row("Vercel")).toHaveTextContent(/23,45\s€/);
    expect(row("Vercel")).not.toHaveTextContent("Gratuito");
  });

  it("marca, indica quando passou a pago e tira a marca", async () => {
    mocks.api.updateService.mockImplementation(async (id, body) => ({ item: service(id, "Supabase", body) }));
    await open();
    await screen.findByText("Falta 1 valor", { selector: "p" });
    await openForm("Editar Supabase");
    fireEvent.click(screen.getByLabelText("Plano gratuito"));
    fireEvent.click(button("Guardar"));
    expect(await screen.findByText("Mês completo")).toBeInTheDocument();
    expect(mocks.api.updateService).toHaveBeenLastCalledWith(1, expect.objectContaining({ freeFrom: MONTH, paidFrom: null }));
    expect(mocks.api.updateService.mock.lastCall[1]).not.toHaveProperty("isFree");

    await openForm("Editar Supabase");
    type("Gratuito desde", PREVIOUS);
    type("Passou a pago em", MONTH);
    fireEvent.click(button("Guardar"));
    expect(await screen.findByText("Falta 1 valor", { selector: "p" })).toBeInTheDocument();
    expect(mocks.api.updateService).toHaveBeenLastCalledWith(1, expect.objectContaining({ freeFrom: PREVIOUS, paidFrom: MONTH }));

    await openForm("Editar Supabase");
    fireEvent.click(screen.getByLabelText("Plano gratuito"));
    fireEvent.click(button("Guardar"));
    await waitFor(() =>
      expect(mocks.api.updateService).toHaveBeenLastCalledWith(1, expect.objectContaining({ freeFrom: null, paidFrom: null })),
    );
  });

  it("começar o gratuito mais tarde não deixa um mês pago anterior", async () => {
    mocks.api.fetchServices.mockResolvedValue(items({ freeFrom: PREVIOUS, paidFrom: MONTH }));
    mocks.api.updateService.mockImplementation(async (id, body) => ({ item: service(id, "Supabase", body) }));
    await open();
    await screen.findByText("Falta 1 valor", { selector: "p" });
    await openForm("Editar Supabase");
    type("Gratuito desde", MONTH);
    expect(screen.getByLabelText("Passou a pago em")).toHaveValue("");
    fireEvent.click(button("Guardar"));
    expect(await screen.findByText("Mês completo")).toBeInTheDocument();
    expect(mocks.api.updateService).toHaveBeenLastCalledWith(1, expect.objectContaining({ freeFrom: MONTH, paidFrom: null }));
  });
});

it.each(["pt", "en"])("%s: não falta nenhum texto", async (locale) => {
  mocks.api.fetchServices.mockResolvedValue({
    items: [service(2, "Vercel", { purpose: "p", planName: "Pro", ownerName: "Ana", panelUrl: "https://vercel.com" }), service(3, "Stripe", { isActive: false })],
  });
  mocks.api.fetchCosts.mockResolvedValue({
    items: [
      cost(2, { originalAmountCents: 2500, originalCurrency: "USD", note: "n", source: "estimate" }),
      cost(2, { month: addMonths(MONTH, -1) }),
    ],
  });
  await open(locale);
  await screen.findByText(locale === "pt" ? "Mês completo" : "Month complete");
  fireEvent.click(button(locale === "pt" ? "Corrigir o valor de Vercel" : "Correct the amount for Vercel"));
  await screen.findByText(locale === "pt" ? "Ainda não houve alterações." : "There have been no changes yet.");
  fireEvent.click(button(locale === "pt" ? "Editar Vercel" : "Edit Vercel"));
  await screen.findByRole("form");
  fireEvent.click(screen.getByLabelText(locale === "pt" ? "Plano gratuito" : "Free plan"));
  expect(missing).not.toHaveBeenCalled();
  expect(document.body).not.toHaveTextContent("Admin.");
});

it("PT e EN têm as mesmas chaves", () => {
  const keys = (value, path = "") =>
    typeof value === "string" ? [path] : Object.entries(value).flatMap(([key, item]) => keys(item, `${path}.${key}`));
  expect(keys(pt.Admin.services)).toEqual(keys(en.Admin.services));
});
