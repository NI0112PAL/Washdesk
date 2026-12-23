"use client";

import { useApp } from "@/components/providers/app-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { PageHeader } from "@/components/ui";
import { PlansModule } from "@/components/super-admin/plans";

export default function SuperAdminPlansPage() {
  const { isSuperAdmin } = useApp();
  const { t } = useLanguage();
  if (!isSuperAdmin) return null;
  return (
    <>
      <PageHeader title={t("admin.tabPlans")} subtitle={t("admin.plansSub")} />
      <PlansModule />
    </>
  );
}
