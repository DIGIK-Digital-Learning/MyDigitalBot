import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  fetchOffer: vi.fn(),
  acceptOffer: vi.fn(),
  confirm: vi.fn(),
  alert: vi.fn(),
}));
const translate = Object.assign((key) => key, { has: () => true });
vi.mock("next-intl", () => ({ useTranslations: () => translate }));
vi.mock("@/lib/billing/billing.api", () => ({
  fetchOffer: mocks.fetchOffer,
  acceptOffer: mocks.acceptOffer,
}));
vi.mock("@/app/components/Alert/AlertProvider", () => ({ useAlert: () => mocks.alert }));
vi.mock("@/app/components/Confirm/ConfirmProvider", () => ({ useConfirm: () => mocks.confirm }));

import CustomerOffer from "@/app/[locale]/(app)/settings/plan/CustomerOffer";

const offer = (status) => ({
  id: 7,
  name: "À medida",
  amountCents: 45000,
  status,
  expiresAt: "2027-01-27T10:00:00Z",
  limits: { users: 50, automations: null },
});
const show = () =>
  render(<CustomerOffer orgId={10} money={(cents) => cents} formatDate={(date) => date} />);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.confirm.mockResolvedValue(true);
  mocks.acceptOffer.mockResolvedValue({ ok: true });
});

describe("Plano e pagamento — proposta à medida (#333)", () => {
  it("sem proposta, ou se a leitura falhar, não mostra nada", async () => {
    mocks.fetchOffer.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error("x"));
    for (const calls of [1, 2]) {
      const { container, unmount } = show();
      await waitFor(() => expect(mocks.fetchOffer).toHaveBeenCalledTimes(calls));
      expect(container).toBeEmptyDOMElement();
      unmount();
    }
  });

  it("aceita com confirmação e passa a «aceite»", async () => {
    mocks.fetchOffer.mockResolvedValueOnce(offer("sent")).mockResolvedValue(offer("accepted"));
    show();
    fireEvent.click(await screen.findByRole("button", { name: "offer.accept" }));
    expect(await screen.findByText("offer.accepted")).toBeInTheDocument();
    expect(mocks.acceptOffer).toHaveBeenCalledWith(10, 7);
    expect(screen.queryByRole("button", { name: "offer.accept" })).toBeNull();
  });

  it("sem confirmar não aceita; uma expirada não tem botão", async () => {
    mocks.confirm.mockResolvedValue(false);
    mocks.fetchOffer.mockResolvedValueOnce(offer("sent")).mockResolvedValue(offer("expired"));
    const { unmount } = show();
    fireEvent.click(await screen.findByRole("button", { name: "offer.accept" }));
    await waitFor(() => expect(mocks.confirm).toHaveBeenCalled());
    expect(mocks.acceptOffer).not.toHaveBeenCalled();
    unmount();
    show();
    expect(await screen.findByText("offer.expired")).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("se já não estiver disponível, avisa", async () => {
    mocks.fetchOffer.mockResolvedValue(offer("sent"));
    mocks.acceptOffer.mockRejectedValue(Object.assign(new Error(), { code: "OFFER_NOT_AVAILABLE" }));
    show();
    fireEvent.click(await screen.findByRole("button", { name: "offer.accept" }));
    await waitFor(() =>
      expect(mocks.alert).toHaveBeenCalledWith(expect.objectContaining({ message: "notAvailable" })),
    );
  });
});
