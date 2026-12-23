import "server-only";

import { unstable_cache } from "next/cache";
import {
  PUBLIC_PLANS_TAG,
  getPublicPlanPrices,
} from "@/lib/services/plans/planPrices.service";
import { isQuotePlan } from "@/lib/plans/quotePlans";
import { FEATURED_PLAN_ID, PLANS } from "./plans";

/*
 * Os planos do site com os preços da base de dados (L1, 18/12). Os preços
 * editam-se na Administração; ao gravar, a Administração chama
 * revalidateTag(PUBLIC_PLANS_TAG) e as páginas refazem-se sozinhas. Uma vez
 * por hora refazem-se também, para os preços agendados entrarem em vigor.
 *
 * PLANS (plans.js) diz que planos aparecem e por que ordem, e serve de
 * reserva se a base de dados não responder (por exemplo, num build local).
 */
const loadPublicPlanPrices = unstable_cache(
  () => getPublicPlanPrices(),
  ["public-plan-prices-v2"],
  { tags: [PUBLIC_PLANS_TAG], revalidate: 3600 },
);

export async function getSitePlans() {
  let rows = [];
  try {
    rows = await loadPublicPlanPrices();
  } catch (error) {
    console.warn("[Pricing] plan prices unavailable; using the built-in list", error?.message);
  }

  const bySlug = new Map(rows.map((row) => [row.slug, row]));
  const plans = PLANS.map((plan) => {
    const row = bySlug.get(plan.id);
    if (!row) return plan;
    return {
      ...plan,
      price:
        isQuotePlan(plan.id) || row.priceCents == null ? plan.price : row.priceCents / 100,
      users: row.users ?? plan.users,
      dailyMessages: row.dailyMessages ?? plan.dailyMessages,
    };
  });

  const featured = rows.find((row) => row.featured)?.slug;
  return {
    plans,
    featuredPlanId: plans.some((plan) => plan.id === featured) ? featured : FEATURED_PLAN_ID,
  };
}

export function findPlan(plans, id) {
  return plans.find((plan) => plan.id === id) ?? null;
}
