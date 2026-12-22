import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";

/*
 * Ecrãs dos grupos do Teams (#165): lista, detalhe e gravação do nome e do
 * assistente. Fixam o comportamento antes e depois da organização por camadas.
 */
const mocks = vi.hoisted(() => ({
  fetch: vi.fn(),
  push: vi.fn(),
  alert: vi.fn(),
  stopLoading: vi.fn(),
  groupId: "9",
}));

vi.mock("next-intl", () => {
  const translate = (key) => key;
  return { useLocale: () => "pt", useTranslations: () => translate };
});
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
  useSearchParams: () => new URLSearchParams({ groupId: mocks.groupId }),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...props }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));
vi.mock("@/app/AuthContext", () => ({
  useAuth: () => ({ user: { id: "owner" }, loading: false }),
}));
vi.mock("@/app/hooks/useOrganization", () => ({
  default: () => ({ org: { id: 7 }, loading: false }),
}));
vi.mock("@/app/LoadingScreen/GlobalLoaderContext", () => ({
  useGlobalLoader: () => ({ stopLoading: mocks.stopLoading }),
}));
vi.mock("@/app/components/Alert/AlertProvider", () => ({
  useAlert: () => mocks.alert,
}));
vi.mock("@/app/PermissionsContext", () => ({
  default: () => ({ can: () => true, lock: () => ({}) }),
}));

import TeamsGroupsPage from "@/app/[locale]/(app)/teams-groups/page";
import TeamsGroupDetailPage from "@/app/[locale]/(app)/teams-groups/detail/page";

const json = (body, ok = true) => ({ ok, json: async () => body });

const groups = [
  {
    id: 9,
    name: "Vendas",
    conversationType: "channel",
    assistantName: "Ajuda",
    lastMessageAt: null,
    isActive: true,
  },
  {
    id: 10,
    name: "Armazém",
    conversationType: "groupChat",
    assistantName: null,
    lastMessageAt: null,
    isActive: false,
  },
];

const group = {
  id: 9,
  name: "Vendas",
  conversationType: "channel",
  assistantId: 1,
  assistantName: "Ajuda",
  isActive: true,
};

function routeFetch({ groupBody = { group, messages: [] }, members = [] } = {}) {
  mocks.fetch.mockImplementation(async (url, options = {}) => {
    if (url === "/api/teams-groups?orgId=7") return json({ items: groups });
    if (url === "/api/assistants?orgId=7")
      return json([
        { id: 1, name: "Ajuda" },
        { id: 2, name: "RH" },
      ]);
    if (url === "/api/teams-groups/9/members") return json({ items: members });
    if (url === "/api/teams-groups/9" && options.method === "PATCH")
      return json({ ok: true });
    if (url === "/api/teams-groups/9") return json(groupBody);
    throw new Error(`unexpected ${url}`);
  });
}

beforeEach(() => {
  cleanup();
  vi.resetAllMocks();
  mocks.groupId = "9";
  vi.stubGlobal("fetch", mocks.fetch);
});

describe("lista de grupos do Teams", () => {
  it("mostra os grupos, conta os ativos, filtra e abre o detalhe", async () => {
    routeFetch();
    render(<TeamsGroupsPage />);

    expect(await screen.findByText("Vendas")).toBeInTheDocument();
    expect(mocks.fetch).toHaveBeenCalledWith("/api/teams-groups?orgId=7", {
      cache: "no-store",
    });
    expect(screen.getByText("TeamsGroups.status.removed")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.getByText("1")).toBeInTheDocument();
    expect(mocks.stopLoading).toHaveBeenCalled();

    fireEvent.click(screen.getByText("Ajuda").closest("tr"));
    expect(mocks.push).toHaveBeenCalledWith("/teams-groups/detail?groupId=9");

    fireEvent.change(screen.getByPlaceholderText("TeamsGroups.search"), {
      target: { value: "arm" },
    });
    expect(screen.queryByText("Vendas")).not.toBeInTheDocument();
    expect(screen.getByText("Armazém")).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText("TeamsGroups.search"), {
      target: { value: "zzz" },
    });
    expect(screen.getByText("TeamsGroups.noMatches")).toBeInTheDocument();
  });

  it("mostra o erro e avisa quando a lista falha", async () => {
    mocks.fetch.mockResolvedValue(json({ error: "x" }, false));
    render(<TeamsGroupsPage />);

    expect(
      await screen.findByText("TeamsGroups.alerts.loadFailed.message"),
    ).toBeInTheDocument();
    expect(mocks.alert).toHaveBeenCalledWith({
      title: "TeamsGroups.alerts.loadFailed.title",
      message: "TeamsGroups.alerts.loadFailed.message",
      tone: "danger",
    });
  });
});

