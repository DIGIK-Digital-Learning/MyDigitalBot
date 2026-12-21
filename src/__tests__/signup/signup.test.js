import { describe, expect, it, vi } from "vitest";

/*
 * #246: registo de empresas pelo site. Sem palavra-passe no formulário (o
 * link do email leva a escolhê-la); uma empresa = uma organização; a
 * organização nasce na primeira entrada, com o email confirmado.
 */

/* Os testes passam as dependências; os módulos reais não são usados. */
vi.mock("@/lib/repos/signup/signup.repo", () => ({
  hasOrganizationMembership: vi.fn(),
  insertSignupOrganization: vi.fn(),
  isSignupDomainTaken: vi.fn(),
  sendSignupEmail: vi.fn(),
}));
vi.mock("@/lib/repos/organizations/organizationMembers.repo", () => ({
  findAuthUserIdByEmail: vi.fn(),
}));
vi.mock("@/lib/repos/plans/plans.repo", () => ({ getPlanByName: vi.fn() }));
vi.mock("@/lib/services/audit/recordAuditEvent", () => ({
  recordAuditEvent: vi.fn(),
}));
vi.mock("@/lib/email/mailjet", () => ({ sendEmail: vi.fn() }));

import {
  companyDomainOf,
  emailDomain,
  isPersonalEmailDomain,
} from "@/lib/auth/signupDomain";
import {
  ensureSignupOrganization,
  requestSignup,
  validateSignupInput,
} from "@/lib/services/signup/signup.service";

const ORIGIN = "https://www.mydigitalbot.com";
const NOW = new Date("2026-12-17T10:00:00Z");

function validInput(overrides = {}) {
  return {
    name: "Rita Costa",
    email: " Rita@Empresa-Nova.pt ",
    company: "Empresa Nova",
    country: "PT",
    locale: "pt",
    acceptTerms: true,
    ...overrides,
  };
}

function signupDeps(overrides = {}) {
  return {
    findAuthUserIdByEmail: vi.fn(async () => null),
    isSignupDomainTaken: vi.fn(async () => false),
    sendSignupEmail: vi.fn(async () => {}),
    ...overrides,
  };
}

describe("domínio do email", () => {
  it("os emails pessoais não contam como empresa", () => {
    expect(emailDomain("ana@Gmail.com")).toBe("gmail.com");
    expect(isPersonalEmailDomain("sapo.pt")).toBe(true);
    expect(companyDomainOf("ana@gmail.com")).toBeNull();
    expect(companyDomainOf("ana@empresa.pt")).toBe("empresa.pt");
  });
});

describe("validar o formulário", () => {
  it("aceita um registo completo e normaliza o email", () => {
    expect(validateSignupInput(validInput()).value).toMatchObject({
      email: "rita@empresa-nova.pt",
      company: "Empresa Nova",
      country: "PT",
    });
  });

  it("recusa campos em falta, país desconhecido e termos por aceitar", () => {
    expect(validateSignupInput(validInput({ email: "x" })).error).toBe("invalid_email");
    expect(validateSignupInput(validInput({ name: " " })).error).toBe("invalid_name");
    expect(validateSignupInput(validInput({ company: "" })).error).toBe("invalid_company");
    expect(validateSignupInput(validInput({ country: "ZZ" })).error).toBe("invalid_country");
    expect(validateSignupInput(validInput({ acceptTerms: "true" })).error).toBe(
      "terms_required",
    );
  });
});

