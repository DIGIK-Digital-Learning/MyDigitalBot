import PageHeader from "@/app/components/PageHeader/PageHeader";

export function DashboardHeader({ t, children }) {
  return (
    <PageHeader title={t("title")} subtitle={t("description")}>
      {children}
    </PageHeader>
  );
}
