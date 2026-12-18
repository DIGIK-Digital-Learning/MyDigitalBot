import { beforeEach, describe, expect, it, vi } from "vitest";

import { sendEmail } from "@/lib/email/mailjet";

/* #248 parte 2: envio pela API do Mailjet. */

const KEYS = { MAILJET_API_KEY: "k", MAILJET_SECRET_KEY: "s" };
const MAIL = {
  to: { email: "rita@empresa.pt", name: "Rita" },
  subject: "Olá",
  html: "<p>Olá</p>",
  text: "Olá",
  customId: "signup-welcome-1",
};

function okFetch() {
  return vi.fn(async () => ({
    ok: true,
    status: 200,
    json: async () => ({ Messages: [{ Status: "success" }] }),
  }));
}

describe("sendEmail", () => {
  beforeEach(() => {
    vi.spyOn(console, "info").mockImplementation(() => {});
  });

  it("sem chaves não envia e não dá erro", async () => {
    const fetchImpl = okFetch();
    const spy = vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(sendEmail(MAIL, { env: {}, fetchImpl })).resolves.toEqual({ skipped: true });
    spy.mockRestore();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("envia do support@mydigitalbot.com, com as chaves em Basic auth", async () => {
    const fetchImpl = okFetch();
    await expect(sendEmail(MAIL, { env: KEYS, fetchImpl })).resolves.toEqual({
      sent: true,
      sandbox: false,
    });

    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("https://api.mailjet.com/v3.1/send");
    expect(init.headers.Authorization).toBe(`Basic ${Buffer.from("k:s").toString("base64")}`);
    const body = JSON.parse(init.body);
    expect(body.SandboxMode).toBe(false);
    expect(body.Messages[0]).toMatchObject({
      From: { Email: "support@mydigitalbot.com", Name: "MyDigitalBot" },
      To: [{ Email: "rita@empresa.pt", Name: "Rita" }],
      Subject: "Olá",
      CustomID: "signup-welcome-1",
    });
  });

  it("as respostas vão para o geral@digik.pt, salvo outro replyTo", async () => {
    const fetchImpl = okFetch();
    await sendEmail(MAIL, { env: KEYS, fetchImpl });
    await sendEmail({ ...MAIL, replyTo: "dono@empresa.pt" }, { env: KEYS, fetchImpl });
    const replyTo = (i) => JSON.parse(fetchImpl.mock.calls[i][1].body).Messages[0].ReplyTo;
    expect(replyTo(0)).toEqual({ Email: "geral@digik.pt" });
    expect(replyTo(1)).toEqual({ Email: "dono@empresa.pt" });
  });

  it("com MAILJET_SANDBOX=true pede ao Mailjet para não enviar", async () => {
    const fetchImpl = okFetch();
    const result = await sendEmail(MAIL, {
      env: { ...KEYS, MAILJET_SANDBOX: "true" },
      fetchImpl,
    });
    expect(result.sandbox).toBe(true);
    expect(JSON.parse(fetchImpl.mock.calls[0][1].body).SandboxMode).toBe(true);
  });

  it("se o Mailjet recusar, lança um erro com o motivo", async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: false,
      status: 401,
      json: async () => ({ ErrorMessage: "API key authentication/authorization failure" }),
    }));
    await expect(sendEmail(MAIL, { env: KEYS, fetchImpl })).rejects.toThrow(
      "Mailjet send failed (401): API key authentication/authorization failure",
    );
  });
});
