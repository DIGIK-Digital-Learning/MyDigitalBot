/*
 * Comportamento das Definições (organização, integrações e histórico):
 * carregar, validar, gravar, conflito do Teams, logótipo e favicon.
 *
 * Escrito antes de dividir o SettingsView (Fase 3 da arquitetura por
 * camadas) e passou igual na versão antiga e na nova.
 */
import React from "react";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";

import SettingsView from "@/app/[locale]/(app)/settings/components/SettingsView";

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  useOrganization: vi.fn(),
  alert: vi.fn(() => Promise.resolve()),
  stopLoading: vi.fn(),
  router: { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() },
  fetch: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => mocks.router,
  usePathname: () => "/pt/settings",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/app/AuthContext", () => ({ useAuth: () => mocks.useAuth() }));
vi.mock("@/app/hooks/useOrganization", () => ({
  default: (...args) => mocks.useOrganization(...args),
}));
vi.mock("@/app/components/Alert/AlertProvider", () => ({
  useAlert: () => mocks.alert,
}));
vi.mock("@/app/LoadingScreen/GlobalLoaderContext", () => ({
  useGlobalLoader: () => ({ startLoading: vi.fn(), stopLoading: mocks.stopLoading }),
}));
vi.mock("@/app/[locale]/(app)/settings/components/ActivityLog", () => ({
  default: ({ orgId }) => <div data-testid="activity-log">{`activity:${orgId}`}</div>,
}));
vi.mock("@/app/[locale]/(app)/settings/components/OpeningMessageSettings", () => ({
  default: ({ orgId, orgName }) => (
    <div data-testid="opening">{`opening:${orgId}:${orgName}`}</div>
  ),
}));

const SETTINGS_URL = "/api/organizations/settings?orgId=org_1";
const ITEM = {
  name: "Acme",
  default_phone_country_code: "+00",
  theme: { primary: "#112233", secondary: "#445566" },
  teams_tenant_id: "tenant-1",
  waba_id: "waba-1",
  waba_namespace: "",
  favicon_url: null,
  logo_url: "org-logos/acme.png",
};

function respond(data, ok = true, status = ok ? 200 : 500) {
  return Promise.resolve({
    ok,
    status,
    json: () => Promise.resolve(data),
  });
}

let routes;
let events;

beforeEach(() => {
  vi.clearAllMocks();
  routes = {
    [`GET ${SETTINGS_URL}`]: () => respond({ item: ITEM }),
    "PATCH /api/organizations/settings": (init) =>
      respond({ item: { ...ITEM, ...JSON.parse(init.body) } }),
  };
  mocks.fetch.mockImplementation((url, init = {}) => {
    const method = (init?.method || "GET").toUpperCase();
    const handler = routes[`${method} ${url}`];
    return handler ? handler(init) : respond({});
  });
  vi.stubGlobal("fetch", mocks.fetch);
  vi.stubGlobal("URL", Object.assign(URL, {
    createObjectURL: vi.fn(() => "blob:preview"),
    revokeObjectURL: vi.fn(),
  }));

  mocks.useAuth.mockReturnValue({ user: { id: "auth_1" }, loading: false });
  mocks.useOrganization.mockReturnValue({
    org: { id: "org_1", name: "Acme" },
    loading: false,
  });

  events = [];
  window.addEventListener("organization:updated", onUpdated);
});

function onUpdated(event) {
  events.push(event.type);
}

afterEach(() => {
  window.removeEventListener("organization:updated", onUpdated);
  vi.unstubAllGlobals();
});

/* Cada cor tem o seletor e o campo de texto com o mesmo valor. */
function hexInput(value) {
  return screen.getAllByDisplayValue(value).find((el) => el.type !== "color");
}

function patchBody() {
  const call = mocks.fetch.mock.calls.find(([, init]) => init?.method === "PATCH");
  return call ? JSON.parse(call[1].body) : null;
}

