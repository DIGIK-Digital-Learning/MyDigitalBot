/* Histórico de propostas (#358) com os textos reais, em PT e EN. */
import { render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider, useTranslations } from "next-intl";
import { expect, it, vi } from "vitest";

import en from "@/messages/en.json";
import pt from "@/messages/pt.json";
import OfferHistory from "@/app/[locale]/(app)/platform-admin/components/OfferHistory";

vi.unmock("next-intl");

const AT = "2026-12-20T10:00:00Z";
const STATUSES = ["draft", "sent", "expired", "accepted", "paid", "canceled"];
const offer = (id, status, extra = {}) => ({
  id,
  planId: 1,
  name: `P${id}`,
  amountCents: 10000,
  limits: { users: 5 },
  status,
  createdAt: AT,
  sentAt: AT,
  expiresAt: AT,
  acceptedAt: null,
  paidAt: AT,
  canceledAt: AT,
  ...extra,
});

vi.mock("@/lib/admin/admin.api", () => ({
  fetchOfferHistory: async () => ({
    items: [
      ...STATUSES.map((status, index) => offer(index + 1, status)),
      offer(7, "canceled", { acceptedAt: AT }),
    ],
  }),
}));

const ORG = { id: 10, name: "Zeta" };
const PLANS = [{ id: 1, name: "Starter" }];

function Page() {
  return <OfferHistory translation={useTranslations()} org={ORG} plans={PLANS} />;
}

it.each([
  ["pt", pt, "Aceite e depois cancelada"],
  ["en", en, "Accepted, then cancelled"],
])("%s: todos os estados, colunas e datas têm texto", async (locale, messages, closed) => {
  const missing = vi.fn();
  render(
    <NextIntlClientProvider
      locale={locale}
      messages={messages}
      timeZone="Europe/Lisbon"
      onError={missing}
    >
      <Page />
    </NextIntlClientProvider>,
  );
  await waitFor(() => expect(screen.getAllByRole("row")).toHaveLength(8));
  expect(screen.getByText(closed)).toBeInTheDocument();
  expect(document.body).not.toHaveTextContent("Admin.");
  expect(missing).not.toHaveBeenCalled();
});
