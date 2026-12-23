"use client";

import { useApp } from "@/components/providers/app-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { PageHeader } from "@/components/ui";
import { ShopsModule } from "@/components/super-admin/shops";

export default function SuperAdminShopsPage() {
  const { isSuperAdmin } = useApp();
  const { t } = useLanguage();
  if (!isSuperAdmin) return null;
  return (
    <>
      <PageHeader title={t("nav.shops")} subtitle={t("admin.shopsSub")} />
      <ShopsModule />
    </>
  );
}