describe("SettingsView — organização", () => {
  it("carrega as definições e preenche o formulário", async () => {
    render(<SettingsView section="organization" />);

    expect(await screen.findByDisplayValue("Acme")).toBeInTheDocument();
    expect(mocks.fetch).toHaveBeenCalledWith(SETTINGS_URL, { cache: "no-store" });
    expect(hexInput("#112233")).toBeInTheDocument();
    expect(screen.getByRole("combobox")).toHaveValue("+00");
    await waitFor(() => expect(mocks.stopLoading).toHaveBeenCalled());
  });

  it("grava tudo, avisa, atualiza o tema e pede ao Next para reler", async () => {
    render(<SettingsView section="organization" />);
    const name = await screen.findByDisplayValue("Acme");

    fireEvent.change(name, { target: { value: "Acme Lda" } });
    fireEvent.click(screen.getByRole("button", { name: "save" }));

    await screen.findByText("saveSuccess");
    expect(patchBody()).toEqual({
      orgId: "org_1",
      name: "Acme Lda",
      default_phone_country_code: "+00",
      theme: { primary: "#112233", secondary: "#445566" },
      teams_tenant_id: "tenant-1",
      waba_id: "waba-1",
      waba_namespace: "",
    });
    const call = mocks.fetch.mock.calls.find(([, init]) => init?.method === "PATCH");
    expect(call[0]).toBe("/api/organizations/settings");
    expect(call[1].headers).toEqual({ "Content-Type": "application/json" });
    expect(mocks.alert).toHaveBeenCalledWith({
      title: "saveSuccessTitle",
      message: "saveSuccess",
      tone: "success",
    });
    expect(mocks.router.refresh).toHaveBeenCalled();
    expect(events).toEqual(["organization:updated"]);
  });

  it("valida o nome vazio e a cor inválida sem gravar", async () => {
    render(<SettingsView section="organization" />);
    const name = await screen.findByDisplayValue("Acme");

    fireEvent.change(name, { target: { value: "   " } });
    fireEvent.submit(name.closest("form"));
    expect(await screen.findByText("validation.nameRequired")).toBeInTheDocument();

    fireEvent.change(name, { target: { value: "x".repeat(151) } });
    fireEvent.submit(name.closest("form"));
    expect(await screen.findByText("validation.nameTooLong")).toBeInTheDocument();

    fireEvent.change(name, { target: { value: "Acme" } });
    fireEvent.change(hexInput("#112233"), { target: { value: "zzz" } });
    fireEvent.submit(name.closest("form"));
    expect(await screen.findByText("validation.invalidColor")).toBeInTheDocument();

    expect(patchBody()).toBeNull();
  });

  it("um erro ao gravar aparece no formulário e no aviso", async () => {
    routes["PATCH /api/organizations/settings"] = () => respond({ error: "Falhou" }, false);
    render(<SettingsView section="organization" />);
    await screen.findByDisplayValue("Acme");

    fireEvent.click(screen.getByRole("button", { name: "save" }));

    expect(await screen.findByText("Falhou")).toBeInTheDocument();
    expect(mocks.alert).toHaveBeenCalledWith({
      title: "saveErrorTitle",
      message: "Falhou",
      tone: "danger",
    });
    expect(mocks.router.refresh).not.toHaveBeenCalled();
  });

  it("se a leitura falha mostra o erro e «Tentar de novo» volta a pedir", async () => {
    let calls = 0;
    routes[`GET ${SETTINGS_URL}`] = () => {
      calls += 1;
      return calls === 1 ? respond({ error: "Sem acesso" }, false) : respond({ item: ITEM });
    };
    render(<SettingsView section="organization" />);

    expect(await screen.findByText("Sem acesso")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "retry" }));
    expect(await screen.findByDisplayValue("Acme")).toBeInTheDocument();
  });

  it("sem organização mostra o aviso e não pede nada", async () => {
    mocks.useOrganization.mockReturnValue({ org: null, loading: false });
    render(<SettingsView section="organization" />);

    expect(await screen.findByText("organizationMissing")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "retry" })).not.toBeInTheDocument();
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
});

