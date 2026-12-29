import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/* A faixa dos canais por ligar (#301) e do Tenant ID em falta (#344). */

const mocks = vi.hoisted(() => ({ org: null, can: true }));

vi.mock("next-intl", () => ({ useTranslations: () => (key) => key }));
vi.mock("@/app/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
vi.mock("@/app/hooks/useOrganization", () => ({
  default: () => ({ org: mocks.org }),
}));
vi.mock("@/app/PermissionsContext", () => ({
  default: () => ({ can: () => mocks.can }),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }) => <a href={href}>{children}</a>,
}));

import ChannelPendingBanner from "@/app/components/ChannelPendingBanner/ChannelPendingBanner";

const READY = { channel_id: "c1", teams_enabled: true, teams_tenant_id: "t1" };

function show(org, can = true) {
  mocks.org = { ...READY, ...org };
  mocks.can = can;
  render(<ChannelPendingBanner />);
}

beforeEach(() => {
  mocks.org = null;
});
afterEach(cleanup);

describe("ChannelPendingBanner", () => {
  it("com tudo ligado não aparece", () => {
    show({});
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("com o WhatsApp ligado, a falta do Tenant ID não aparece aqui", () => {
    show({ teams_tenant_id: null });
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("sem WhatsApp e sem Tenant ID avisa e leva às Integrações", () => {
    show({ channel_id: null, teams_tenant_id: null });
    expect(screen.getByRole("status")).toHaveTextContent("bannerTeamsTenant");
    expect(
      screen.getByRole("link", { name: "bannerTeamsTenantLink" }),
    ).toHaveAttribute("href", "/settings/integrations");
  });

  it("a quem não pode mudar as Integrações não mostra a ligação", () => {
    show({ channel_id: null, teams_tenant_id: null }, false);
    expect(screen.getByText("bannerTeamsTenant")).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("sem os dois canais e sem Tenant ID mostra as duas coisas", () => {
    show({ channel_id: null, teams_enabled: false, teams_tenant_id: null });
    expect(screen.getByText("bannerBoth")).toBeInTheDocument();
    expect(screen.getByText("bannerTeamsTenant")).toBeInTheDocument();
  });

  it("só o WhatsApp por ligar mostra só esse aviso", () => {
    show({ channel_id: null });
    expect(screen.getByRole("status")).toHaveTextContent(/^bannerWhatsapp$/);
  });
});
