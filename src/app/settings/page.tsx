"use client";

import React, { useEffect, useState } from "react";
import { DashboardLayout } from "@/components/layout/dashboard-layout";
import { useApp } from "@/components/providers/app-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { createClient } from "@/lib/supabase/client";
import {
  Card,
  CardContent,
  Button,
  Input,
  Modal,
  Spinner,
  EmptyState,
} from "@/components/ui";
import { formatCurrency } from "@/lib/utils";
import { DEMO_SERVICES } from "@/lib/demo-data";
import {
  Settings as SettingsIcon,
  Store,
  CreditCard,
  MessageCircle,
  Plus,
  Trash2,
  Save,
  Shirt,
} from "lucide-react";
import { GarmentIcon } from "@/components/ui/garment-icon";
import type { ServiceItem, ServiceType } from "@/lib/types/database";

export default function SettingsPage() {
  const { shop, demoMode, refreshShop } = useApp();
  const { t, tItem, tServiceType } = useLanguage();
  const supabase = createClient();

  const [shopForm, setShopForm] = useState({
    name: "",
    phone: "",
    address: "",
    upi_id: "",
    whatsapp_api_key: "",
    whatsapp_provider: "AiSensy",
  });
  const [savingShop, setSavingShop] = useState(false);

  const [services, setServices] = useState<ServiceItem[]>([]);
  const [showAddService, setShowAddService] = useState(false);
  const [serviceForm, setServiceForm] = useState({
    item_name: "",
    service_type: "Dry Clean" as ServiceType,
    price: "",
    icon_name: "shirt",
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (shop) {
      setShopForm({
        name: shop.name,
        phone: shop.phone,
        address: shop.address,
        upi_id: shop.upi_id || "",
        whatsapp_api_key: shop.whatsapp_api_key || "",
        whatsapp_provider: shop.whatsapp_provider || "AiSensy",
      });
      loadServices();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shop]);

  async function loadServices() {
    if (!shop) return;
    if (demoMode) {
      setServices(DEMO_SERVICES);
      setLoading(false);
      return;
    }
    const { data } = await supabase
      .from("service_items")
      .select("*")
      .eq("shop_id", shop.id)
      .order("service_type")
      .order("item_name");
    setServices((data as ServiceItem[]) || []);
    setLoading(false);
  }

  async function saveShopSettings() {
    if (!shop) return;
    setSavingShop(true);
    await supabase
      .from("shops")
      .update({
        name: shopForm.name,
        phone: shopForm.phone,
        address: shopForm.address,
        upi_id: shopForm.upi_id || null,
        whatsapp_api_key: shopForm.whatsapp_api_key || null,
        whatsapp_provider: shopForm.whatsapp_provider,
      })
      .eq("id", shop.id);
    await refreshShop();
    setSavingShop(false);
  }

  async function addService() {
    if (!shop || !serviceForm.item_name || !serviceForm.price) return;
    await supabase.from("service_items").insert({
      shop_id: shop.id,
      item_name: serviceForm.item_name,
      service_type: serviceForm.service_type,
      price: parseFloat(serviceForm.price),
      icon_name: serviceForm.icon_name,
    });
    setShowAddService(false);
    setServiceForm({
      item_name: "",
      service_type: "Dry Clean",
      price: "",
      icon_name: "shirt",
    });
    loadServices();
  }

  async function deleteService(id: string) {
    await supabase.from("service_items").delete().eq("id", id);
    loadServices();
  }

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center py-20">
          <Spinner className="w-8 h-8" />
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6 max-w-4xl">
        <div>
          <h1 className="text-2xl font-bold text-navy flex items-center gap-2">
            <SettingsIcon className="w-6 h-6" />
            {t("settings.title")}
          </h1>
          <p className="text-sm text-slate-500">
            {t("settings.subtitle")}
          </p>
        </div>

        <Card>
          <div className="px-6 py-4 border-b border-slate-100 flex items-center gap-2">
            <Store className="w-5 h-5 text-primary" />
            <h2 className="font-semibold text-navy">{t("settings.shopDetails")}</h2>
          </div>
          <CardContent className="py-4 space-y-4">
            <div className="grid md:grid-cols-2 gap-4">
              <Input
                label={t("settings.shopName")}
                value={shopForm.name}
                onChange={(e) =>
                  setShopForm({ ...shopForm, name: e.target.value })
                }
              />
              <Input
                label={t("common.phone")}
                value={shopForm.phone}
                onChange={(e) =>
                  setShopForm({ ...shopForm, phone: e.target.value })
                }
              />
              <Input
                label={t("common.address")}
                value={shopForm.address}
                onChange={(e) =>
                  setShopForm({ ...shopForm, address: e.target.value })
                }
                className="md:col-span-2"
              />
            </div>
            <div className="border-t border-slate-100 pt-4 mt-4">
              <h3 className="text-sm font-medium text-slate-600 flex items-center gap-2 mb-3">
                <CreditCard className="w-4 h-4" />
                {t("settings.paymentSettings")}
              </h3>
              <Input
                label={t("settings.upiLabel")}
                value={shopForm.upi_id}
                onChange={(e) =>
                  setShopForm({ ...shopForm, upi_id: e.target.value })
                }
                placeholder="shop@upi"
              />
            </div>
            <div className="border-t border-slate-100 pt-4 mt-4">
              <h3 className="text-sm font-medium text-slate-600 flex items-center gap-2 mb-3">
                <MessageCircle className="w-4 h-4" />
                {t("settings.whatsappTitle")}
              </h3>
              <div className="grid md:grid-cols-2 gap-4">
                <Input
                  label={t("settings.whatsappKey")}
                  type="password"
                  value={shopForm.whatsapp_api_key}
                  onChange={(e) =>
                    setShopForm({
                      ...shopForm,
                      whatsapp_api_key: e.target.value,
                    })
                  }
                  placeholder={t("settings.whatsappPlaceholder")}
                />
                <Input
                  label={t("settings.provider")}
                  value={shopForm.whatsapp_provider}
                  onChange={(e) =>
                    setShopForm({
                      ...shopForm,
                      whatsapp_provider: e.target.value,
                    })
                  }
                  placeholder="AiSensy"
                />
              </div>
            </div>
            <Button
              onClick={saveShopSettings}
              disabled={savingShop}
              className="mt-2"
            >
              {savingShop ? (
                <Spinner className="w-4 h-4" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              {t("settings.saveChanges")}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Shirt className="w-5 h-5 text-primary" />
              <h2 className="font-semibold text-navy">{t("settings.rateList")}</h2>
            </div>
            <Button size="sm" onClick={() => setShowAddService(true)}>
              <Plus className="w-4 h-4" />
              {t("settings.addItem")}
            </Button>
          </div>
          <CardContent className="py-0">
            {services.length === 0 ? (
              <EmptyState
                icon={<Shirt className="w-12 h-12" />}
                title={t("settings.noServices")}
                description={t("settings.noServicesDesc")}
              />
            ) : (
              <div className="divide-y divide-slate-50">
                {["Dry Clean", "Steam Press", "Wash & Fold", "Wash & Iron", "Stain Removal", "Express Wash"].map((type) => {
                  const typeServices = services.filter(
                    (s) => s.service_type === type
                  );
                  if (typeServices.length === 0) return null;
                  return (
                    <div key={type} className="py-4">
                      <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-3">
                        {tServiceType(type)}
                      </h3>
                      <div className="grid gap-2">
                        {typeServices.map((service) => (
                          <div
                            key={service.id}
                            className="flex items-center justify-between py-2 px-3 bg-slate-50 rounded-lg"
                          >
                            <div className="flex items-center gap-2.5">
                              <GarmentIcon
                                name={service.item_name}
                                iconName={service.icon_name}
                                className="w-4 h-4 text-primary"
                              />
                              <span className="text-sm font-medium text-navy">
                                {tItem(service.item_name)}
                              </span>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="text-sm font-semibold text-primary">
                                {formatCurrency(service.price)}
                              </span>
                              <button
                                onClick={() => deleteService(service.id)}
                                className="p-1 rounded hover:bg-red-50 text-slate-400 hover:text-red-500 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Modal
        open={showAddService}
        onClose={() => setShowAddService(false)}
        title={t("settings.addServiceTitle")}
      >
        <div className="space-y-4">
          <Input
            label={t("settings.itemName")}
            value={serviceForm.item_name}
            onChange={(e) =>
              setServiceForm({ ...serviceForm, item_name: e.target.value })
            }
            placeholder={t("settings.itemPlaceholder")}
          />
          <div className="space-y-1">
            <label className="block text-sm font-medium text-slate-700">
              {t("settings.serviceType")}
            </label>
            <div className="flex gap-2 flex-wrap">
              {(["Dry Clean", "Steam Press", "Wash & Fold", "Wash & Iron", "Stain Removal", "Express Wash"] as ServiceType[]).map(
                (type) => (
                  <button
                    key={type}
                    onClick={() =>
                      setServiceForm({ ...serviceForm, service_type: type })
                    }
                    className={`flex-1 px-3 py-2 text-sm font-medium rounded-lg transition-all cursor-pointer ${
                      serviceForm.service_type === type
                        ? "bg-primary text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {tServiceType(type)}
                  </button>
                )
              )}
            </div>
          </div>
          <Input
            label={t("settings.priceLabel")}
            type="number"
            value={serviceForm.price}
            onChange={(e) =>
              setServiceForm({ ...serviceForm, price: e.target.value })
            }
            placeholder="80"
          />
          <Button className="w-full" onClick={addService}>
            <Plus className="w-4 h-4" />
            {t("settings.addServiceBtn")}
          </Button>
        </div>
      </Modal>
    </DashboardLayout>
  );
}
