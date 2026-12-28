import { beforeEach, describe, expect, it, vi } from "vitest";

/*
 * #301: uma organização registada pelo site começa sem canal de WhatsApp e
 * fica «à espera de ligação». Nada sai por WhatsApp até a DIGIK ligar o
 * canal na Administração; o resto da app funciona.
 */

const mocks = vi.hoisted(() => ({
  rows: [],
  inserted: null,
  updated: null,
  insertError: null,
  selected: null,
}));

/* Uma tabela `organization` mínima, só com o que o repositório usa. */
function fakeOrganizationTable() {
  const filters = [];
  const query = {
    select(columns) {
      mocks.selected = columns ?? null;
      return query;
    },
    eq(column, value) {
      filters.push((row) => row[column] === value);
      return query;
    },
    neq(column, value) {
      filters.push((row) => row[column] !== value);
      return query;
    },
    limit: () => query,
    async maybeSingle() {
      if (mocks.updated) return { data: mocks.updated, error: null };
      const row = mocks.rows.find((r) => filters.every((f) => f(r)));
      return { data: row ?? null, error: null };
    },
    insert([row]) {
      mocks.inserted = row;
      return {
        select: () => ({
          single: async () =>
            mocks.insertError
              ? { data: null, error: mocks.insertError }
              : { data: { id: 99, ...row }, error: null },
        }),
      };
    },
    update(patch) {
      const target = { ...patch };
      return {
        eq(column, value) {
          const row = mocks.rows.find((r) => r[column] === value);
          mocks.updated = row ? { ...row, ...target } : null;
          return query;
        },
      };
    },
  };
  return query;
}

vi.mock("@/lib/db/admin", () => ({
  getSupabaseAdminClient: () => ({ from: () => fakeOrganizationTable() }),
}));
vi.mock("@/lib/db/readAccess", () => ({
  getRepositoryReadClient: () => ({ from: () => fakeOrganizationTable() }),
}));

import {
  TEAMS_NOT_CONNECTED,
  TEAMS_TENANT_MISSING,
  WHATSAPP_NOT_CONNECTED,
  channelNotConnectedBody,
  channelPendingTextKey,
  hasTeamsChannel,
  hasWhatsappChannel,
  normalizeChannelId,
  whatsappNotConnectedBody,
} from "@/lib/whatsapp/channel";
import {
  channelBlock,
  whatsappChannelBlock,
} from "@/lib/services/broadcast/whatsappChannel";
import {
  createOrganization,
  getOrganizationChannels,
  setOrganizationWhatsappChannel,
} from "@/lib/repos/organizations/organizations.repo";
import {
  connectOrganizationTeams,
  connectOrganizationWhatsapp,
} from "@/lib/services/plans/platformAdmin.service";

const CHANNEL = "8cf69976-36a7-54e2-a60b-871c19b2d7c5";

beforeEach(() => {
  mocks.rows = [];
  mocks.inserted = null;
  mocks.updated = null;
  mocks.insertError = null;
});

describe("o canal da organização", () => {
  it("vazio, só com espaços ou ausente conta como «sem canal»", () => {
    expect(hasWhatsappChannel({ channel_id: null })).toBe(false);
    expect(hasWhatsappChannel({ channel_id: "   " })).toBe(false);
    expect(hasWhatsappChannel({})).toBe(false);
    expect(hasWhatsappChannel(null)).toBe(false);
    expect(hasWhatsappChannel({ channel_id: CHANNEL })).toBe(true);
    expect(normalizeChannelId(`  ${CHANNEL} `)).toBe(CHANNEL);
  });

  it("a resposta de bloqueio leva um código que o ecrã reconhece", () => {
    expect(whatsappNotConnectedBody().code).toBe(WHATSAPP_NOT_CONNECTED);
  });
});

describe("bloqueio à entrada das rotas de WhatsApp", () => {
  it("sem canal, devolve o corpo do 409", async () => {
    const body = await whatsappChannelBlock(7, {
      deps: { getOrganizationChannels: async () => ({ channel_id: null, teams_enabled: true }) },
    });
    expect(body).toEqual(whatsappNotConnectedBody());
  });

  it("com canal, deixa passar", async () => {
    const body = await whatsappChannelBlock(7, {
      deps: { getOrganizationChannels: async () => ({ channel_id: CHANNEL, teams_enabled: true }) },
    });
    expect(body).toBeNull();
  });
});

