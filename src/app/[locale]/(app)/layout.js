import { headers } from "next/headers";
import { redirect } from "next/navigation";
import RouteLoader from "../../LoadingScreen/RouteLoader";
import GlobalLoadingOverlay from "../../LoadingScreen/GlobalLoadingOverlay";
import Navbar from "../../components/Navbar/Navbar";
import TopBar from "../../components/TopBar/TopBar";
import AdminPlanBanner from "../../components/AdminPlanBanner/AdminPlanBanner";
import { ViewAsBanner } from "../../components/ViewAs/ViewAs";
import { PermissionsProvider } from "@/app/PermissionsContext";
import DemoPlanBanner from "../../components/DemoPlanBanner/DemoPlanBanner";
import ChannelPendingBanner from "../../components/ChannelPendingBanner/ChannelPendingBanner";
import { MobileNavProvider } from "@/app/components/MobileNav/MobileNavContext";
import { getCurrentSession } from "@/lib/auth/session";
import { getOrganizationMetadata } from "@/lib/helpers/organizationBranding.helpers";
import { fetchCurrentOrganization } from "@/lib/helpers/currentOrganization";
import { routing } from "@/i18n/routing";
import { ensureSignupOrganization } from "@/lib/services/signup/signup.service";
import "react-datepicker/dist/react-datepicker.css";

// A app lê a sessão a cada pedido. Só as páginas de marketing são estáticas.
export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const { supabase, user } = await getCurrentSession();
  if (!user) return {};

  const { data: org, error } = await fetchCurrentOrganization(
    supabase,
    user.id,
    "name, favicon_url",
  );

  if (error) {
    console.error("[AppLayout] organization branding lookup failed", error);
    return {};
  }

  return getOrganizationMetadata(org);
}

/* O endereço por onde a pessoa entrou, para os links dos emails do registo. */
async function getRequestOrigin() {
  try {
    const headerStore = await headers();
    const host = headerStore.get("x-forwarded-host") || headerStore.get("host");
    if (!host) return undefined;
    const proto = headerStore.get("x-forwarded-proto") || (host.startsWith("localhost") ? "http" : "https");
    return new URL(`${proto}://${host}`).origin;
  } catch {
    return undefined;
  }
}

export default async function AppLayout({ children, params }) {
  const { user } = await getCurrentSession();

  if (!user) {
    const { locale } = await params;
    redirect(locale === routing.defaultLocale ? "/login" : `/${locale}/login`);
  }

  /*
   * Registo pelo site (#246): na primeira entrada com o email confirmado,
   * cria a organização da pessoa (Demo, sem canais). Para as outras contas
   * não faz nada.
   */
  try {
    await ensureSignupOrganization(user, { appUrl: await getRequestOrigin() });
  } catch (error) {
    console.error("[Signup] organization creation failed", {
      userId: user.id,
      message: error?.message || String(error),
    });
  }

  return (
    <MobileNavProvider>
      <PermissionsProvider>
        <RouteLoader />
        <TopBar />
        <div className="app-shell">
          <Navbar />
          <div className="main-col">
            <AdminPlanBanner />
            <ViewAsBanner />
            <DemoPlanBanner />
            <ChannelPendingBanner />
            <div className="page-content">
              <GlobalLoadingOverlay />
              <main className="app-main">{children}</main>
            </div>
          </div>
        </div>
      </PermissionsProvider>
    </MobileNavProvider>
  );
}
