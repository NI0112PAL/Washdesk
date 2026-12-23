"use client";

import Link from "next/link";
import { Plus } from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { Button, PageHeader } from "@/components/ui";
import { SuperAdminDashboard } from "@/components/super-admin/dashboard";

export default function SuperAdminDashboardPage() {
  const { isSuperAdmin } = useApp();
  const { t } = useLanguage();
  if (!isSuperAdmin) return null;
  return (
    <>
      <PageHeader
        title={t("nav.dashboard")}
        subtitle={t("admin.dashSub")}
        actions={<Link href="/super-admin/businesses"><Button><Plus className="w-4 h-4" /> {t("admin.newOrg")}</Button></Link>}
      />
      <SuperAdminDashboard />
    </>
  );
}
