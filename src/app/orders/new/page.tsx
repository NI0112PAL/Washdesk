"use client";

import React, { useEffect, useState, useRef, useCallback } from "react";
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
  Textarea,
  Badge,
  Spinner,
} from "@/components/ui";
import {
  formatCurrency,
  getDefaultDeliveryDate,
  getTrackingUrl,
  getWhatsAppUrl,
} from "@/lib/utils";
import { DEMO_CUSTOMERS, DEMO_SERVICES, getDemoOrders, saveDemoOrder } from "@/lib/demo-data";
import {
  Search,
  UserPlus,
  Plus,
  Minus,
  Trash2,
  ShoppingBag,
  StickyNote,
  Calendar,
  CheckCircle,
} from "lucide-react";
import { GarmentIcon } from "@/components/ui/garment-icon";
import type { ServiceItem, Customer, OrderItem, ServiceType } from "@/lib/types/database";

const SERVICE_TYPES: ServiceType[] = [
  "Dry Clean",
  "Steam Press",
  "Wash & Fold",
  "Wash & Iron",
  "Stain Removal",
  "Express Wash",
];

const SERVICE_TYPE_COLORS: Record<string, string> = {
  "Dry Clean": "border-primary/30 bg-primary/5",
  "Steam Press": "border-amber-300 bg-amber-50",
  "Wash & Fold": "border-emerald-300 bg-emerald-50",
  "Wash & Iron": "border-indigo-300 bg-indigo-50",
  "Stain Removal": "border-rose-300 bg-rose-50",
  "Express Wash": "border-cyan-300 bg-cyan-50",
};

