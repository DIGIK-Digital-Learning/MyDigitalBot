import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const confirmMock = vi.hoisted(() => vi.fn());
const pushMock = vi.hoisted(() => vi.fn());

vi.mock("@/app/components/Confirm/ConfirmProvider", () => ({
  useConfirm: () => confirmMock,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
}));

import usePlanLimitPrompt from "@/app/hooks/usePlanLimitPrompt";

function prompt() {
  return renderHook(() => usePlanLimitPrompt()).result.current;
}

describe("usePlanLimitPrompt", () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    ["USER_LIMIT_REACHED", "usersTitle", "users"],
    ["ASSISTANT_LIMIT_REACHED", "assistantsTitle", "assistants"],
  ])("%s: aviso com título próprio e o botão Atualizar plano", async (code, title, message) => {
    confirmMock.mockResolvedValue(false);

    const handled = await prompt()({ code, plan: "Demo", limit: 3 });

    expect(handled).toBe(true);
    expect(confirmMock).toHaveBeenCalledWith({
      title,
      message,
      confirmText: "upgrade",
      cancelText: "later",
    });
  });

  it("com a loja ligada, Atualizar plano leva a Plano e pagamento", async () => {
    vi.stubEnv("NEXT_PUBLIC_STORE_ENABLED", "true");
    confirmMock.mockResolvedValue(true);

    await prompt()({ code: "USER_LIMIT_REACHED", plan: "Demo", limit: 3 });

    expect(pushMock).toHaveBeenCalledWith("/pt/settings/plan");
    vi.unstubAllEnvs();
  });

  it("com a loja ligada, Ativar plano da Demo terminada leva a Plano e pagamento", async () => {
    vi.stubEnv("NEXT_PUBLIC_STORE_ENABLED", "true");
    confirmMock.mockResolvedValue(true);

    await prompt()({ code: "PLAN_EXPIRED" });

    expect(pushMock).toHaveBeenCalledWith("/pt/settings/plan");
    vi.unstubAllEnvs();
  });

  it("sem a loja, não vai para a página de preços (pode estar na «Em construção»)", async () => {
    vi.stubEnv("NEXT_PUBLIC_STORE_ENABLED", "");
    confirmMock.mockResolvedValue(true);
    const original = window.location;
    Object.defineProperty(window, "location", { configurable: true, value: { href: "" } });

    await prompt()({ code: "PLAN_EXPIRED" });

    expect(pushMock).not.toHaveBeenCalled();
    expect(window.location.href).toMatch(/^mailto:geral@digik\.pt\?subject=/);
    Object.defineProperty(window, "location", { configurable: true, value: original });
    vi.unstubAllEnvs();
  });

  it("Agora não fica na página", async () => {
    confirmMock.mockResolvedValue(false);

    await prompt()({ code: "USER_LIMIT_REACHED", plan: "Demo", limit: 3 });

    expect(pushMock).not.toHaveBeenCalled();
  });

  it("sem plano e máximo, usa o texto geral", async () => {
    confirmMock.mockResolvedValue(false);

    await prompt()({ code: "USER_LIMIT_REACHED", plan: null, limit: null });

    expect(confirmMock).toHaveBeenCalledWith(
      expect.objectContaining({ message: "usersNoDetail" }),
    );
  });

  it("outro erro não é de limite: não mostra nada e devolve false", async () => {
    const handled = await prompt()({ error: "duplicate key" });

    expect(handled).toBe(false);
    expect(confirmMock).not.toHaveBeenCalled();
  });
});
