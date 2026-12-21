import "server-only";
import { createClient } from "@supabase/supabase-js";

import { getSupabaseAdminClient } from "@/lib/db/admin";

/* #246: acesso à base de dados e ao Supabase Auth para o registo. */

export async function isSignupDomainTaken(domain) {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb.rpc("signup_domain_taken", {
    p_domain: domain,
  });
  if (error) throw error;
  return data === true;
}

export async function hasOrganizationMembership(authUserId) {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb
    .from("organization_member")
    .select("organization_id")
    .eq("auth_user_id", authUserId)
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

/*
 * Cria a organização do registo. O dono fica Administrador pelo trigger da
 * #247. Sem canais: o WhatsApp e o Teams ficam «à espera de ligação» (#301).
 */
export async function insertSignupOrganization(row) {
  const sb = getSupabaseAdminClient();
  const { data, error } = await sb
    .from("organization")
    .insert([
      {
        name: row.name,
        owner_user_id: row.ownerUserId,
        plan_id: row.planId,
        plan_started_at: row.planStartedAt,
        locale: row.locale,
        default_phone_country_code: row.phoneCountryCode,
        self_signup: true,
        signup_domain: row.signupDomain,
        channel_id: null,
        teams_enabled: false,
      },
    ])
    .select("id, name")
    .single();

  /* Já existe (outro pedido ao mesmo tempo, ou o domínio foi ocupado). */
  if (error?.code === "23505") return { duplicate: true };
  if (error) throw error;
  return { organization: data };
}

/*
 * Envia o email «Confirma o teu email» com o link que leva a escolher a
 * palavra-passe. Cliente próprio, com a chave pública e o fluxo implícito:
 * o link funciona mesmo que seja aberto noutro aparelho.
 */
export async function sendSignupEmail({ email, redirectTo, data }) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const client = createClient(url, key, {
    auth: {
      flowType: "implicit",
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  const { error } = await client.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: true, emailRedirectTo: redirectTo, data },
  });
  if (error) throw error;
}
