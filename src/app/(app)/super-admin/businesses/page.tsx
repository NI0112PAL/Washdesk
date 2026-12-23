"use client";

import { useApp } from "@/components/providers/app-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { PageHeader } from "@/components/ui";
import { BusinessesModule } from "@/components/super-admin/businesses";

export default function SuperAdminBusinessesPage() {
  const { isSuperAdmin } = useApp();
  const { t } = useLanguage();
  if (!isSuperAdmin) return null;
  return (
    <>
      <PageHeader title={t("admin.businessesLbl")} subtitle={t("admin.subtitle")} />
      <BusinessesModule />
    </>
  );
}