describe("criar uma organização", () => {
  it("sem canal fica com channel_id vazio (à espera de ligação)", async () => {
    const org = await createOrganization({ name: "Nova", ownerUserId: "u1" });
    expect(mocks.inserted.channel_id).toBeNull();
    expect(org.channel_id).toBeNull();
  });

  it("um canal só com espaços também fica vazio", async () => {
    await createOrganization({ name: "Nova", ownerUserId: "u1", channelId: "  " });
    expect(mocks.inserted.channel_id).toBeNull();
  });

  it("um canal que já é de outra organização é recusado com 409", async () => {
    mocks.rows = [{ id: 1, channel_id: CHANNEL }];
    await expect(
      createOrganization({ name: "Nova", ownerUserId: "u1", channelId: CHANNEL }),
    ).rejects.toMatchObject({ status: 409, code: "CHANNEL_TAKEN" });
    expect(mocks.inserted).toBeNull();
  });

  it("se a base de dados recusar o repetido (índice único), também dá 409", async () => {
    mocks.insertError = { code: "23505" };
    await expect(
      createOrganization({ name: "Nova", ownerUserId: "u1", channelId: CHANNEL }),
    ).rejects.toMatchObject({ status: 409, code: "CHANNEL_TAKEN" });
  });
});

describe("a DIGIK liga o WhatsApp na Administração", () => {
  it("grava o canal e o WABA e fica no histórico do cliente", async () => {
    const set = vi.fn(async () => ({ channel_id: CHANNEL, waba_id: "123456789" }));
    const audit = vi.fn();
    const result = await connectOrganizationWhatsapp({
      orgId: 7,
      channelId: ` ${CHANNEL.toUpperCase()} `,
      wabaId: "123456789",
      adminOrgId: 1,
      deps: { setOrganizationWhatsappChannel: set, recordSystemAuditEvent: audit },
    });

    expect(set).toHaveBeenCalledWith(7, { channelId: CHANNEL, wabaId: "123456789" });
    expect(result).toEqual({ channelId: CHANNEL, wabaId: "123456789" });
    expect(audit).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ action: "organization.whatsapp_connected" }),
    );
  });

  it("sem WABA não mexe no que o cliente já tenha posto", async () => {
    const set = vi.fn(async () => ({ channel_id: CHANNEL, waba_id: "555" }));
    await connectOrganizationWhatsapp({
      orgId: 7,
      channelId: CHANNEL,
      wabaId: "",
      adminOrgId: 1,
      deps: { setOrganizationWhatsappChannel: set, recordSystemAuditEvent: vi.fn() },
    });
    expect(set).toHaveBeenCalledWith(7, { channelId: CHANNEL });
  });

  it("recusa um canal que não é UUID e um WABA com letras, sem gravar", async () => {
    const set = vi.fn();
    const deps = { setOrganizationWhatsappChannel: set, recordSystemAuditEvent: vi.fn() };

    expect(
      await connectOrganizationWhatsapp({ orgId: 7, channelId: "abc", adminOrgId: 1, deps }),
    ).toEqual({ error: "INVALID_CHANNEL" });
    expect(
      await connectOrganizationWhatsapp({
        orgId: 7,
        channelId: CHANNEL,
        wabaId: "12ab",
        adminOrgId: 1,
        deps,
      }),
    ).toEqual({ error: "INVALID_WABA" });
    expect(set).not.toHaveBeenCalled();
  });

  it("um canal já usado noutra organização dá CHANNEL_TAKEN", async () => {
    mocks.rows = [{ id: 1, channel_id: CHANNEL }, { id: 7, channel_id: null }];
    const result = await connectOrganizationWhatsapp({
      orgId: 7,
      channelId: CHANNEL,
      adminOrgId: 1,
      deps: { setOrganizationWhatsappChannel, recordSystemAuditEvent: vi.fn() },
    });
    expect(result).toEqual({ error: "CHANNEL_TAKEN" });
  });

  it("voltar a gravar o mesmo canal na mesma organização é aceite", async () => {
    mocks.rows = [{ id: 7, channel_id: CHANNEL }];
    const org = await setOrganizationWhatsappChannel(7, { channelId: CHANNEL });
    expect(org.channel_id).toBe(CHANNEL);
  });
});

