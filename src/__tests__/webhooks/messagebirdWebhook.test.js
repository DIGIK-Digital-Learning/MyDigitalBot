// @vitest-environment node
import crypto from "crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, after } from "next/server";
import * as events from "@/lib/repos/conversations/webhookEvents.repo";
import * as users from "@/lib/repos/users/user.repo";
import * as organizations from "@/lib/repos/organizations/organizations.repo";
import * as assistants from "@/lib/repos/assistants/assistants.repo";
import * as threads from "@/lib/repos/conversations/threads.repo";
import * as messages from "@/lib/repos/conversations/messages.repo";
import * as pending from "@/lib/repos/broadcast/pendingOutreach.repo";
import * as gates from "@/lib/repos/broadcast/whatsappOpeningGate.repo";
import * as chains from "@/lib/repos/broadcast/messageChain.repo";
import * as openai from "@/lib/services/openai/openaiResponses.service";
import * as readChain from "@/lib/services/broadcast/readChains/processReadChainAfterRead";
import * as questions from "@/lib/services/questions/handleQuestionReply";
import * as weekly from "@/lib/services/plans/collaboratorWeeklyLimit";
import * as plan from "@/lib/services/plans/planExpiredNotice";
import * as assistantSwitch from "@/lib/services/assistants/handleAssistantSwitch";
import * as language from "@/lib/services/bot/conversationLanguage";
import * as audit from "@/lib/services/audit/recordAuditEvent";
import * as guards from "@/lib/auth/guards";
import { createTrace } from "../utils/webhookTrace";

/*
 * Comportamento completo do webhook do WhatsApp, cenário a cenário. As
 * sequências gravadas em __snapshots__ foram tiradas da route antiga, antes de
 * ser dividida: não se atualizam para fazer passar uma reorganização.
 */

vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal()),
  after: vi.fn(),
}));
vi.mock("@supabase/supabase-js", () => ({ createClient: vi.fn(() => ({})) }));
vi.mock("@/lib/db/admin", () => ({ getSupabaseAdminClient: () => "admin" }));
vi.mock("@/lib/openai/client", () => ({ openai: {} }));
vi.mock("@/lib/repos/conversations/webhookEvents.repo");
vi.mock("@/lib/repos/users/user.repo");
vi.mock("@/lib/repos/organizations/organizations.repo");
vi.mock("@/lib/repos/assistants/assistants.repo");
vi.mock("@/lib/repos/conversations/threads.repo");
vi.mock("@/lib/repos/conversations/messages.repo");
vi.mock("@/lib/repos/broadcast/pendingOutreach.repo");
vi.mock("@/lib/repos/broadcast/whatsappOpeningGate.repo");
vi.mock("@/lib/repos/broadcast/messageChain.repo");
vi.mock("@/lib/services/openai/openaiResponses.service");
vi.mock("@/lib/services/broadcast/readChains/processReadChainAfterRead");
vi.mock("@/lib/services/questions/handleQuestionReply");
vi.mock("@/lib/services/plans/collaboratorWeeklyLimit");
vi.mock("@/lib/services/plans/planExpiredNotice");
vi.mock("@/lib/services/assistants/handleAssistantSwitch");
vi.mock("@/lib/services/bot/conversationLanguage");
vi.mock("@/lib/services/audit/recordAuditEvent");
vi.mock("@/lib/auth/guards");

const KEY = "webhook-test";
process.env.MESSAGEBIRD_SIGNING_KEY = KEY;
const { GET, POST } = await import("@/app/api/messagebird/route");

const NOW = new Date("2026-12-22T10:00:00Z");
const ORG = { id: 1, name: "Org", channel_id: "channel-1" };
const USER = {
  id: 42,
  name: "Ana",
  organization_id: 1,
  assistant_id: 7,
  phone_number: "+351910000000",
  whatsapp_bsuid: "bsuid-user",
};
const ASSISTANT = { id: 7, organization_id: 1, name: "Assistente" };
const THREAD = {
  id: 70,
  assistant_id: 7,
  openai_conversation_id: "conv-1",
  ai_thread_id: null,
};
const MODULES = [
  events, users, organizations, assistants, threads, messages, pending, gates,
  chains, openai, readChain, questions, weekly, plan, assistantSwitch,
  language, audit, guards,
];

const trace = createTrace();
let answers;
let bird;

