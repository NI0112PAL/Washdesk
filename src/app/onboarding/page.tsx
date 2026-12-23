"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, MapPin, Phone, Store } from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { useToast } from "@/components/ui/toast";
import { Button, Card, Input, Logo } from "@/components/ui";
import { LanguageSwitcher } from "@/components/ui/language-switcher";

export default function OnboardingPage() {
  const { loading, user, needsOnboarding, repo, reload, signOut } = useApp();
  const { t } = useLanguage();
  const toast = useToast();
  const router = useRouter();
  const [orgName, setOrgName] = useState("");
  const [storeName, setStoreName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace("/login");
    else if (!needsOnboarding) router.replace("/dashboard");
  }, [loading, user, needsOnboarding, router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await repo.onboard({ orgName, storeName: storeName || orgName, phone, address });
      await reload();
      router.replace("/dashboard");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("common.error"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-backdrop flex items-center justify-center p-4">
      <div className="w-full max-w-lg">
        <div className="flex items-center justify-between mb-6">
          <Logo />
          <LanguageSwitcher />
        </div>
        <Card className="p-6 sm:p-8">
          <h1 className="text-2xl font-bold text-slate-900">{t("onb.title")}</h1>
          <p className="text-sm text-slate-500 mt-1 mb-6">{t("onb.subtitle")}</p>
          <form onSubmit={submit} className="space-y-4">
            <Input label={t("onb.orgName")} icon={<Building2 className="w-4 h-4" />} value={orgName} onChange={(e) => setOrgName(e.target.value)} required minLength={2} placeholder="SparkClean Laundry" hint={t("onb.orgHint")} />
            <Input label={t("onb.storeName")} icon={<Store className="w-4 h-4" />} value={storeName} onChange={(e) => setStoreName(e.target.value)} placeholder={t("onb.storePlaceholder")} hint={t("onb.storeHint")} />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input label={t("common.phone")} icon={<Phone className="w-4 h-4" />} value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))} inputMode="numeric" placeholder="9876543210" />
              <Input label={t("common.address")} icon={<MapPin className="w-4 h-4" />} value={address} onChange={(e) => setAddress(e.target.value)} />
            </div>
            <Button type="submit" size="lg" className="w-full" loading={busy}>{t("onb.create")}</Button>
          </form>
          <button onClick={async () => { await signOut(); window.location.href = "/login"; }} className="mt-4 w-full text-center text-sm text-slate-500 hover:text-slate-800 cursor-pointer">
            {t("nav.signOut")}
          </button>
        </Card>
      </div>
    </div>
  );
}