describe("SettingsView — logótipo e favicon", () => {
  it("enviar um logótipo faz POST com o ficheiro e atualiza a organização", async () => {
    routes["POST /api/organizations/logo"] = () =>
      respond({ item: { logo_url: "org-logos/new.png" } });
    render(<SettingsView section="organization" />);
    await screen.findByDisplayValue("Acme");

    const [logoInput] = document.querySelectorAll('input[type="file"]');
    const file = new File(["png"], "logo.png", { type: "image/png" });
    fireEvent.change(logoInput, { target: { files: [file] } });
    expect(screen.getByText("logo.png")).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("button", { name: "upload" })[0]);

    await screen.findByText("uploadSuccess", { selector: "p" });
    const call = mocks.fetch.mock.calls.find(([url]) => url === "/api/organizations/logo");
    expect(call[1].method).toBe("POST");
    expect(call[1].body.get("orgId")).toBe("org_1");
    expect(call[1].body.get("logo")).toBe(file);
    expect(mocks.router.refresh).toHaveBeenCalled();
    expect(events).toEqual(["organization:updated"]);
  });

  it("um ficheiro de outro tipo é recusado sem enviar", async () => {
    render(<SettingsView section="organization" />);
    await screen.findByDisplayValue("Acme");

    const [logoInput] = document.querySelectorAll('input[type="file"]');
    fireEvent.change(logoInput, {
      target: { files: [new File(["gif"], "a.gif", { type: "image/gif" })] },
    });

    expect(screen.getByText("invalidType")).toBeInTheDocument();
    expect(mocks.fetch.mock.calls.some(([url]) => url === "/api/organizations/logo")).toBe(false);
  });

  it("repor o logótipo faz DELETE com a organização", async () => {
    routes["DELETE /api/organizations/logo"] = () => respond({ item: { logo_url: null } });
    render(<SettingsView section="organization" />);
    await screen.findByDisplayValue("Acme");

    fireEvent.click(screen.getAllByRole("button", { name: "reset" })[0]);

    await screen.findByText("resetSuccess");
    const call = mocks.fetch.mock.calls.find(
      ([url, init]) => url === "/api/organizations/logo" && init?.method === "DELETE",
    );
    expect(JSON.parse(call[1].body)).toEqual({ orgId: "org_1" });
    expect(call[1].headers).toEqual({ "Content-Type": "application/json" });
  });

  it("um erro ao enviar o favicon aparece e avisa", async () => {
    routes["POST /api/organizations/favicon"] = () => respond({ error: "Grande demais" }, false);
    render(<SettingsView section="organization" />);
    await screen.findByDisplayValue("Acme");

    const [, faviconInput] = document.querySelectorAll('input[type="file"]');
    fireEvent.change(faviconInput, {
      target: { files: [new File(["png"], "fav.png", { type: "image/png" })] },
    });
    fireEvent.click(screen.getAllByRole("button", { name: "upload" })[1]);

    expect(await screen.findByText("Grande demais")).toBeInTheDocument();
    expect(mocks.alert).toHaveBeenCalledWith({
      title: "uploadErrorTitle",
      message: "Grande demais",
      tone: "danger",
    });
  });
});

describe("SettingsView — integrações", () => {
  it("grava os campos da Meta e do Teams e mostra a mensagem de abertura", async () => {
    render(<SettingsView section="integrations" />);

    const waba = await screen.findByDisplayValue("waba-1");
    expect(screen.getByText("opening:org_1:Acme")).toBeInTheDocument();
    fireEvent.change(waba, { target: { value: "waba-2" } });
    fireEvent.change(screen.getByDisplayValue("tenant-1"), { target: { value: "tenant-2" } });
    fireEvent.click(screen.getByRole("button", { name: "save" }));

    await screen.findByText("saveSuccess");
    expect(patchBody()).toMatchObject({ waba_id: "waba-2", teams_tenant_id: "tenant-2" });
  });

  it("409: o tenant do Teams já é de outra organização", async () => {
    routes["PATCH /api/organizations/settings"] = () => respond({ error: "conflict" }, false, 409);
    render(<SettingsView section="integrations" />);
    await screen.findByDisplayValue("waba-1");

    fireEvent.click(screen.getByRole("button", { name: "save" }));
    expect(await screen.findByText("validation.teamsConflict")).toBeInTheDocument();
  });
});

describe("SettingsView — histórico", () => {
  it("não pede as definições e mostra o histórico", async () => {
    render(<SettingsView section="activity" />);

    expect(await screen.findByText("activity:org_1")).toBeInTheDocument();
    expect(mocks.fetch).not.toHaveBeenCalled();
    expect(mocks.stopLoading).toHaveBeenCalled();
  });
});