function birdAnswer(status = 202, data = { id: "outbound-1" }) {
  return {
    ok: status < 300,
    status,
    text: async () => (typeof data === "string" ? data : JSON.stringify(data)),
  };
}

function signed(raw, { ts, signature, headers = {}, query = "" } = {}) {
  const url = `http://127.0.0.1:3000/api/messagebird${query}`;
  const stamp = ts ?? String(Math.floor(NOW.getTime() / 1000));
  const hash = crypto.createHash("sha256").update(raw).digest();
  const sig =
    signature ??
    crypto
      .createHmac("sha256", KEY)
      .update(Buffer.concat([Buffer.from(`${stamp}\n${url}\n`), hash]))
      .digest("base64");

  return new NextRequest(url, {
    method: "POST",
    body: raw,
    headers: {
      "messagebird-signature": sig,
      "messagebird-request-timestamp": stamp,
      "x-forwarded-proto": "http",
      "x-forwarded-host": "127.0.0.1:3000",
      ...headers,
    },
  });
}

/* Entrega o evento assinado e corre o processamento que fica para depois. */
async function deliver(event, options) {
  const raw = typeof event === "string" ? event : JSON.stringify(event);
  const response = await POST(signed(raw, options));
  const text = await response.text();

  trace.add("resposta", [response.status, text]);

  for (const [job] of after.mock.calls) await job();

  return trace.lines();
}

const inbound = (payload = {}) => ({
  service: "channels",
  event: "whatsapp.inbound",
  payload: {
    id: "in-1",
    channelId: "channel-1",
    sender: {
      contact: {
        id: "contact-1",
        identifierKey: "phonenumber",
        identifierValue: "+351910000000",
      },
    },
    body: { type: "text", text: { text: "Olá, preciso de ajuda" } },
    ...payload,
  },
});

const quickReply = (replyTo = "opening-1") =>
  inbound({
    body: {
      type: "text",
      text: {
        text: "Sim",
        actions: [{ type: "postback", postback: { text: "Sim, quero" } }],
      },
    },
    ...(replyTo ? { replyTo: { id: replyTo } } : {}),
  });

