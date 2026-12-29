import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import en from "@/messages/en.json";
import pt from "@/messages/pt.json";

/*
 * #346: o atraso das automações pede-se em dias e continua a guardar-se em
 * minutos. Uma regra antiga só muda se alguém preencher o campo.
 */
const mocks = vi.hoisted(() => ({ alert: vi.fn() }));

/* Textos a sério: aqui interessa o que a pessoa lê. */
vi.unmock("next-intl");
vi.mock("@/app/components/Alert/AlertProvider", () => ({
  useAlert: () => mocks.alert,
}));
vi.mock("@/app/PermissionsContext", () => ({
  default: () => ({ can: () => true, lock: () => ({}) }),
}));

import { RuleModal } from "@/app/[locale]/(app)/automations/components/RuleModal";
import RulesTable from "@/app/[locale]/(app)/automations/components/RulesTable";
import {
  daysToDelayMinutes,
  delayLabel,
  delayMinutesToDays,
  safeJsonParse,
} from "@/app/[locale]/(app)/automations/lib/automations.helpers";

const rule = (delay_minutes, extra = {}) => ({
  id: 3,
  name: "Lembrete",
  trigger_type: "user.created",
  channel: "whatsapp",
  assistant_id: null,
  is_active: true,
  payload: { message: "Olá" },
  delay_minutes,
  ...extra,
});

function withTexts(children, locale = "pt") {
  return (
    <NextIntlClientProvider
      locale={locale}
      messages={locale === "pt" ? pt : en}
      timeZone="Europe/Lisbon"
    >
      {children}
    </NextIntlClientProvider>
  );
}

function openModal(initialRule) {
  const onSave = vi.fn();
  render(
    withTexts(
      <RuleModal
        open
        onClose={() => {}}
        onSave={onSave}
        assistants={[]}
        initialRule={initialRule}
        saving={false}
        triggerOptions={[{ value: "user.created", label: "Novo utilizador" }]}
        safeJsonParse={safeJsonParse}
      />,
    ),
  );
  const field = screen.getByLabelText("Atraso (dias)");
  return {
    onSave,
    field,
    type: (value) => fireEvent.change(field, { target: { value } }),
    submit: () =>
      fireEvent.click(
        screen.getByRole("dialog").querySelector('button[type="submit"]'),
      ),
  };
}

beforeEach(() => mocks.alert.mockReset());
afterEach(cleanup);

describe("conversão entre dias e minutos", () => {
  it("guarda dias × 1440 e volta aos mesmos dias", () => {
    expect(daysToDelayMinutes(2)).toBe(2880);
    expect(delayMinutesToDays(2880)).toBe(2);
    expect(delayMinutesToDays(0)).toBe(0);
    expect(delayMinutesToDays(undefined)).toBe(0);
  });

  it("não arredonda atrasos que não são dias certos", () => {
    expect(delayMinutesToDays(90)).toBeNull();
    expect(delayMinutesToDays(2000)).toBeNull();
  });

  it("escolhe o texto da lista", () => {
    expect(delayLabel(0).key).toBe("nextSend");
    expect(delayLabel(90).key).toBe("lessThanDay");
    expect(delayLabel(2880)).toEqual({ key: "days", values: { days: 2 } });
    expect(delayLabel(2000)).toEqual({
      key: "moreThanDays",
      values: { days: 1 },
    });
  });
});

describe("lista de regras", () => {
  const cases = [
    [0, "Próximo envio", "Next send"],
    [90, "Menos de 1 dia", "Less than 1 day"],
    [1440, "1 dia", "1 day"],
    [2880, "2 dias", "2 days"],
    [2000, "Mais de 1 dia", "More than 1 day"],
  ];

  it.each(cases)("%i minutos aparece como «%s»", (minutes, ptText, enText) => {
    for (const [locale, text] of [
      ["pt", ptText],
      ["en", enText],
    ]) {
      render(
        withTexts(
          <RulesTable rules={[rule(minutes)]} assistantsById={new Map()} />,
          locale,
        ),
      );
      expect(screen.getByText(text)).toBeInTheDocument();
      cleanup();
    }
  });
});

describe("formulário", () => {
  it("uma regra de 2 dias guarda 2880 minutos", async () => {
    const modal = openModal(rule(0));
    modal.type("2");
    modal.submit();

    await waitFor(() =>
      expect(modal.onSave).toHaveBeenCalledWith(
        expect.objectContaining({ delay_minutes: 2880 }),
      ),
    );
  });

  it("abre uma regra de dias certos com os dias preenchidos", () => {
    const modal = openModal(rule(4320));
    expect(modal.field).toHaveValue(3);
    expect(screen.queryByText(/Deixa o campo vazio/)).not.toBeInTheDocument();
  });

  it("explica quando saem os envios", () => {
    const modal = openModal(rule(0));
    expect(modal.field).toHaveAccessibleDescription(
      /uma vez por dia, por volta das 13h no inverno e das 14h no verão/,
    );
  });

  it("uma regra antiga mantém os 90 minutos se só mudar o texto", async () => {
    const modal = openModal(rule(90));
    expect(modal.field).toHaveValue(null);
    expect(screen.getByText(/atraso de 90 minutos/)).toBeInTheDocument();

    fireEvent.change(screen.getByRole("dialog").querySelector("textarea"), {
      target: { value: "Outro texto" },
    });
    modal.submit();

    await waitFor(() =>
      expect(modal.onSave).toHaveBeenCalledWith(
        expect.objectContaining({
          delay_minutes: 90,
          payload: { message: "Outro texto" },
        }),
      ),
    );
  });

  it("uma regra antiga passa a dias quando se preenche o campo", async () => {
    const modal = openModal(rule(90));
    modal.type("1");
    expect(screen.queryByText(/atraso de 90 minutos/)).not.toBeInTheDocument();
    modal.submit();

    await waitFor(() =>
      expect(modal.onSave).toHaveBeenCalledWith(
        expect.objectContaining({ delay_minutes: 1440 }),
      ),
    );
  });

  it.each(["1.5", "-1", ""])("recusa «%s» dias", async (value) => {
    const modal = openModal(rule(1440));
    modal.type(value);
    modal.submit();

    await waitFor(() =>
      expect(mocks.alert).toHaveBeenCalledWith(
        expect.objectContaining({ title: "Atraso inválido" }),
      ),
    );
    expect(modal.onSave).not.toHaveBeenCalled();
  });
});
