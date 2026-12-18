import { notFound } from "next/navigation";
import { isStoreEnabled } from "@/lib/billing/storeEnabled";
import { isSimulatedPaymentAllowed } from "@/lib/billing/paymentProviders";
import TestPayment from "./TestPayment";

/* Pagamento de teste (fornecedor «simulated»). Nunca existe na produção da Vercel. */
export default function TestPaymentPage() {
  if (!isStoreEnabled() || !isSimulatedPaymentAllowed()) notFound();
  return <TestPayment />;
}
