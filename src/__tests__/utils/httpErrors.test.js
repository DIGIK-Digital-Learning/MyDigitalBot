import { describe, expect, it, vi } from "vitest";

import { handleApiError } from "@/lib/auth/guards";
import {
  getHttpStatus,
  throwHttpError,
  throwHttpResponse,
} from "@/lib/http/httpErrors";

function caught(fn) {
  try {
    fn();
  } catch (error) {
    return error;
  }
  throw new Error("devia ter lançado");
}

describe("httpErrors + handleApiError", () => {
  it("throwHttpError → { error } com o status", async () => {
    const res = handleApiError(caught(() => throwHttpError("Answer not found", 404)));

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Answer not found" });
  });

  it("throwHttpResponse → o corpo completo, tal como está", async () => {
    const body = { error: "Limite atingido", code: "AUTOMATION_LIMIT_REACHED", limit: 20 };
    const res = handleApiError(caught(() => throwHttpResponse(body, 409)));

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual(body);
  });

  it("um erro sem status continua a ser 500 com a mensagem genérica", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = handleApiError(new Error("detalhe interno"), "Failed to load");

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Failed to load" });
  });

  it("um erro de outra biblioteca com `body` não é tratado como resposta pronta", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const foreign = Object.assign(new Error("x"), { status: 400, body: { segredo: 1 } });
    const res = handleApiError(foreign);

    expect(await res.json()).toEqual({ error: "x" });
  });

  it("getHttpStatus só aceita 400–599", () => {
    expect(getHttpStatus({ status: 404 })).toBe(404);
    expect(getHttpStatus({ statusCode: 429 })).toBe(429);
    expect(getHttpStatus({ status: 200 })).toBe(500);
    expect(getHttpStatus({})).toBe(500);
  });
});
