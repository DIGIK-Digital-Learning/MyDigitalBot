// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";
import * as users from "@/lib/repos/users/user.repo";
import * as organizations from "@/lib/repos/organizations/organizations.repo";
import * as assistants from "@/lib/repos/assistants/assistants.repo";
import * as threads from "@/lib/repos/conversations/threads.repo";
import * as messages from "@/lib/repos/conversations/messages.repo";
import * as installations from "@/lib/repos/teams/teamsInstallations.repo";
import * as openai from "@/lib/services/openai/openaiResponses.service";
import * as readChain from "@/lib/services/broadcast/readChains/processReadChainAfterRead";
import * as questions from "@/lib/services/questions/handleQuestionReply";
import * as weekly from "@/lib/services/plans/collaboratorWeeklyLimit";
import * as plan from "@/lib/services/plans/planExpiredNotice";
import * as language from "@/lib/services/bot/conversationLanguage";
import * as connection from "@/lib/services/teams/teamsConnection";
import * as assistantSwitch from "@/lib/services/teams/teamsAssistantSwitch";
import * as channelPost from "@/lib/services/teams/channelPostContext";
import * as audit from "@/lib/services/audit/recordAuditEvent";
import * as reply from "@/lib/teams/sendReply";
import * as members from "@/lib/teams/members";
import * as guards from "@/lib/auth/guards";
import { BOT_TEXTS } from "@/lib/bot/botTexts";
import { createTrace } from "../utils/webhookTrace";

/*
 * Comportamento completo do webhook do Teams, cenário a cenário. As sequências
 * gravadas em __snapshots__ foram tiradas da route antiga, antes de ser
 * dividida: não se atualizam para fazer passar uma reorganização. Os textos
 * das respostas e a leitura da língua mudaram de propósito na #345.
 */

vi.mock("@supabase/supabase-js", () => ({ createClient: vi.fn(() => ({})) }));
vi.mock("@/lib/openai/client", () => ({ openai: {} }));
vi.mock("@/lib/repos/users/user.repo");
vi.mock("@/lib/repos/organizations/organizations.repo");
vi.mock("@/lib/repos/assistants/assistants.repo");
vi.mock("@/lib/repos/conversations/threads.repo");
vi.mock("@/lib/repos/conversations/messages.repo");
vi.mock("@/lib/repos/teams/teamsInstallations.repo");
vi.mock("@/lib/services/openai/openaiResponses.service");
vi.mock("@/lib/services/broadcast/readChains/processReadChainAfterRead");
vi.mock("@/lib/services/questions/handleQuestionReply");
vi.mock("@/lib/services/plans/collaboratorWeeklyLimit");
vi.mock("@/lib/services/plans/planExpiredNotice");
vi.mock("@/lib/services/bot/conversationLanguage");
vi.mock("@/lib/services/teams/teamsConnection");
vi.mock("@/lib/services/teams/teamsAssistantSwitch", async (original) => ({
  ...(await original()),
  handleTeamsAssistantSwitch: vi.fn(),
}));
vi.mock("@/lib/services/teams/channelPostContext");
vi.mock("@/lib/services/audit/recordAuditEvent");
vi.mock("@/lib/teams/sendReply");
vi.mock("@/lib/teams/members");
vi.mock("@/lib/auth/guards", async (original) => ({
  ...(await original()),
  requireValidTeamsRequest: vi.fn(),
}));

const { GET, OPTIONS, POST } = await import("@/app/api/teams/messages/route");

const ORG = { id: 1, name: "Org" };
const USER = {
  id: 42, name: "Ana", organization_id: 1, assistant_id: 7, teams_from_id: "29:ana",
};
const ASSISTANT = { id: 7, organization_id: 1, name: "Assistente" };
const THREAD = { id: 70, assistant_id: 7, scope: "user", openai_conversation_id: "conv-1" };
const GROUP_THREAD = { ...THREAD, id: 80, scope: "group" };
const LEGACY = { ...THREAD, openai_conversation_id: null, ai_thread_id: "thread_x" };
const MODULES = [
  users, organizations, assistants, threads, messages, installations, openai,
  readChain, questions, weekly, plan, language, connection, assistantSwitch,
  channelPost, audit, reply, members, guards,
];

const trace = createTrace();
let answers;

