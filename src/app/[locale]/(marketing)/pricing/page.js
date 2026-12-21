import { getTranslations, setRequestLocale } from "next-intl/server";
import SiteShell from "../components/Site/SiteShell";
import PageHero from "../components/Site/PageHero";
import FinalCta from "../components/Site/FinalCta";
import PricingExplorer from "./PricingExplorer.jsx";
import { findPlan, getSitePlans } from "./sitePlans";
import { formatCount, formatPrice } from "./plans";
import { getPageMetadata } from "@/lib/seo/metadata";

export async function generateMetadata({ params }) {
  const { locale } = await params;
  const { plans } = await getSitePlans();
  const entry = findPlan(plans, "team");
  return getPageMetadata({
    params,
    namespace: "PricingPage",
    path: "/pricing",
    values: {
      price: formatPrice(entry?.price ?? 0, locale),
      users: formatCount(entry?.users ?? 0, locale),
    },
  });
}

export default async function PricingPage({ params }) {
  // Língua pelo URL: deixa a página ser gerada no build (estática).
  setRequestLocale((await params).locale);
  const t = await getTranslations("PricingPage");
  const { plans, featuredPlanId } = await getSitePlans();

  return (
    <SiteShell>
      <PageHero title={t("hero.title")} lead={t("hero.subhead")} />
      <PricingExplorer plans={plans} featuredPlanId={featuredPlanId} />
      <FinalCta />
    </SiteShell>
  );
}
