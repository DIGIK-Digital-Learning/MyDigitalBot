export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { normalizeBuyerEmail } from "@/lib/billing/gestixBuyer";
import { isStoreEnabled } from "@/lib/billing/storeEnabled";
import { getGestixBuyer, isGestixTokenValid } from "@/lib/services/billing/gestixBuyer.service";

/*
 * GET /api/billing/gestix/buyer?email=<email do pagamento no Stripe>
 * Authorization: Bearer <token da Gestix>
 *
 * Sem sessão: quem chama é a Gestix. Mesmo contrato do serviço da DIGIK
 * Academy (ver docs/PAGAMENTOS-stripe.md, «Fatura: Gestix»):
 *   200 comprador encontrado · 404 {"encontrado": false}
 *   401 token em falta ou errado · 400 email inválido · 500 erro nosso.
 * Para a Gestix, um 404 faz a fatura sair como «Consumidor final»; qualquer
 * outro erro deixa a fatura por emitir até se fazer «Retry».
 */

const json = (body, status) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(request) {
  if (!isStoreEnabled()) return json({ encontrado: false }, 404);

  if (!isGestixTokenValid(request.headers.get("authorization"))) {
    return json({ erro: "nao_autorizado" }, 401);
  }

  const email = normalizeBuyerEmail(new URL(request.url).searchParams.get("email"));
  if (!email) return json({ erro: "email_invalido" }, 400);

  try {
    const buyer = await getGestixBuyer(email);
    return json(buyer, buyer.encontrado ? 200 : 404);
  } catch (error) {
    console.error("[Gestix] erro ao procurar o comprador", { error: error?.message });
    return json({ erro: "erro_interno" }, 500);
  }
}