describe("pedir o registo", () => {
  it("envia o email com o link para escolher a palavra-passe e os dados da empresa", async () => {
    const deps = signupDeps();
    const result = await requestSignup(validInput(), { origin: ORIGIN, now: NOW, deps });

    expect(result).toEqual({ ok: true });
    const sent = deps.sendSignupEmail.mock.calls[0][0];
    expect(sent.email).toBe("rita@empresa-nova.pt");
    expect(sent.redirectTo).toBe(
      "https://www.mydigitalbot.com/pt/reset/confirm?signup=1&next=%2Fpt%2Fdashboard",
    );
    expect(sent.data).toEqual({
      full_name: "Rita Costa",
      signup: {
        company: "Empresa Nova",
        country: "PT",
        locale: "pt",
        termsAcceptedAt: NOW.toISOString(),
      },
    });
  });

  it("uma empresa que já tem conta é recusada (os colegas entram por convite)", async () => {
    const deps = signupDeps({ isSignupDomainTaken: vi.fn(async () => true) });
    const result = await requestSignup(validInput(), { origin: ORIGIN, deps });

    expect(result).toEqual({ error: "domain_taken" });
    expect(deps.isSignupDomainTaken).toHaveBeenCalledWith("empresa-nova.pt");
    expect(deps.sendSignupEmail).not.toHaveBeenCalled();
  });

  it("um email pessoal não passa pela regra do domínio", async () => {
    const deps = signupDeps({ isSignupDomainTaken: vi.fn(async () => true) });
    const result = await requestSignup(validInput({ email: "rita@gmail.com" }), {
      origin: ORIGIN,
      deps,
    });

    expect(result).toEqual({ ok: true });
    expect(deps.isSignupDomainTaken).not.toHaveBeenCalled();
    expect(deps.sendSignupEmail).toHaveBeenCalled();
  });

  it("se o email já tem conta, responde igual e não envia nada", async () => {
    const deps = signupDeps({ findAuthUserIdByEmail: vi.fn(async () => "u-1") });
    const result = await requestSignup(validInput(), { origin: ORIGIN, deps });

    expect(result).toEqual({ ok: true });
    expect(deps.sendSignupEmail).not.toHaveBeenCalled();
  });

  it("em inglês, o link volta às páginas em inglês", async () => {
    const deps = signupDeps();
    await requestSignup(validInput({ locale: "en" }), { origin: ORIGIN, deps });
    expect(deps.sendSignupEmail.mock.calls[0][0].redirectTo).toContain("/en/reset/confirm");
  });
});

function confirmedUser(overrides = {}) {
  return {
    id: "u-1",
    email: "rita@empresa-nova.pt",
    email_confirmed_at: "2026-12-17T10:05:00Z",
    user_metadata: {
      full_name: "Rita Costa",
      signup: { company: "Empresa Nova", country: "ES", locale: "pt" },
    },
    ...overrides,
  };
}

function ensureDeps(overrides = {}) {
  return {
    hasOrganizationMembership: vi.fn(async () => false),
    isSignupDomainTaken: vi.fn(async () => false),
    getPlanByName: vi.fn(async () => ({ id: 2, name: "Demo" })),
    insertSignupOrganization: vi.fn(async () => ({
      organization: { id: 501, name: "Empresa Nova" },
    })),
    recordAuditEvent: vi.fn(async () => {}),
    sendEmail: vi.fn(async () => ({ sent: true })),
    ...overrides,
  };
}

describe("criar a organização na primeira entrada", () => {
  it("cria a Demo sem canais, com a pessoa como dona e o domínio guardado", async () => {
    const deps = ensureDeps();
    const result = await ensureSignupOrganization(confirmedUser(), { now: NOW, deps });

    expect(result).toEqual({ organization: { id: 501, name: "Empresa Nova" } });
    expect(deps.insertSignupOrganization).toHaveBeenCalledWith({
      name: "Empresa Nova",
      ownerUserId: "u-1",
      planId: 2,
      planStartedAt: NOW.toISOString(),
      locale: "pt",
      phoneCountryCode: "+34",
      signupDomain: "empresa-nova.pt",
    });
    expect(deps.recordAuditEvent).toHaveBeenCalledWith(
      { orgId: 501, user: { id: "u-1", email: "rita@empresa-nova.pt" } },
      expect.objectContaining({ action: "organization.created" }),
    );
  });

  it("não faz nada sem o email confirmado, fora do registo ou com organização", async () => {
    const deps = ensureDeps();
    expect(
      await ensureSignupOrganization(confirmedUser({ email_confirmed_at: null }), { deps }),
    ).toBeNull();
    expect(
      await ensureSignupOrganization(confirmedUser({ user_metadata: {} }), { deps }),
    ).toBeNull();

    const member = ensureDeps({ hasOrganizationMembership: vi.fn(async () => true) });
    expect(await ensureSignupOrganization(confirmedUser(), { deps: member })).toBeNull();

    expect(deps.insertSignupOrganization).not.toHaveBeenCalled();
    expect(member.insertSignupOrganization).not.toHaveBeenCalled();
  });

  it("recarregar ao mesmo tempo não cria duas (a base de dados recusa a segunda)", async () => {
    const deps = ensureDeps({
      insertSignupOrganization: vi.fn(async () => ({ duplicate: true })),
    });
    expect(await ensureSignupOrganization(confirmedUser(), { deps })).toBeNull();
    expect(deps.recordAuditEvent).not.toHaveBeenCalled();
  });

  it("se um colega da mesma empresa se registou entretanto, não cria", async () => {
    const deps = ensureDeps({ isSignupDomainTaken: vi.fn(async () => true) });
    expect(await ensureSignupOrganization(confirmedUser(), { deps })).toEqual({
      error: "domain_taken",
    });
    expect(deps.insertSignupOrganization).not.toHaveBeenCalled();
  });

  it("com email pessoal não guarda domínio", async () => {
    const deps = ensureDeps();
    await ensureSignupOrganization(confirmedUser({ email: "rita@gmail.com" }), { deps });
    expect(deps.isSignupDomainTaken).not.toHaveBeenCalled();
    expect(deps.insertSignupOrganization.mock.calls[0][0].signupDomain).toBeNull();
  });
});

