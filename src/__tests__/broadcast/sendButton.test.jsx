import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import SendButton from "@/app/[locale]/(app)/broadcast/components/SendButton";

const translation = (key) => key;

function renderButton(props = {}) {
  render(
    <SendButton
      channel="whatsapp"
      sending={false}
      canSend
      deliveryMode="now"
      onClick={vi.fn()}
      translation={translation}
      {...props}
    />,
  );
}

describe("SendButton", () => {
  it("enquanto envia, o botão mostra a rodinha e fica desativado", () => {
    renderButton({ sending: true });

    const button = screen.getByRole("button", { name: "Broadcast.sending" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(screen.getByTestId("sending-spinner")).toBeInTheDocument();
  });

  it("sem envio a decorrer, o botão é o de enviar, sem rodinha", () => {
    renderButton();

    const button = screen.getByRole("button", { name: "Broadcast.send" });
    expect(button).toBeEnabled();
    expect(button).toHaveAttribute("aria-busy", "false");
    expect(screen.queryByTestId("sending-spinner")).toBeNull();
  });
});
