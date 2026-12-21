/**
 * Erros com status HTTP, lançados pelos services e traduzidos pela route
 * (handleApiError, em lib/auth/guards.js).
 *
 * Regra da convenção de camadas: o service lança, a route responde. O
 * service não importa NextResponse; diz só "isto é um 404" ou "isto é uma
 * recusa com este corpo".
 *
 * Módulo puro e sem dependências de propósito: os services importam-no sem
 * arrastar o guards.js (Supabase, cookies, Next), e os testes que simulam o
 * guards.js inteiro não o partem.
 */

/** Status HTTP de um erro (status ou statusCode entre 400 e 599). */
export function getHttpStatus(error, fallback = 500) {
  const status = Number(error?.status || error?.statusCode);

  return Number.isInteger(status) && status >= 400 && status <= 599
    ? status
    : fallback;
}

/** Recusa com `{ error: message }`. */
export function throwHttpError(message, status = 400) {
  const error = new Error(message);

  error.status = status;

  throw error;
}

/**
 * Recusa com um corpo completo, para os casos em que o ecrã precisa de mais
 * do que a mensagem: limitReachedBody (código, limite e plano),
 * planExpiredBody, channelBlock, ... A route responde com este corpo tal
 * como está.
 *
 * O campo chama-se responseBody (e não body) para nenhum erro de outra
 * biblioteca ser confundido com uma resposta pronta.
 */
export function throwHttpResponse(body, status) {
  const error = new Error(body?.error || "Request refused");

  error.status = status;
  error.responseBody = body;

  throw error;
}