function toLocalDateTimeInput(date: Date): string {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

export default function NewOrderPage() {
  const { shop, demoMode } = useApp();
  const { t, tItem, tServiceType } = useLanguage();
  const supabase = createClient();

  const [phone, setPhone] = useState("");
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [customerAddress, setCustomerAddress] = useState("");
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [searchingCustomer, setSearchingCustomer] = useState(false);

  const [services, setServices] = useState<ServiceItem[]>([]);
  const [activeServiceType, setActiveServiceType] = useState("Dry Clean");

  const [cart, setCart] = useState<(OrderItem & { id?: string })[]>([]);
  const [noteModal, setNoteModal] = useState<number | null>(null);
  const [noteText, setNoteText] = useState("");

  const [advance, setAdvance] = useState("");
  const [orderDate, setOrderDate] = useState(() => toLocalDateTimeInput(new Date()));
  const [deliveryDate, setDeliveryDate] = useState(() =>
    toLocalDateTimeInput(getDefaultDeliveryDate())
  );
  const [submitting, setSubmitting] = useState(false);
  const [orderCreated, setOrderCreated] = useState<{
    orderNumber: number;
    orderId: string;
  } | null>(null);

  const phoneRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (shop) loadServices();
    phoneRef.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shop]);

  async function loadServices() {
    if (!shop) return;
    if (demoMode) {
      setServices(DEMO_SERVICES);
      return;
    }
    const { data } = await supabase
      .from("service_items")
      .select("*")
      .eq("shop_id", shop.id)
      .order("item_name");
    if (data) setServices(data as ServiceItem[]);
  }

  const searchCustomer = useCallback(async (phoneNum: string) => {
    if (!shop || phoneNum.length < 10) return;
    setSearchingCustomer(true);
    if (demoMode) {
      const found = DEMO_CUSTOMERS.find((c) => c.phone === phoneNum) || null;
      setCustomer(found);
      setShowNewCustomer(!found);
      setSearchingCustomer(false);
      return;
    }
    const { data } = await supabase
      .from("customers")
      .select("*")
      .eq("shop_id", shop.id)
      .eq("phone", phoneNum)
      .single();

    if (data) {
      setCustomer(data as Customer);
      setShowNewCustomer(false);
    } else {
      setCustomer(null);
      setShowNewCustomer(true);
    }
    setSearchingCustomer(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shop, supabase]);

  function handlePhoneChange(value: string) {
    const digits = value.replace(/\D/g, "").slice(0, 10);
    setPhone(digits);
    if (digits.length === 10) {
      searchCustomer(digits);
    } else {
      setCustomer(null);
      setShowNewCustomer(false);
    }
  }

  function addToCart(service: ServiceItem) {
    const existingIdx = cart.findIndex(
      (c) =>
        c.item_name === service.item_name &&
        c.service_type === service.service_type
    );
    if (existingIdx >= 0) {
      const updated = [...cart];
      updated[existingIdx].qty += 1;
      setCart(updated);
    } else {
      setCart([
        ...cart,
        {
          id: service.id,
          item_name: service.item_name,
          service_type: service.service_type as OrderItem["service_type"],
          qty: 1,
          price: service.price,
        },
      ]);
    }
  }

  function updateQty(index: number, delta: number) {
    const updated = [...cart];
    updated[index].qty = Math.max(0, updated[index].qty + delta);
    if (updated[index].qty === 0) {
      updated.splice(index, 1);
    }
    setCart(updated);
  }

  function saveNote(index: number) {
    const updated = [...cart];
    updated[index].notes = noteText;
    setCart(updated);
    setNoteModal(null);
    setNoteText("");
  }

  const totalAmount = cart.reduce((sum, item) => sum + item.price * item.qty, 0);
  const advanceAmount = parseFloat(advance) || 0;
  const balanceAmount = Math.max(0, totalAmount - advanceAmount);

  async function createOrder() {
    if (!shop || (!customer && !customerName) || cart.length === 0) return;
    setSubmitting(true);

    try {
      if (demoMode) {
        const existing = getDemoOrders();
        const maxNum = existing.reduce((m, o) => Math.max(m, o.order_number), 1000);
        const newOrderNumber = maxNum + 1;
        const newOrderId = `demo-${newOrderNumber}`;
        const custObj: Customer = customer || {
          id: `cust-${Date.now()}`,
          shop_id: shop.id,
          phone,
          name: customerName,
          address: customerAddress,
        };
        const orderItems: OrderItem[] = cart.map(({ item_name, service_type, qty, price, notes }) => ({
          item_name,
          service_type,
          qty,
          price,
          notes,
        }));
        saveDemoOrder({
          id: newOrderId,
          shop_id: shop.id,
          order_number: newOrderNumber,
          customer_id: custObj.id,
          customer: custObj,
          items: orderItems,
          total_amount: totalAmount,
          advance_paid: advanceAmount,
          balance_amount: balanceAmount,
          payment_status: balanceAmount <= 0 ? "Paid" : advanceAmount > 0 ? "Partial" : "Unpaid",
          order_status: "Received",
          delivery_date: new Date(deliveryDate).toISOString(),
          created_at: new Date(orderDate).toISOString(),
        });
        setOrderCreated({
          orderNumber: newOrderNumber,
          orderId: newOrderId,
        });
        setSubmitting(false);
        return;
      }
      let customerId = customer?.id;
      if (!customerId) {
        const { data: newCustomer, error: custErr } = await supabase
          .from("customers")
          .insert({
            shop_id: shop.id,
            phone,
            name: customerName,
            address: customerAddress,
          })
          .select()
          .single();
        if (custErr) throw custErr;
        const typedCust = newCustomer as Customer;
        customerId = typedCust.id;
        setCustomer(typedCust);
      }

      const orderItems: OrderItem[] = cart.map(({ item_name, service_type, qty, price, notes }) => ({
        item_name,
        service_type,
        qty,
        price,
        notes,
      }));

      const { data: order, error: orderErr } = await supabase
        .from("orders")
        .insert({
          shop_id: shop.id,
          customer_id: customerId,
          items: orderItems,
          total_amount: totalAmount,
          advance_paid: advanceAmount,
          delivery_date: new Date(deliveryDate).toISOString(),
          created_at: new Date(orderDate).toISOString(),
        })
        .select()
        .single();

      if (orderErr) throw orderErr;

      const typedOrder = order as { id: string; order_number: number };

      try {
        await fetch("/api/notify-whatsapp", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            orderId: typedOrder.id,
            shopId: shop.id,
            type: "created",
          }),
        });
      } catch {
        const trackUrl = getTrackingUrl(shop.slug, typedOrder.order_number);
        const custName = customer?.name || customerName;
        const msg = `Hi ${custName}, aapka Order #${typedOrder.order_number} WashDesk par register ho chuka hai! Total Bill: ₹${totalAmount}, Advance: ₹${advanceAmount}. Live progress update dekhne ke liye is link par click karein: ${trackUrl}. Dhanyawad!`;
        window.open(getWhatsAppUrl(phone, msg), "_blank");
      }

      setOrderCreated({
        orderNumber: typedOrder.order_number,
        orderId: typedOrder.id,
      });
    } catch (err) {
      console.error("Order creation failed:", err);
      alert("Failed to create order. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  function resetForm() {
    setPhone("");
    setCustomer(null);
    setCustomerName("");
    setCustomerAddress("");
    setShowNewCustomer(false);
    setCart([]);
    setAdvance("");
    setOrderDate(toLocalDateTimeInput(new Date()));
    setDeliveryDate(toLocalDateTimeInput(getDefaultDeliveryDate()));
    setOrderCreated(null);
    phoneRef.current?.focus();
  }

  const filteredServices = services.filter(
    (s) => s.service_type === activeServiceType
  );

  if (orderCreated) {
    return (
      <DashboardLayout>
        <div className="max-w-lg mx-auto py-16 text-center">
          <div className="w-20 h-20 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-6">
            <CheckCircle className="w-10 h-10 text-emerald-600" />
          </div>
          <h1 className="text-3xl font-bold text-navy mb-2">
            {t("pos.orderCreated")}
          </h1>
          <p className="text-lg text-slate-500 mb-2">
            {t("orders.order")} <span className="font-bold text-navy">WD-{orderCreated.orderNumber}</span>{" "}
            {t("pos.orderRegistered")}
          </p>
          <p className="text-sm text-slate-400 mb-8">
            {t("pos.notifDispatched")}
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <a href={`/orders/${orderCreated.orderId}/print`}>
              <Button variant="outline" size="lg">
                {t("pos.printReceipt")}
              </Button>
            </a>
            <Button size="lg" onClick={resetForm}>
              {t("pos.title")}
            </Button>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6 max-w-6xl">
        <div>
          <h1 className="text-2xl font-bold text-navy">{t("pos.title")}</h1>
          <p className="text-sm text-slate-500">
            {t("pos.subtitle")}
          </p>
        </div>

        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            {/* Customer Lookup */}
            <Card>
              <CardContent className="py-4 space-y-4">
                <h2 className="font-semibold text-navy flex items-center gap-2">
                  <Search className="w-4 h-4" />
                  {t("pos.customerLookup")}
                </h2>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="relative">
                    <input
                      ref={phoneRef}
                      type="tel"
                      placeholder={t("pos.phonePlaceholder")}
                      value={phone}
                      onChange={(e) => handlePhoneChange(e.target.value)}
                      maxLength={10}
                      className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono tracking-wider focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
                    />
                    {searchingCustomer && (
                      <Spinner className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4" />
                    )}
                  </div>
                  <div className="relative">
                    <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                    <input
                      type="datetime-local"
                      aria-label={t("pos.orderDateTime")}
                      title={t("pos.orderDateTime")}
                      value={orderDate}
                      onChange={(e) => setOrderDate(e.target.value)}
                      className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
                    />
                  </div>
                </div>

                {customer && (
                  <div className="flex items-center gap-3 p-3 bg-emerald-50 border border-emerald-200 rounded-xl">
                    <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
                    <div className="flex-1">
                      <p className="text-sm font-semibold text-emerald-800">
                        {customer.name}
                      </p>
                      <p className="text-xs text-emerald-600">{customer.phone}</p>
                    </div>
                    <Badge className="bg-emerald-100 text-emerald-700">
                      {t("pos.existing")}
                    </Badge>
                  </div>
                )}

                {showNewCustomer && (
                  <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl space-y-3">
                    <div className="flex items-center gap-2 text-sm font-medium text-blue-700">
                      <UserPlus className="w-4 h-4" />
                      {t("pos.newCustomerTitle")}
                    </div>
                    <Input
                      placeholder={t("pos.customerNamePlaceholder")}
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                    />
                    <Input
                      placeholder={t("pos.customerAddressPlaceholder")}
                      value={customerAddress}
                      onChange={(e) => setCustomerAddress(e.target.value)}
                    />
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Service Selection */}
            <Card>
              <CardContent className="py-4 space-y-4">
                <h2 className="font-semibold text-navy flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4" />
                  {t("pos.selectServices")}
                </h2>
                <div className="flex gap-2 flex-wrap">
                  {SERVICE_TYPES.map((type) => (
                    <button
                      key={type}
                      onClick={() => setActiveServiceType(type)}
                      className={`px-4 py-2 text-sm font-medium rounded-lg transition-all cursor-pointer ${
                        activeServiceType === type
                          ? "bg-primary text-white shadow-sm"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {tServiceType(type)}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {filteredServices.map((service) => {
                    const inCart = cart.find(
                      (c) =>
                        c.item_name === service.item_name &&
                        c.service_type === service.service_type
                    );
                    return (
                      <button
                        key={service.id}
                        onClick={() => addToCart(service)}
                        className={`relative p-4 rounded-xl border-2 transition-all text-left cursor-pointer hover:shadow-md ${
                          inCart
                            ? "border-primary bg-primary/5 shadow-sm"
                            : SERVICE_TYPE_COLORS[service.service_type] ||
                              "border-slate-200 bg-white"
                        }`}
                      >
                        <div className="mb-2">
                          <GarmentIcon
                            name={service.item_name}
                            iconName={service.icon_name}
                            className="w-8 h-8"
                          />
                        </div>
                        <p className="text-sm font-semibold text-navy truncate">
                          {tItem(service.item_name)}
                        </p>
                        <p className="text-xs text-slate-500">
                          {formatCurrency(service.price)}
                        </p>
                        {inCart && (
                          <span className="absolute -top-2 -right-2 w-6 h-6 bg-primary text-white text-xs font-bold rounded-full flex items-center justify-center">
                            {inCart.qty}
                          </span>
                        )}
                      </button>
                    );
                  })}
                  {filteredServices.length === 0 && (
                    <p className="col-span-3 text-center text-sm text-slate-400 py-8">
                      {t("pos.noServices")}
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Right: Cart */}
          <div className="space-y-6">
            <Card className="sticky top-4">
              <div className="px-6 py-4 border-b border-slate-100">
                <h2 className="font-semibold text-navy">{t("pos.orderSummary")}</h2>
              </div>
              <CardContent className="py-4 space-y-4">
                {cart.length === 0 ? (
                  <p className="text-sm text-slate-400 text-center py-8">
                    {t("pos.clickToAdd")}
                  </p>
                ) : (
                  <div className="space-y-3 max-h-80 overflow-y-auto custom-scrollbar">
                    {cart.map((item, idx) => (
                      <div
                        key={idx}
                        className="p-3 bg-slate-50 rounded-xl space-y-2.5 border border-slate-100"
                      >
                        <div className="flex items-start gap-3">
                          <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center shrink-0">
                            <GarmentIcon name={item.item_name} className="w-5 h-5" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-navy leading-snug">
                              {tItem(item.item_name)}
                            </p>
                            <p className="text-xs text-slate-500">
                              {tServiceType(item.service_type)} · {formatCurrency(item.price)}
                            </p>
                          </div>
                          <span className="text-sm font-bold text-navy shrink-0">
                            {formatCurrency(item.price * item.qty)}
                          </span>
                        </div>

                        {item.notes && (
                          <p className="text-xs text-amber-700 bg-amber-50 px-2.5 py-1 rounded-md">
                            📝 {item.notes}
                          </p>
                        )}

                        <div className="flex items-center justify-between pt-1 border-t border-slate-200/70">
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => updateQty(idx, -1)}
                              className="w-7 h-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center hover:bg-slate-100 cursor-pointer"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="w-7 text-center text-sm font-semibold">
                              {item.qty}
                            </span>
                            <button
                              onClick={() => updateQty(idx, 1)}
                              className="w-7 h-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center hover:bg-slate-100 cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => {
                                setNoteText(item.notes || "");
                                setNoteModal(idx);
                              }}
                              className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500 cursor-pointer"
                            >
                              <StickyNote className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => updateQty(idx, -item.qty)}
                              className="p-1.5 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-500 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {cart.length > 0 && (
                  <div className="border-t border-slate-200 pt-4 space-y-3">
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-500">
                        {t("pos.subtotal")} ({cart.reduce((s, i) => s + i.qty, 0)} {t("common.items")})
                      </span>
                      <span className="font-semibold text-navy">
                        {formatCurrency(totalAmount)}
                      </span>
                    </div>

                    <Input
                      type="number"
                      label={t("pos.advanceLabel")}
                      placeholder="0"
                      value={advance}
                      onChange={(e) => setAdvance(e.target.value)}
                      min="0"
                      max={String(totalAmount)}
                    />

                    <div className="flex justify-between text-sm font-bold">
                      <span className="text-navy">{t("pos.balanceDue")}</span>
                      <span
                        className={
                          balanceAmount > 0 ? "text-red-600" : "text-emerald-600"
                        }
                      >
                        {formatCurrency(balanceAmount)}
                      </span>
                    </div>

                    <div className="relative">
                      <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input
                        type="datetime-local"
                        value={deliveryDate}
                        onChange={(e) => setDeliveryDate(e.target.value)}
                        className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
                      />
                    </div>

                    <Button
                      className="w-full py-3"
                      size="lg"
                      onClick={createOrder}
                      disabled={
                        submitting ||
                        cart.length === 0 ||
                        (!customer && !customerName) ||
                        phone.length < 10
                      }
                    >
                      {submitting ? (
                        <Spinner className="w-5 h-5" />
                      ) : (
                        <>
                          <CheckCircle className="w-5 h-5" />
                          {t("pos.createOrder")} — {formatCurrency(totalAmount)}
                        </>
                      )}
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      <Modal
        open={noteModal !== null}
        onClose={() => setNoteModal(null)}
        title={t("pos.garmentNotes")}
      >
        <div className="space-y-4">
          <Textarea
            label={t("pos.notesLabel")}
            placeholder={t("pos.notesPlaceholder")}
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
          />
          <div className="flex gap-3">
            <Button
              className="flex-1"
              onClick={() => noteModal !== null && saveNote(noteModal)}
            >
              {t("pos.saveNote")}
            </Button>
            <Button variant="outline" onClick={() => setNoteModal(null)}>
              {t("common.cancel")}
            </Button>
          </div>
        </div>
      </Modal>
    </DashboardLayout>
  );
}
