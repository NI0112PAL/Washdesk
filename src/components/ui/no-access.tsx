"use client";

import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { useLanguage } from "@/components/providers/language-provider";
import { Button, EmptyState } from "@/components/ui";

export function NoAccess() {
  const { t } = useLanguage();
  return (
    <EmptyState
      icon={<ShieldAlert className="w-8 h-8" />}
      title={t("admin.accessDenied")}
      description={t("common.noPermission")}
      action={<Link href="/dashboard"><Button variant="outline">{t("nav.dashboard")}</Button></Link>}
    />
  );
}