describe("o Teams da organização (#301)", () => {
  it("ligado = ativo e com o Tenant ID preenchido (#344)", () => {
    const TENANT = "11111111-2222-3333-4444-555555555555";
    expect(
      hasTeamsChannel({ teams_enabled: true, teams_tenant_id: TENANT }),
    ).toBe(true);
    expect(
      hasTeamsChannel({ teams_enabled: false, teams_tenant_id: TENANT }),
    ).toBe(false);
    for (const empty of [null, "", "   "]) {
      expect(
        hasTeamsChannel({ teams_enabled: true, teams_tenant_id: empty }),
      ).toBe(false);
    }
    /* Uma leitura que não pediu as colunas não bloqueia nada. */
    expect(hasTeamsChannel({})).toBe(true);
  });

  it("a recusa diz o motivo: por ligar, ou sem Tenant ID (#344)", () => {
    const code = (org) => channelNotConnectedBody("teams", org).code;
    expect(code({ teams_enabled: true, teams_tenant_id: null })).toBe(
      TEAMS_TENANT_MISSING,
    );
    /* Desligado e sem Tenant ID: primeiro é a DIGIK que tem de o ligar. */
    expect(code({ teams_enabled: false, teams_tenant_id: null })).toBe(
      TEAMS_NOT_CONNECTED,
    );
    expect(channelPendingTextKey(TEAMS_TENANT_MISSING)).toBe("TeamsTenant");
    expect(channelPendingTextKey(TEAMS_NOT_CONNECTED)).toBe("Teams");
    expect(channelPendingTextKey(WHATSAPP_NOT_CONNECTED)).toBe("Whatsapp");
    expect(channelPendingTextKey("OUTRO")).toBeNull();
    expect(channelPendingTextKey(undefined)).toBeNull();
  });

  it("sem Tenant ID, as rotas de Teams recusam; com ele, passam (#344)", async () => {
    const block = (tenant) =>
      channelBlock(7, "teams", {
        deps: {
          getOrganizationChannels: async () => ({
            channel_id: CHANNEL,
            teams_enabled: true,
            teams_tenant_id: tenant,
          }),
        },
      });
    expect((await block(null))?.code).toBe(TEAMS_TENANT_MISSING);
    expect(await block("tenant-1")).toBeNull();
  });

  it("a leitura dos canais pede o Tenant ID (#344)", async () => {
    mocks.rows = [{ id: 7 }];
    await getOrganizationChannels(7);
    expect(mocks.selected).toContain("teams_tenant_id");
  });

  it("sem Tenant ID, a DIGIK não consegue ligar o Teams (#344)", async () => {
    const set = vi.fn();
    const audit = vi.fn();
    const result = await connectOrganizationTeams({
      orgId: 7,
      adminOrgId: 1,
      deps: {
        getOrganizationChannels: async () => ({
          teams_enabled: false,
          teams_tenant_id: " ",
        }),
        setOrganizationTeamsEnabled: set,
        recordSystemAuditEvent: audit,
      },
    });
    expect(result).toEqual({ error: TEAMS_TENANT_MISSING });
    expect(set).not.toHaveBeenCalled();
    expect(audit).not.toHaveBeenCalled();
  });

  it("sem Teams, as rotas de Teams recusam e as de WhatsApp não", async () => {
    const deps = {
      getOrganizationChannels: async () => ({
        channel_id: CHANNEL,
        teams_enabled: false,
      }),
    };
    expect((await channelBlock(7, "teams", { deps }))?.code).toBe(
      TEAMS_NOT_CONNECTED,
    );
    expect(await channelBlock(7, "whatsapp", { deps })).toBeNull();
  });

  it("sem os dois canais, os dois recusam", async () => {
    const deps = {
      getOrganizationChannels: async () => ({
        channel_id: null,
        teams_enabled: false,
      }),
    };
    expect((await channelBlock(7, "teams", { deps }))?.code).toBe(
      TEAMS_NOT_CONNECTED,
    );
    expect((await channelBlock(7, "whatsapp", { deps }))?.code).toBe(
      WHATSAPP_NOT_CONNECTED,
    );
  });

  it("a DIGIK liga o Teams e fica no histórico do cliente", async () => {
    const set = vi.fn(async () => ({ id: 7, teams_enabled: true }));
    const audit = vi.fn();
    const result = await connectOrganizationTeams({
      orgId: 7,
      adminOrgId: 1,
      deps: {
        getOrganizationChannels: async () => ({
          teams_enabled: false,
          teams_tenant_id: "tenant-1",
        }),
        setOrganizationTeamsEnabled: set,
        recordSystemAuditEvent: audit,
      },
    });
    expect(set).toHaveBeenCalledWith(7, true);
    expect(result).toEqual({ teamsEnabled: true });
    expect(audit).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ action: "organization.teams_connected" }),
    );
  });

  it("uma organização que não existe dá ORG_NOT_FOUND", async () => {
    const result = await connectOrganizationTeams({
      orgId: 99,
      adminOrgId: 1,
      deps: {
        getOrganizationChannels: async () => null,
        setOrganizationTeamsEnabled: async () => null,
        recordSystemAuditEvent: vi.fn(),
      },
    });
    expect(result).toEqual({ error: "ORG_NOT_FOUND" });
  });
});
