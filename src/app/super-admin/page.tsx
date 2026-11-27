 "use client";

import React, { useEffect, useState } from "react";
import { useApp } from "@/components/providers/app-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { LanguageSwitcher } from "@/components/ui/language-switcher";
import { DEMO_SHOP } from "@/lib/demo-data";
import { createClient } from "@/lib/supabase/client";
import {
  Card,
  CardContent,
  Button,
  Input,
  Modal,
  Spinner,
  EmptyState,
  StatusBadge,
} from "@/components/ui";
import {
  Shield,
  Plus,
  Edit,
  Lock,
  Unlock,
  Store,
  Calendar,
} from "lucide-react";
import Image from "next/image";
import type { Shop } from "@/lib/types/database";

export default function SuperAdminPage() {
  const { user, demoMode } = useApp();
  const { t } = useLanguage();
  const [shops, setShops] = useState<Shop[]>([]);
  const [loading, setLoading] = useState(true);
  const [editShop, setEditShop] = useState<Shop | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    name: "",
    slug: "",
    phone: "",
    address: "",
    upi_id: "",
    subscription_status: "active" as "active" | "expired",
    valid_till: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
      .toISOString()
      .split("T")[0],
  });
  const supabase = createClient();

  useEffect(() => {
    loadShops();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadShops() {
    if (demoMode) {
      setShops([DEMO_SHOP]);
      setLoading(false);
      return;
    }
    const { data } = await supabase
      .from("shops")
      .select("*")
      .order("created_at", { ascending: false });
    setShops((data as Shop[]) || []);
    setLoading(false);
  }

  function openEdit(shop: Shop) {
    setEditShop(shop);
    setForm({
      name: shop.name,
      slug: shop.slug,
      phone: shop.phone,
      address: shop.address,
      upi_id: shop.upi_id || "",
      subscription_status: shop.subscription_status as "active" | "expired",
      valid_till: shop.valid_till,
    });
  }

  function openCreate() {
    setShowCreate(true);
    setEditShop(null);
    setForm({
      name: "",
      slug: "",
      phone: "",
      address: "",
      upi_id: "",
      subscription_status: "active",
      valid_till: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
        .toISOString()
        .split("T")[0],
    });
  }

  async function saveShop() {
    if (editShop) {
      await supabase
        .from("shops")
        .update({
          name: form.name,
          slug: form.slug,
          phone: form.phone,
          address: form.address,
          upi_id: form.upi_id || null,
          subscription_status: form.subscription_status,
          valid_till: form.valid_till,
        })
        .eq("id", editShop.id);
    } else {
      await supabase.from("shops").insert({
        name: form.name,
        slug: form.slug,
        phone: form.phone,
        address: form.address,
        upi_id: form.upi_id || null,
        subscription_status: form.subscription_status,
        valid_till: form.valid_till,
        whatsapp_provider: "AiSensy",
      });
    }
    setEditShop(null);
    setShowCreate(false);
    loadShops();
  }

  async function toggleSubscription(shop: Shop) {
    const newStatus =
      shop.subscription_status === "active" ? "expired" : "active";
    await supabase
      .from("shops")
      .update({ subscription_status: newStatus })
      .eq("id", shop.id);
    loadShops();
  }

  if (user?.role !== "super_admin") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-backdrop">
        <div className="text-center">
          <Shield className="w-16 h-16 text-slate-300 mx-auto mb-4" />
          <h1 className="text-2xl font-bold text-navy mb-2">{t("admin.accessDenied")}</h1>
          <p className="text-slate-500">
            {t("admin.accessDeniedDesc")}
          </p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-backdrop">
        <Spinner className="w-8 h-8" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-backdrop">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
          <div className="flex items-center gap-4">
            <Image
              src="/image_5.png"
              alt="WashDesk"
              width={140}
              height={36}
              className="h-9 w-auto"
              priority
            />
            <div>
              <h1 className="text-2xl font-bold text-navy flex items-center gap-2">
                <Shield className="w-6 h-6 text-primary" />
                {t("admin.title")}
              </h1>
              <p className="text-sm text-slate-500">
                {t("admin.subtitle")}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <LanguageSwitcher />
            <Button onClick={openCreate}>
              <Plus className="w-4 h-4" />
              {t("admin.newShop")}
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4 mb-8">
          <Card>
            <CardContent className="py-4 text-center">
              <Store className="w-6 h-6 text-primary mx-auto mb-2" />
              <p className="text-2xl font-bold text-navy">{shops.length}</p>
              <p className="text-xs text-slate-500">{t("admin.totalShops")}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="py-4 text-center">
              <Unlock className="w-6 h-6 text-emerald-500 mx-auto mb-2" />
              <p className="text-2xl font-bold text-navy">
                {shops.filter((s) => s.subscription_status === "active").length}
              </p>
              <p className="text-xs text-slate-500">{t("admin.active")}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="py-4 text-center">
              <Lock className="w-6 h-6 text-red-500 mx-auto mb-2" />
              <p className="text-2xl font-bold text-navy">
                {shops.filter((s) => s.subscription_status === "expired").length}
              </p>
              <p className="text-xs text-slate-500">{t("admin.expired")}</p>
            </CardContent>
          </Card>
        </div>

        {shops.length === 0 ? (
          <EmptyState
            icon={<Store className="w-16 h-16" />}
            title={t("admin.noShops")}
            description={t("admin.noShopsDesc")}
            action={
              <Button onClick={openCreate}>
                <Plus className="w-4 h-4" /> {t("admin.createShop")}
              </Button>
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {shops.map((shop) => (
              <Card key={shop.id} className="card-hover">
                <CardContent className="py-4">
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <h3 className="font-semibold text-navy text-lg">
                        {shop.name}
                      </h3>
                      <p className="text-xs text-slate-500 font-mono">
                        /{shop.slug}
                      </p>
                    </div>
                    <StatusBadge status={shop.subscription_status} />
                  </div>
                  <div className="space-y-1 text-sm text-slate-500 mb-4">
                    <p>📍 {shop.address || "—"}</p>
                    <p>📱 {shop.phone || "—"}</p>
                    <p className="flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {t("admin.validTill")} {shop.valid_till}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openEdit(shop)}
                    >
                      <Edit className="w-3 h-3" /> {t("common.edit")}
                    </Button>
                    <Button
                      size="sm"
                      variant={
                        shop.subscription_status === "active"
                          ? "destructive"
                          : "success"
                      }
                      onClick={() => toggleSubscription(shop)}
                    >
                      {shop.subscription_status === "active" ? (
                        <>
                          <Lock className="w-3 h-3" /> {t("admin.lock")}
                        </>
                      ) : (
                        <>
                          <Unlock className="w-3 h-3" /> {t("admin.activate")}
                        </>
                      )}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={!!editShop || showCreate}
        onClose={() => {
          setEditShop(null);
          setShowCreate(false);
        }}
        title={editShop ? t("admin.editShop") : t("admin.createNewShop")}
      >
        <div className="space-y-4">
          <Input
            label={t("settings.shopName")}
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="e.g., SparkClean Laundry"
          />
          <Input
            label={t("admin.urlSlug")}
            value={form.slug}
            onChange={(e) =>
              setForm({
                ...form,
                slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""),
              })
            }
            placeholder="e.g., sparkclean"
          />
          <Input
            label={t("common.phone")}
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            placeholder="9876543210"
          />
          <Input
            label={t("common.address")}
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            placeholder="123 MG Road, New Delhi"
          />
          <Input
            label="UPI ID"
            value={form.upi_id}
            onChange={(e) => setForm({ ...form, upi_id: e.target.value })}
            placeholder="shop@upi"
          />
          <Input
            label={t("admin.validTill")}
            type="date"
            value={form.valid_till}
            onChange={(e) => setForm({ ...form, valid_till: e.target.value })}
          />
          <Button className="w-full" onClick={saveShop}>
            {editShop ? t("admin.updateShop") : t("admin.createShop")}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
