import { notFound } from "next/navigation";
import { isStoreEnabled } from "@/lib/billing/storeEnabled";
import PlanSettings from "./PlanSettings";

/* Definições → Plano e pagamento (loja online). Escondida sem o interruptor. */
export default function SettingsPlanPage() {
  if (!isStoreEnabled()) notFound();
  return <PlanSettings />;
}