const read = (payload = {}) => ({
  service: "channels",
  event: "whatsapp.interaction",
  payload: {
    type: "read",
    messageId: "out-9",
    channelId: "channel-1",
    createdAt: "2026-12-22T09:59:00Z",
    ...payload,
  },
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  vi.stubEnv("WORKSPACE_ID", "workspace");
  vi.stubEnv("BIRD_API_KEY", "bird-key");
  after.mockReset();
  trace.reset();
  trace.followConsole();

  answers = {
    recordWebhookEvent: { inserted: true, id: 5 },
    getOrganizationByChannelId: ORG,
    getOrganization: ORG,
    getUserByWhatsappBsuid: null,
    getUserByBirdContactId: USER,
    getUserByNumber: null,
    updateUserWhatsappIdentity: USER,
    withConversationLanguage: (user) => user,
    checkCollaboratorPlanActive: { allowed: true },
    getAllPendingOutreachByUser: [],
    getWhatsappOpeningGate: null,
    acceptWhatsappOpeningGate: { status: "accepted" },
    claimPendingOutreach: true,
    getLatestUserThreadForChannel: THREAD,
    handleAssistantSwitch: { handled: false },
    handleQuestionReply: { handled: false },
    claimCollaboratorWeeklyMessage: { allowed: true },
    getAssistantById: ASSISTANT,
    getAssistantsInOrg: [ASSISTANT],
    getUserThreadForChannel: THREAD,
    getMessagesInThread: [
      { role: "user", content: " antiga " },
      { role: "assistant", content: "resposta antiga" },
      { role: "system", content: "fora" },
      { role: "user", content: "   " },
      { role: "user", content: null },
    ],
    createConversation: { id: "conv-new" },
    createThread: { ...THREAD, id: 71, openai_conversation_id: "conv-new" },
    setThreadConversationId: { ...THREAD, openai_conversation_id: "conv-new" },
    generateAssistantResponse: { aiResponse: " Resposta da IA " },
  };

  for (const module of MODULES) trace.follow(module, answers);

  bird = vi.fn(async () => birdAnswer());
  vi.stubGlobal("fetch", async (url, init) => {
    trace.add("fetch", [url, { ...init, body: JSON.parse(init.body) }]);
    return bird(url, init);
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("receção e assinatura", () => {
  const raw = JSON.stringify(inbound());

  it("GET responde que está vivo", async () => {
    expect(await (await GET()).json()).toEqual({
      ok: true,
      service: "messagebird",
    });
  });

  it.each([
    ["hora antiga", { ts: "1000" }],
    ["hora que não é número", { ts: "abc" }],
    ["assinatura errada", { signature: "AAAA" }],
    ["assinatura do tamanho certo mas errada", {
      signature: Buffer.alloc(32, 1).toString("base64"),
    }],
    ["assinatura vazia", { signature: "" }],
    ["sem host", { headers: { "x-forwarded-host": "" } }],
    ["hora em milissegundos", { ts: String(NOW.getTime()) }],
    ["endereço com parâmetros", { query: "?a=1" }],
  ])("%s", async (_name, options) => {
    answers.getOrganizationByChannelId = null;
    expect(await deliver(raw, options)).toMatchSnapshot();
  });

  it("JSON inválido é aceite e ignorado", async () => {
    expect(await deliver("{nada")).toMatchSnapshot();
  });

  it.each([
    ["repetido", { inserted: false }],
    ["gravação falhou", new Error("sem base")],
  ])("evento %s", async (_name, answer) => {
    answers.recordWebhookEvent = answer;
    expect(await deliver(inbound())).toMatchSnapshot();
  });

  it("um evento vazio fica marcado como falhado", async () => {
    expect(await deliver("null")).toMatchSnapshot();
  });

  it("chave de um evento sem id próprio", async () => {
    expect(
      await deliver({ service: "channels", event: "outro" }),
    ).toMatchSnapshot();
  });

  it("falhas a marcar o estado não param o processamento", async () => {
    answers.markWebhookEventProcessing = new Error("p");
    answers.markWebhookEventDone = new Error("d");
    expect(
      await deliver({ service: "channels", event: "outro" }),
    ).toMatchSnapshot();
  });

  it("o processamento falha e a marca de falha também", async () => {
    answers.getOrganizationByChannelId = new Error("sem base");
    answers.markWebhookEventFailed = new Error("f");
    expect(await deliver(inbound())).toMatchSnapshot();
  });
});

describe("lidas", () => {
  it.each([
    ["sem mensagem", {}, { messageId: "" }],
    ["sem canal", {}, { channelId: null }],
    ["organização falha", { getOrganizationByChannelId: new Error("x") }],
    ["canal sem organização", { getOrganizationByChannelId: null }],
    ["mensagem desconhecida", { markMessageReadByProviderId: null }],
    ["mensagem de outra organização", {
      markMessageReadByProviderId: { id: 1, organization_id: 2 },
    }],
    ["mensagem fora de sequência", {
      markMessageReadByProviderId: { id: 1, organization_id: 1 },
    }],
    ["passo de sequência", {
      markMessageReadByProviderId: {
        id: 1, organization_id: 1, message_chain_id: "c", message_chain_step_index: 2,
      },
      processReadChainAfterRead: { sent: true },
    }],
    ["passo de sequência que falha", {
      markMessageReadByProviderId: {
        id: 1, organization_id: 1, message_chain_id: "c", message_chain_step_index: 2,
      },
      processReadChainAfterRead: new Error("x"),
    }],
    ["sem hora do Bird", {
      markMessageReadByProviderId: { id: 1, organization_id: 1 },
    }, { createdAt: null }],
  ])("%s", async (_name, overrides, payload) => {
    Object.assign(answers, overrides);
    expect(await deliver(read(payload))).toMatchSnapshot();
  });
});

describe("quem escreveu e de que organização", () => {
  it.each([
    ["imagem é ignorada", {}, { body: { type: "image" } }],
    ["áudio é ignorado", {}, { body: { type: "audio" } }],
    ["sem canal", {}, { channelId: undefined }],
    ["canal dentro de receiver", { getOrganizationByChannelId: null }, {
      channelId: undefined, receiver: { channel: { id: "channel-9" } },
    }],
    ["sem identidade", {}, { sender: {} }],
    ["canal sem organização", { getOrganizationByChannelId: null }],
    ["utilizador de outra organização", {
      getUserByBirdContactId: { ...USER, organization_id: 2 },
    }],
    ["não registado", { getUserByBirdContactId: null }],
    ["não registado, escreve em inglês", { getUserByBirdContactId: null }, {
      body: { type: "text", text: { body: "Hello, can you please help me with this?" } },
    }],
    ["não registado e o envio falha", { getUserByBirdContactId: null, bird: 500 }],
    ["encontrado pelo BSUID e nome", {
      getUserByWhatsappBsuid: USER, checkCollaboratorPlanActive: { allowed: false },
    }, {
      sender: { contact: { identifiers: [
        { identifierKey: "whatsapp_123", identifierValue: "bs-1" },
        { identifierKey: "WhatsappUsername", identifierValue: " AnaSilva " },
      ] } },
    }],
    ["encontrado pelo telemóvel dos extras", {
      getUserByBirdContactId: null,
      getUserByNumber: (number) => (String(number).startsWith("351") ? USER : null),
      checkCollaboratorPlanActive: { allowed: false },
    }, { meta: { extraInformation: { phone_number: "+351910000000" } } }],
    ["número demasiado curto, sem contacto", {
      getUserByBirdContactId: null,
    }, { sender: { identifierKey: "phonenumber", identifierValue: "123", contact: {} } }],
    ["só com BSUID nos extras e por registar", {}, {
      sender: {}, meta: { extraInformation: { whatsappBsuid: "bs-2" } },
    }],
    ["plano terminado com aviso", {
      checkCollaboratorPlanActive: { allowed: false, notice: "Terminou" },
    }],
    ["plano terminado, aviso pelo telemóvel guardado", {
      getUserByWhatsappBsuid: USER,
      checkCollaboratorPlanActive: { allowed: false, notice: "Terminou" },
    }, { sender: {}, meta: { extraInformation: { whatsappbsuid: "bs-7" } } }],
    ["plano terminado sem aviso", {
      checkCollaboratorPlanActive: { allowed: false },
    }],
  ])("%s", async (_name, overrides, payload) => {
    const { bird: status, ...rest } = overrides;
    Object.assign(answers, rest);
    if (status) bird.mockResolvedValue(birdAnswer(status, "erro em texto"));
    expect(await deliver(inbound(payload))).toMatchSnapshot();
  });
});

describe("template de abertura", () => {
  const gate = {
    status: "pending",
    template_message_id: "opening-1",
    pending_outreach_id: 1,
    expires_at: "2027-01-01T00:00:00Z",
  };
  const queue = [
    { id: 1, template_message_id: "opening-1", payload: { message: "Primeira", openingGate: true } },
    { id: 2, payload: JSON.stringify({ message: "Segunda" }) },
  ];

  it.each([
    ["texto livre fica à espera", inbound(), { getWhatsappOpeningGate: gate }],
    ["texto livre sem conversa", inbound(), {
      getWhatsappOpeningGate: gate, getLatestUserThreadForChannel: new Error("x"),
    }],
    ["toque certo entrega a fila", quickReply(), { getWhatsappOpeningGate: gate }],
    ["toque já tratado por outro", quickReply(), {
      getWhatsappOpeningGate: gate, acceptWhatsappOpeningGate: null,
    }],
    ["toque certo sem nada na fila", quickReply(), {
      getWhatsappOpeningGate: gate, getAllPendingOutreachByUser: [],
    }],
    ["registo sem template ainda", quickReply(), {
      getWhatsappOpeningGate: { ...gate, status: "sending", template_message_id: null },
    }],
    ["registo sem linha na fila", quickReply(), {
      getWhatsappOpeningGate: { ...gate, pending_outreach_id: null },
    }],
    ["registo expirado entrega tudo", inbound(), {
      getWhatsappOpeningGate: { ...gate, expires_at: "2020-01-01T00:00:00Z" },
    }],
    ["registo aceite entrega tudo", inbound(), {
      getWhatsappOpeningGate: { ...gate, status: "accepted" },
    }],
    ["fila antiga, toque certo", quickReply(), {}],
    ["fila antiga, toque noutro template", quickReply("outro"), {}],
    ["fila antiga, toque sem referência", quickReply(null), {}],
    ["fila antiga que se esvaziou", quickReply(), {
      getAllPendingOutreachByUser: vi.fn(),
    }],
  ])("%s", async (_name, event, overrides) => {
    answers.getAllPendingOutreachByUser = queue;
    Object.assign(answers, overrides);
    if (_name.includes("esvaziou")) {
      let calls = 0;
      answers.getAllPendingOutreachByUser = () => (calls++ ? [] : queue);
    }
    expect(await deliver(event)).toMatchSnapshot();
  });
});

describe("mensagens em espera", () => {
  const chain = {
    message_chain_id: "c1",
    message_chain_step_id: "s1",
    message_chain_recipient_id: "r1",
    message_chain_step_index: 2,
  };
  const context = { chain: { id: "c1" }, step: { id: "s1" }, recipient: { id: "r1" } };

  it.each([
    ["imagem, texto, botões e links à parte", [{
      id: 1,
      payload: {
        message: "Quiz", questionId: 11, imageUrls: ["https://x/a.png", "https://x/b.png"],
        actions: [{ type: "reply", reply: { text: "4" } }],
        followUps: [
          { message: "Link 1", actions: [{ type: "link", link: { url: "https://x/1", text: "Abrir" } }] },
          { message: "Link 2", actions: [{ type: "link", link: { url: "https://x/2", text: "Abrir" } }] },
        ],
      },
    }], {}],
    ["só imagem", [{ id: 1, payload: { imageUrls: ["https://x/a.png"] } }], {}],
    ["só texto com botões", [{ id: 1, payload: { message: "Oi", actions: [{ type: "reply" }] } }], {}],
    ["vazias e ilegíveis", [{ id: 1, payload: "{x" }, { id: 2, payload: null }, { id: 3, payload: { message: "Boa" } }], {}],
    ["apanhada por outro processo", [{ id: 1, payload: { message: "a" } }], { claimPendingOutreach: false }],
    ["sem conversa anterior", [{ id: 1, payload: { message: "a" } }], { getLatestUserThreadForChannel: null }],
    ["sem organização", [{ id: 1, payload: { message: "a" } }], { getOrganization: null }],
    ["organização sem canal", [{ id: 1, payload: { message: "a" } }], { getOrganization: { ...ORG, channel_id: " " } }],
    ["passo de sequência", [{ id: 1, payload: { message: "a" }, ...chain }], { getValidatedMessageChainContext: context }],
    ["passo de sequência inválido", [{ id: 1, payload: { message: "a" }, ...chain }], { getValidatedMessageChainContext: null }],
    ["passo de sequência que não grava", [{ id: 1, payload: { message: "a" }, ...chain }], {
      getValidatedMessageChainContext: context, createMessageChainDelivery: new Error("x"),
    }],
  ])("%s", async (_name, rows, overrides) => {
    answers.getAllPendingOutreachByUser = rows;
    Object.assign(answers, overrides);
    expect(await deliver(inbound())).toMatchSnapshot();
  });

  it("um envio falhado devolve a mensagem à fila e para", async () => {
    answers.getAllPendingOutreachByUser = [
      { id: 1, payload: { message: "a" } },
      { id: 2, payload: { message: "b" } },
    ];
    bird.mockResolvedValue(birdAnswer(503, { error: "x" }));
    expect(await deliver(inbound())).toMatchSnapshot();
  });

  it("um link à parte que falha não impede o seguinte", async () => {
    answers.getAllPendingOutreachByUser = [{
      id: 1,
      payload: { message: "a", followUps: [{ message: "1" }, { message: "2" }] },
    }];
    bird
      .mockResolvedValueOnce(birdAnswer())
      .mockResolvedValueOnce(birdAnswer(500, "não"));
    expect(await deliver(inbound())).toMatchSnapshot();
  });
});

describe("troca de assistente e perguntas", () => {
  it.each([
    ["lista", { text: "Escolhe", list: { items: [{ title: "A" }], buttonLabel: "Ver" } }],
    ["botões", { text: "Escolhe", actions: [{ type: "reply" }] }],
    ["texto", { text: "Já está", actions: [] }],
  ])("troca com %s", async (_name, menu) => {
    answers.handleAssistantSwitch = async ({ send }) => ({
      handled: true,
      sent: (await send(menu)).providerMessageId,
    });
    expect(await deliver(inbound())).toMatchSnapshot();
  });

  const open = { question: { kind: "open" }, message: { assistant_id: 9 } };

  it.each([
    ["quiz com conversa", { question: { kind: "quiz" }, message: {} }, {}],
    ["quiz sem conversa", { question: { kind: "quiz" }, message: {} }, { getUserThreadForChannel: null }],
    ["aberta com conversa", open, {}],
    ["aberta sem conversa", open, { getUserThreadForChannel: null }],
    ["aberta com fio antigo", open, {
      getUserThreadForChannel: { ...THREAD, openai_conversation_id: null },
    }],
    ["aberta e a OpenAI falha", open, {
      getUserThreadForChannel: null, createConversation: new Error("ia"),
    }],
    ["aberta sem assistentes", open, { getAssistantById: null, getAssistantsInOrg: [] }],
    ["aberta com erro no assistente", open, { assertAssistantBelongsToOrg: new Error("403") }],
    ["enviada com outro assistente do contacto", open, {
      updateUserWhatsappIdentity: { ...USER, assistant_ids: ["7", "9"] },
    }],
  ])("%s", async (_name, input, overrides) => {
    Object.assign(answers, overrides);
    answers.handleQuestionReply = async (args) => {
      trace.add("conversa da pergunta", [await args.resolveThread(input)]);
      trace.add("limite", [await args.claimWeeklyMessage({ kind: "question" })]);
      trace.add("envio", [await args.sendText("Certo!")]);
      return { handled: true, correct: true };
    };
    expect(await deliver(inbound())).toMatchSnapshot();
  });
});

describe("conversa com o assistente", () => {
  it.each([
    ["conversa existente", {}],
    ["conversa nova", { getUserThreadForChannel: null }],
    ["conversa nova sem id da OpenAI", { getUserThreadForChannel: null, createConversation: {} }],
    ["fio antigo migrado", { getUserThreadForChannel: { ...THREAD, openai_conversation_id: null } }],
    ["fio antigo sem histórico", {
      getUserThreadForChannel: { ...THREAD, openai_conversation_id: " " }, getMessagesInThread: null,
    }],
    ["fio antigo que não migra", {
      getUserThreadForChannel: { ...THREAD, openai_conversation_id: null }, createConversation: null,
    }],
    ["sem organização", { getOrganization: null }],
    ["organização diferente do canal", { getOrganization: { ...ORG, id: 3 } }],
    ["limite semanal com aviso", { claimCollaboratorWeeklyMessage: { allowed: false, notice: "Chega" } }],
    ["limite semanal sem aviso", { claimCollaboratorWeeklyMessage: { allowed: false } }],
    ["sem assistentes", { getAssistantById: null, getAssistantsInOrg: [] }],
    ["utilizador sem assistente", { updateUserWhatsappIdentity: { ...USER, assistant_id: null } }],
    ["assistente de outra organização", { assertAssistantBelongsToOrg: new Error("403") }],
    ["resposta vazia", { generateAssistantResponse: { aiResponse: "  " } }],
  ])("%s", async (_name, overrides) => {
    Object.assign(answers, overrides);
    expect(await deliver(inbound())).toMatchSnapshot();
  });

  it("texto simples e canal da organização em falta", async () => {
    answers.getOrganization = { ...ORG, channel_id: null };
    expect(
      await deliver(inbound({ id: undefined, messageId: "m-2", body: { type: "text", text: "Olá" } })),
    ).toMatchSnapshot();
  });

  it.each([
    ["recusado", () => bird.mockResolvedValue(birdAnswer(422, { error: "x" }))],
    ["sem rede", () => bird.mockRejectedValue(new Error("rede"))],
    ["sem WORKSPACE_ID", () => vi.stubEnv("WORKSPACE_ID", "")],
    ["sem BIRD_API_KEY", () => vi.stubEnv("BIRD_API_KEY", "")],
    ["com o id noutro sítio", () =>
      bird.mockResolvedValue(birdAnswer(200, { results: [{ id: "r-1" }] }))],
    ["só com BSUID", () => {
      answers.getUserByWhatsappBsuid = USER;
      answers.updateUserWhatsappIdentity = { ...USER, phone_number: null };
    }, { sender: {}, meta: { extraInformation: { whatsappbsuid: "bs-7" } } }],
    ["pelo telemóvel guardado", () => {
      answers.getUserByWhatsappBsuid = USER;
    }, { sender: {}, meta: { extraInformation: { whatsappbsuid: "bs-7" } } }],
  ])("envio %s", async (_name, prepare, payload) => {
    prepare();
    expect(await deliver(inbound(payload))).toMatchSnapshot();
  });
});
