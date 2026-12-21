import "server-only";

import { getSupabaseAdminClient } from "@/lib/db/admin";

/* #248 parte 2: dados para o aviso «A tua Demo acaba a …». */

/*
 * Organizações registadas pelo site (self_signup) num plano com prazo
 * (a Demo). As criadas à mão pela DIGIK ficam de fora: o aviso a esses
 * clientes faz-se pessoalmente.
 */
export async function listSelfSignupOrganizationsWithPlanDuration() {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb
    .from("organization")
    .select(
      "id, name, locale, owner_user_id, plan_started_at, demo_end_notice_for, plan:plan_id!inner (name, duration_days)",
    )
    .eq("self_signup", true)
    .not("owner_user_id", "is", null)
    .not("plan.duration_days", "is", null);
  if (error) throw error;
  return data || [];
}

/*
 * Marca o aviso deste fim de Demo como enviado, só se ainda não estava.
 * Devolve true se foi esta chamada que o marcou: assim duas execuções do
 * cron ao mesmo tempo não mandam o email duas vezes.
 */
export async function claimDemoEndingNotice(orgId, endsAtIso) {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb
    .from("organization")
    .update({ demo_end_notice_for: endsAtIso })
    .eq("id", orgId)
    .or(`demo_end_notice_for.is.null,demo_end_notice_for.neq."${endsAtIso}"`)
    .select("id");
  if (error) throw error;
  return (data || []).length > 0;
}

/* O email falhou: volta a deixar o aviso por enviar (sai no dia seguinte). */
export async function releaseDemoEndingNotice(orgId, previousIso) {
  const sb = getSupabaseAdminClient();
  const { error } = await sb
    .from("organization")
    .update({ demo_end_notice_for: previousIso ?? null })
    .eq("id", orgId);
  if (error) throw error;
}

export async function getOwnerContact(authUserId) {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb.auth.admin.getUserById(authUserId);
  if (error) throw error;
  const user = data?.user;
  if (!user?.email) return null;
  return {
    email: user.email,
    name: user.user_metadata?.full_name || user.email,
  };
}