describe("emails do registo (#248 parte 2)", () => {
  const options = (deps, extra = {}) => ({
    now: NOW,
    appUrl: "https://staging.example.test/",
    notifyEmail: "geral@digik.pt",
    deps,
    ...extra,
  });

  it("envia as boas-vindas ao dono e o aviso à DIGIK, com links para o site certo", async () => {
    const deps = ensureDeps();
    await ensureSignupOrganization(confirmedUser(), options(deps));

    expect(deps.sendEmail).toHaveBeenCalledTimes(2);
    const [welcome, notice] = deps.sendEmail.mock.calls.map((c) => c[0]);

    expect(welcome.to).toEqual({ email: "rita@empresa-nova.pt", name: "Rita Costa" });
    expect(welcome.subject).toBe("Boas-vindas ao MyDigitalBot, Empresa Nova");
    expect(welcome.html).toContain("https://staging.example.test/pt/dashboard");
    expect(welcome.text).toContain("7 dias");
    expect(welcome.customId).toBe("signup-welcome-501");

    expect(notice.to).toEqual({ email: "geral@digik.pt" });
    expect(notice.replyTo).toBe("rita@empresa-nova.pt");
    expect(notice.subject).toBe(
      "[MyDigitalBot] Nova organização à espera de WhatsApp e Teams: Empresa Nova",
    );
    expect(notice.html).toContain("https://staging.example.test/pt/platform-admin");
    expect(notice.text).toContain("País: Espanha");
  });

  it("em inglês, as boas-vindas vão em inglês e o aviso à DIGIK em português", async () => {
    const deps = ensureDeps();
    const user = confirmedUser();
    user.user_metadata.signup.locale = "en";
    await ensureSignupOrganization(user, options(deps));

    const [welcome, notice] = deps.sendEmail.mock.calls.map((c) => c[0]);
    expect(welcome.subject).toBe("Welcome to MyDigitalBot, Empresa Nova");
    expect(welcome.html).toContain("/en/dashboard");
    expect(notice.text).toContain("Língua: Inglês");
  });

  it("o nome da empresa não entra como HTML", async () => {
    const deps = ensureDeps({
      insertSignupOrganization: vi.fn(async () => ({
        organization: { id: 9, name: "<b>Má</b> & Cia" },
      })),
    });
    await ensureSignupOrganization(confirmedUser(), options(deps));

    for (const [mail] of deps.sendEmail.mock.calls) {
      expect(mail.html).not.toContain("<b>Má</b>");
      expect(mail.html).toContain("&lt;b&gt;Má&lt;/b&gt; &amp; Cia");
    }
  });

  it("sem SIGNUP_NOTIFY_EMAIL só envia as boas-vindas", async () => {
    const deps = ensureDeps();
    await ensureSignupOrganization(confirmedUser(), options(deps, { notifyEmail: "" }));
    expect(deps.sendEmail).toHaveBeenCalledTimes(1);
  });

  it("se o Mailjet falhar, a organização fica criada e o segundo email tenta na mesma", async () => {
    const deps = ensureDeps({
      sendEmail: vi.fn(async () => {
        throw new Error("Mailjet down");
      }),
    });
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await ensureSignupOrganization(confirmedUser(), options(deps));
    spy.mockRestore();

    expect(result).toEqual({ organization: { id: 501, name: "Empresa Nova" } });
    expect(deps.sendEmail).toHaveBeenCalledTimes(2);
  });

  it("não envia nada quando não cria a organização", async () => {
    const deps = ensureDeps({
      insertSignupOrganization: vi.fn(async () => ({ duplicate: true })),
    });
    await ensureSignupOrganization(confirmedUser(), options(deps));
    expect(deps.sendEmail).not.toHaveBeenCalled();
  });
});