const activity = (fields = {}) => ({
  type: "message",
  id: "act-1",
  text: "Olá, preciso de ajuda",
  serviceUrl: "https://smba.test/",
  from: { id: "29:ana", aadObjectId: "aad-1" },
  conversation: { id: "chat-1", conversationType: "personal" },
  channelData: { tenant: { id: "tenant-1" } },
  ...fields,
});

const group = (fields = {}) =>
  activity({
    text: "<at>MyDigitalBot</at> qual é o horário?",
    recipient: { id: "28:bot", name: "MyDigitalBot" },
    entities: [
      {
        type: "mention",
        text: "<at>MyDigitalBot</at>",
        mentioned: { id: "28:bot", name: "MyDigitalBot" },
      },
    ],
    conversation: { id: "group-1", conversationType: "channel", name: "Conversa" },
    channelData: {
      tenant: { id: "tenant-1" },
      team: { id: "team-1", aadGroupId: "aad-team", name: "Equipa" },
      channel: { id: "canal-1", name: "Geral" },
    },
    ...fields,
  });

async function deliver(body) {
  const response = await POST(
    new Request("http://localhost/api/teams/messages", {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

  trace.add("resposta", [response.status, await response.text()]);

  return trace.lines();
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-22T10:00:00Z") });
  trace.reset();
  trace.followConsole();

  answers = {
    requireValidTeamsRequest: {},
    getOrganizationByTeamsTenantId: ORG,
    getUserByAadObjectId: USER,
    getUserById: USER,
    linkTeamsUserByEmail: { linked: false, reason: "no_email" },
    withConversationLanguage: (user) => user,
    checkCollaboratorPlanActive: { allowed: true },
    handleTeamsAssistantSwitch: { handled: false },
    getAssistantById: ASSISTANT,
    getFirstAssistantInOrg: ASSISTANT,
    getGroupInstallationForConversation: { organization_id: 1, assistant_id: 7 },
    getUserThreadForChannel: THREAD,
    getGroupThreadForConversation: GROUP_THREAD,
    getChannelPostContext: [{ type: "message", role: "assistant", content: "Publicação" }],
    getMessagesInThread: [
      { role: "user", content: " antiga " },
      { role: "assistant", content: "resposta antiga" },
      { role: "system", content: "fora" },
      { role: "user", content: "  " },
    ],
    createConversation: { id: "conv-new" },
    createThread: ({ scope, assistantId }) => ({
      id: 90, assistant_id: assistantId, scope, openai_conversation_id: "conv-new",
    }),
    setThreadConversationId: (id, conversationId) => ({
      ...LEGACY, id, openai_conversation_id: conversationId,
    }),
    handleQuestionReply: { handled: false },
    claimCollaboratorWeeklyMessage: { allowed: true },
    generateAssistantResponse: { aiResponse: " Resposta da IA " },
    sendReply: { ok: true, id: "sent-1" },
    markTeamsMessagesReadUpTo: [],
    getRecentQuestionMessagesForUser: [{ message_id: "card-9" }],
    upsertPersonalInstallation: { id: 5 },
    getTeamName: "Equipa da Microsoft",
  };

  for (const mocked of MODULES) trace.follow(mocked, answers);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const run = (cases, make = activity) =>
  it.each(cases)("%s", async (_name, fields, overrides = {}) => {
    Object.assign(answers, overrides);
    expect(await deliver(make(fields))).toMatchSnapshot();
  });

describe("receção", () => {
  it("GET e OPTIONS", async () => {
    expect(await (await GET()).json()).toEqual({ status: 200 });
    const options = await OPTIONS();
    expect([options.status, options.headers.get("allow")]).toEqual([
      204, "GET, POST, OPTIONS",
    ]);
  });

  it.each([["JSON inválido", "{x"], ["lista", "[]"], ["vazio", "null"], ["texto", '"a"']])(
    "%s é recusado",
    async (_name, body) => {
      expect(await deliver(body)).toMatchSnapshot();
    },
  );

  it("pedido que não vem da Microsoft", async () => {
    answers.requireValidTeamsRequest = () => ({
      error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    });
    expect(await deliver(activity())).toMatchSnapshot();
  });

  run([
    ["outro tipo de atividade", { type: "typing" }],
    ["mensagem vazia", { text: "   " }],
    ["mensagem sem texto", { text: undefined }],
    ["erro inesperado", {}, { getOrganizationByTeamsTenantId: new Error("sem base") }],
    ["instalação removida", { type: "installationUpdate", action: "remove" }],
    ["instalação removida sem tenant", {
      type: "installationUpdate", action: "remove", channelData: null,
    }],
    ["tenant dentro da conversa", {
      type: "installationUpdate", action: "remove", channelData: null,
      conversation: { id: "chat-1", tenantId: "tenant-2" },
    }],
  ]);
});

describe("comandos", () => {
  run([
    ["ajuda", { text: "--help" }],
    ["estado", { text: "/status" }],
    ["quem sou", { text: "!whoami" }],
    ["quem sou sem dados", { text: "--whoami", from: {}, channelData: null }],
    ["send", { text: "--send" }],
    ["desconhecido", { text: "--nada algo" }],
    ["ligar", { text: "--connect" }],
    ["ligar sem tenant", { text: "--connect", channelData: null }],
    ["ligar sem organização", { text: "--connect" }, { getOrganizationByTeamsTenantId: null }],
    ["ligar com dados em falta", { text: "--connect", from: {}, serviceUrl: undefined }],
    ["ligar sem utilizador", { text: "--connect" }, { getUserByAadObjectId: null }],
    ["ligar com utilizador de outra organização", { text: "--connect" }, {
      getUserByAadObjectId: { ...USER, organization_id: 2 },
    }],
    ["ligar com assistente de outra organização", { text: "--connect" }, {
      getAssistantById: { ...ASSISTANT, organization_id: 2 },
    }],
    ["ligar quando a gravação do utilizador falha", { text: "--connect" }, {
      updateUser: new Error("x"),
    }],
  ]);

  const none = { getUserByAadObjectId: null };
  describe("registar", () => {
    run([
      ["sem email", { text: "--register" }],
      ["sem tenant", { text: "--register a@b.pt", channelData: null }],
      ["sem ids do Teams", { text: "--register a@b.pt", from: {} }],
      ["sem conversa", { text: "--register a@b.pt", serviceUrl: undefined }],
      ["sem organização", { text: "--register a@b.pt" }, { getOrganizationByTeamsTenantId: null }],
      ["conta já ligada", { text: "--register=a@b.pt" }],
      ["conta ligada noutra organização", { text: "--register a@b.pt" }, {
        getUserByAadObjectId: { ...USER, organization_id: 2 },
      }],
      ["conta não encontrada", { text: "--register a@b.pt" }, none],
      ["email da Microsoft encontrado", { text: "--register" }, {
        ...none, linkTeamsUserByEmail: { linked: true, user: USER },
      }],
      ["num grupo", {
        text: "--register", conversation: { id: "group-1", conversationType: "channel" },
      }, none],
      ["o email escrito no comando não conta", { text: "--register a@b.pt" }, {
        ...none, getUserByEmail: { id: 42 },
      }],
    ]);
  });

  describe("voltar a ligar", () => {
    const text = "--reconnect a@b.pt";
    run([
      ["sem email", { text: "--reconnect" }],
      ["sem tenant", { text, channelData: null }],
      ["sem ids do Teams", { text, from: {} }],
      ["sem conversa", { text, conversation: {} }],
      ["sem organização", { text }, { getOrganizationByTeamsTenantId: null }],
      ["email repetido", { text }, {
        getUserByEmail: Object.assign(new Error("dup"), { code: "AMBIGUOUS_EMAIL_TENANT" }),
      }],
      ["procura do email falha", { text }, { getUserByEmail: new Error("base") }],
      ["email desconhecido", { text }, { getUserByEmail: null }],
      ["email de outra organização", { text }, {
        getUserByEmail: 42, getUserById: { ...USER, organization_id: 2 },
      }],
      ["conta por ligar", { text }, { getUserByEmail: 42, getUserByAadObjectId: null }],
      ["conta ligada", { text }, { getUserByEmail: { id: 42 } }],
      ["gravação falha", { text }, { getUserByEmail: 42, updateUser: new Error("x") }],
    ]);
  });
});

describe("quem escreveu", () => {
  run([
    ["tenant sem organização", {}, { getOrganizationByTeamsTenantId: null }],
    ["tenant sem organização, Teams em inglês", { locale: "en-US" }, {
      getOrganizationByTeamsTenantId: null,
    }],
    ["sem AAD", { from: { id: "29:ana" } }],
    ["ligado pelo email", {}, {
      getUserByAadObjectId: null, linkTeamsUserByEmail: { linked: true, user: USER },
    }],
    ["por ligar", {}, { getUserByAadObjectId: null }],
    ["por ligar, escreve em inglês", { text: "Hello, can you please help me with this?" }, {
      getUserByAadObjectId: null,
    }],
    ["de outra organização", {}, { getUserByAadObjectId: { ...USER, organization_id: 2 } }],
    ["plano terminado com aviso", {}, {
      checkCollaboratorPlanActive: { allowed: false, notice: "Terminou" },
    }],
    ["plano terminado sem aviso", {}, { checkCollaboratorPlanActive: { allowed: false } }],
    ["toque num cartão não muda a língua", { value: { x: 1 } }],
  ]);
});

describe("troca de assistente", () => {
  const menu = (args) => async ({ send }) => {
    trace.add("envio", [await send(args)]);
    return { handled: true };
  };

  run([
    ["por palavra", { text: "assistentes" }, {
      handleTeamsAssistantSwitch: menu({ text: "Escolhe", attachments: [{ a: 1 }] }),
    }],
    ["por comando, só com cartão", { text: "--assistentes" }, {
      handleTeamsAssistantSwitch: menu({ attachments: [{ a: 1 }] }),
    }],
  ]);

  it("por comando num grupo", async () => {
    expect(
      await deliver(group({ text: "<at>MyDigitalBot</at> --assistentes" })),
    ).toMatchSnapshot();
  });
});

describe("conversa pessoal", () => {
  run([
    ["existente", {}],
    ["nova", {}, { getUserThreadForChannel: null }],
    ["nova sem id da OpenAI", {}, { getUserThreadForChannel: null, createConversation: {} }],
    ["fio antigo migrado", {}, { getUserThreadForChannel: LEGACY }],
    ["fio antigo sem histórico", {}, { getUserThreadForChannel: LEGACY, getMessagesInThread: null }],
    ["fio antigo que não migra", {}, { getUserThreadForChannel: LEGACY, createConversation: null }],
    ["fio de outro assistente", {}, { getUserThreadForChannel: { ...THREAD, assistant_id: 8 } }],
    ["fio novo com outro assistente", {}, {
      getUserThreadForChannel: null, createThread: { ...THREAD, assistant_id: 8 },
    }],
    ["sem assistente", {}, { getUserByAadObjectId: { ...USER, assistant_id: null } }],
    ["assistente apagado", {}, { getAssistantById: null }],
    ["assistente com org_id", {}, { getAssistantById: { id: 7, org_id: 1 } }],
    ["limite semanal com aviso", {}, {
      claimCollaboratorWeeklyMessage: { allowed: false, notice: "Chega" },
    }],
    ["limite semanal sem aviso", {}, { claimCollaboratorWeeklyMessage: { allowed: false } }],
    ["resposta vazia", {}, { generateAssistantResponse: null }],
    ["envio falhado", {}, { sendReply: { ok: false } }],
    ["envio sem resposta", {}, { sendReply: undefined }],
    ["atividade sem id", { id: undefined }],
  ]);
});

describe("perguntas", () => {
  const answered = async (args) => {
    trace.add("conversa da pergunta", [await args.resolveThread({})]);
    trace.add("limite", [await args.claimWeeklyMessage({ kind: "question" })]);
    trace.add("envio", [await args.sendText("Certo!")]);
    return { handled: true };
  };
  const tap = { action: "mdbQuestionOption", optionIndex: 1 };

  run([
    ["texto", {}, { handleQuestionReply: answered }],
    ["toque com referência", { value: tap, replyToId: "card-1" }, { handleQuestionReply: answered }],
    ["toque sem referência", { value: tap }, { handleQuestionReply: answered }],
    ["toque sem perguntas recentes", { value: tap }, {
      handleQuestionReply: answered, getRecentQuestionMessagesForUser: [],
    }],
  ]);
});

describe("grupos e canais", () => {
  run([
    ["menção num canal", {}],
    ["menção num chat de grupo", {
      conversation: { id: "group-1", conversationType: "groupChat" }, channelData: { tenant: { id: "tenant-1" } },
    }],
    ["fio novo leva a publicação", {}, { getGroupThreadForConversation: null }],
    ["sem instalação", {}, { getGroupInstallationForConversation: null }],
    ["sem instalação nem assistentes", {}, {
      getGroupInstallationForConversation: null, getFirstAssistantInOrg: null,
    }],
    ["instalação de outra organização", {}, {
      getGroupInstallationForConversation: { organization_id: 2, assistant_id: 7 },
    }],
    ["fio que não é de grupo", {}, { getGroupThreadForConversation: THREAD }],
    ["fio novo que não é de grupo", {}, {
      getGroupThreadForConversation: null, createThread: THREAD,
    }],
    ["fio antigo de grupo", {}, {
      getGroupThreadForConversation: { ...LEGACY, scope: "group" },
      setThreadConversationId: { ...GROUP_THREAD, openai_conversation_id: "conv-new" },
    }],
    ["só a menção", { text: "<at>MyDigitalBot</at>" }],
  ], group);
});

describe("lidas", () => {
  const receipt = {
    type: "event", name: "application/vnd.microsoft.readReceipt", text: undefined,
    value: { lastReadMessageId: "sent-9" },
  };
  const chained = [
    { id: 1 },
    { id: 2, message_chain_id: "c" },
    { id: 3, message_chain_id: "d" },
  ];

  run([
    ["num grupo", { ...receipt, conversation: { id: "g", conversationType: "groupChat" } }],
    ["sem organização", receipt, { getOrganizationByTeamsTenantId: null }],
    ["sem utilizador", receipt, { getUserByAadObjectId: null }],
    ["sem mensagem", { ...receipt, value: null }],
    ["com passos de sequência", receipt, { markTeamsMessagesReadUpTo: chained }],
    ["com um passo que falha", receipt, {
      markTeamsMessagesReadUpTo: chained,
      processReadChainAfterRead: (message) => {
        if (message.id === 2) throw new Error("passo");
      },
    }],
  ]);
});

describe("instalação pessoal", () => {
  const add = { type: "installationUpdate", action: "add", text: undefined };

  run([
    ["ligada", add],
    ["com outro id do Teams", add, { getUserByAadObjectId: { ...USER, teams_from_id: "29:x" } }],
    ["id do Teams que não grava", add, {
      getUserByAadObjectId: { ...USER, teams_from_id: "29:x" }, updateUser: new Error("x"),
    }],
    ["dados em falta", { ...add, from: {} }],
    ["sem organização", { ...add, locale: "en-GB" }, { getOrganizationByTeamsTenantId: null }],
    ["por ligar", add, { getUserByAadObjectId: null }],
    ["ligada pelo email", add, {
      getUserByAadObjectId: null, linkTeamsUserByEmail: { linked: true, user: USER },
    }],
    ["assistente de outra organização", add, { getAssistantById: { ...ASSISTANT, organization_id: 2 } }],
  ]);
});

describe("instalação num grupo", () => {
  const add = { type: "installationUpdate", action: "add", text: undefined };

  run([
    ["canal novo", add, { getGroupThreadForConversation: null }],
    ["chat de grupo", {
      ...add, conversation: { id: "g-1", conversationType: "groupChat", name: "Vendas" },
      channelData: { tenant: { id: "tenant-1" } },
    }],
    ["marcado só como grupo", { ...add, conversation: { id: "g-1", isGroup: true } }],
    ["canal com o nome da equipa", {
      ...add, channelData: { tenant: { id: "tenant-1" }, team: { name: "Equipa" }, channel: { name: "Equipa" } },
    }],
    ["nome pedido à Microsoft", {
      ...add, conversation: { id: "g-1", conversationType: "channel" },
      channelData: { tenant: { id: "tenant-1" }, team: { id: "team-1" } },
    }],
    ["sem nome", {
      ...add, conversation: { id: "g-1", conversationType: "channel" },
      channelData: { tenant: { id: "tenant-1" } },
    }, { getTeamName: undefined }],
    ["reinstalada", add, {
      getTeamsInstallationByConversation: { organization_id: 1, assistant_id: 7, name: "Meu grupo" },
    }],
    ["reinstalada sem assistente nem nome", add, {
      getTeamsInstallationByConversation: { organization_id: 1 },
    }],
    ["instalada antes noutra organização", add, {
      getTeamsInstallationByConversation: { organization_id: 2, assistant_id: 9, name: "Outro" },
    }],
    ["dados em falta", { ...add, serviceUrl: undefined }],
    ["sem organização", add, { getOrganizationByTeamsTenantId: null }],
    ["sem assistentes", add, { getFirstAssistantInOrg: null }],
    ["assistente de outra organização", add, {
      getFirstAssistantInOrg: { ...ASSISTANT, organization_id: 2 },
    }],
    ["fio de outro assistente", add, { getGroupThreadForConversation: { ...GROUP_THREAD, assistant_id: 8 } }],
    ["fio pessoal", add, { getGroupThreadForConversation: THREAD }],
    ["fio novo de outro assistente", add, {
      getGroupThreadForConversation: null, createThread: { ...GROUP_THREAD, assistant_id: 8 },
    }],
    ["fio novo pessoal", add, { getGroupThreadForConversation: null, createThread: THREAD }],
    ["fio antigo", add, {
      getGroupThreadForConversation: { ...LEGACY, scope: "group" },
      setThreadConversationId: GROUP_THREAD,
    }],
  ], group);
});

/* #345: a língua das respostas e o passo seguinte. */
describe("língua das respostas", () => {
  beforeEach(() => reply.sendReply.mockClear());

  const EN_ORG = { ...ORG, locale: "en" };
  const PT_ORG = { ...ORG, locale: "pt" };
  const replies = () => reply.sendReply.mock.calls.map(([, text]) => text);
  const install = { type: "installationUpdate", action: "add", text: undefined };
  const inGroup = { conversation: { id: "group-1", conversationType: "channel" } };

  const STEPS = [
    ["--help", { text: "--help" }, {}, "teamsHelp"],
    ["--status", { text: "--status" }, {}, "teamsStatus"],
    ["--send", { text: "--send" }, {}, "teamsWelcome"],
    ["--connect", { text: "--connect" }, {}, "teamsConnected"],
    ["--connect sem dados", { text: "--connect", from: {} }, {}, "teamsActivityIncomplete"],
    ["--register", { text: "--register" }, {}, "teamsRegistered"],
    ["--register sem dados", { text: "--register", from: {} }, {}, "teamsActivityIncomplete"],
    ["--register noutra empresa", { text: "--register" }, {
      getUserByAadObjectId: { ...USER, organization_id: 2 },
    }, "teamsLinkedElsewhere"],
    ["--reconnect sem email", { text: "--reconnect" }, {}, "teamsReconnectUsage"],
    ["--reconnect sem autorização", { text: "--reconnect a@b.pt" }, {
      getUserByEmail: 42, getUserByAadObjectId: null,
    }, "teamsReconnectNotAllowed"],
    ["instalação", install, {}, "teamsInstallDone"],
    ["instalação sem dados", { ...install, from: {} }, {}, "teamsActivityIncomplete"],
    ["instalação num canal", { ...install, ...inGroup }, {}, "teamsAddedToChannel"],
    ["mensagem sem AAD", { from: { id: "29:ana" } }, {}, "teamsMessageUnreadable"],
  ];

  it.each(STEPS)(
    "%s: segue a organização, mesmo com o Teams noutra língua",
    async (_name, fields, overrides, key) => {
      Object.assign(answers, overrides, { getOrganizationByTeamsTenantId: PT_ORG });
      await deliver(activity({ ...fields, locale: "en-US" }));
      expect(replies()).toEqual([BOT_TEXTS.pt[key]]);

      reply.sendReply.mockClear();
      answers.getOrganizationByTeamsTenantId = EN_ORG;
      await deliver(activity({ ...fields, locale: "pt-PT" }));
      expect(replies()).toEqual([BOT_TEXTS.en[key]]);
    },
  );

  it("a língua do colaborador passa à frente da da organização", async () => {
    Object.assign(answers, {
      getOrganizationByTeamsTenantId: PT_ORG,
      getUserByAadObjectId: { ...USER, locale: "en" },
    });
    await deliver(activity({ text: "--status" }));
    expect(replies()).toEqual([BOT_TEXTS.en.teamsStatus]);
  });

  it("sem organização usa a língua do Teams", async () => {
    answers.getOrganizationByTeamsTenantId = null;
    await deliver(activity({ text: "--connect", locale: "en-US" }));
    await deliver(activity({ text: "--connect", locale: "pt-PT" }));
    expect(replies()).toEqual([
      BOT_TEXTS.en.teamsOrgNotConnected,
      BOT_TEXTS.pt.teamsOrgNotConnected,
    ]);
  });

  it("se a base de dados falhar, --status responde na mesma", async () => {
    answers.getOrganizationByTeamsTenantId = new Error("sem base");
    await deliver(activity({ text: "--status", locale: "pt-PT" }));
    expect(replies()).toEqual([BOT_TEXTS.pt.teamsStatus]);
  });

  it("os textos do Teams só dizem «tenant» no nome do identificador", () => {
    for (const texts of Object.values(BOT_TEXTS)) {
      for (const [key, text] of Object.entries(texts)) {
        if (key !== "teamsIdCompany") expect(text).not.toMatch(/tenant/i);
      }
    }
  });
});