describe("detalhe de um grupo do Teams", () => {
  it("carrega o grupo, os membros e a conversa", async () => {
    routeFetch({
      groupBody: {
        group,
        messages: [
          {
            id: "m1",
            role: "user",
            author: { kind: "user", name: "Rita" },
            content: "Olá",
            createdAt: null,
          },
          {
            id: "m2",
            role: "assistant",
            author: { kind: "platform" },
            content: "Bom dia",
            createdAt: null,
          },
        ],
      },
      members: [
        { id: "a", name: "Rita", email: "rita@x.pt", userId: 3 },
        { id: "b", name: null, email: "joao@x.pt", userId: null },
      ],
    });
    render(<TeamsGroupDetailPage />);

    expect(await screen.findByDisplayValue("Vendas")).toBeInTheDocument();
    expect(await screen.findByText("rita@x.pt")).toBeInTheDocument();
    expect(screen.getAllByText("joao@x.pt")).toHaveLength(2);
    expect(screen.getByText("TeamsGroups.detail.colleague")).toBeInTheDocument();
    expect(screen.getByText("TeamsGroups.detail.platform")).toBeInTheDocument();
    expect(screen.getByText("Bom dia")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "TeamsGroups.detail.save" }),
    ).toBeDisabled();
  });

  it("grava só o que mudou e atualiza o título", async () => {
    routeFetch();
    render(<TeamsGroupDetailPage />);

    const name = await screen.findByDisplayValue("Vendas");
    fireEvent.change(name, { target: { value: "  Vendas Norte " } });
    fireEvent.click(
      screen.getByRole("button", { name: "TeamsGroups.detail.save" }),
    );

    await waitFor(() =>
      expect(mocks.alert).toHaveBeenCalledWith({
        title: "TeamsGroups.detail.settings",
        message: "TeamsGroups.detail.saved",
        tone: "success",
      }),
    );
    const patch = mocks.fetch.mock.calls.find(
      ([, options]) => options?.method === "PATCH",
    );
    expect(patch[0]).toBe("/api/teams-groups/9");
    expect(JSON.parse(patch[1].body)).toEqual({ name: "Vendas Norte" });
    expect(
      screen.getByRole("heading", { level: 1, name: "Vendas Norte" }),
    ).toBeInTheDocument();
  });

  it("não pede membros quando o bot já saiu do grupo", async () => {
    routeFetch({ groupBody: { group: { ...group, isActive: false }, messages: [] } });
    render(<TeamsGroupDetailPage />);

    expect(
      await screen.findByText("TeamsGroups.detail.membersRemoved"),
    ).toBeInTheDocument();
    expect(screen.getByText("TeamsGroups.detail.removedNotice")).toBeInTheDocument();
    expect(mocks.fetch).not.toHaveBeenCalledWith(
      "/api/teams-groups/9/members",
      expect.anything(),
    );
  });

  it("mostra o erro quando falta o groupId", async () => {
    mocks.groupId = "";
    routeFetch();
    render(<TeamsGroupDetailPage />);

    expect(
      await screen.findByText("TeamsGroups.alerts.loadFailed.message"),
    ).toBeInTheDocument();
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
});
