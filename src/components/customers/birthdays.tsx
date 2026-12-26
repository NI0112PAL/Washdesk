"use client";

import { useEffect, useState } from "react";
import { Cake, MessageCircle } from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { Avatar, Button, Card, CardHeader, Modal, Textarea } from "@/components/ui";
import type { Birthday } from "@/lib/data/types";
import { birthdayIn } from "@/lib/dates";
import { fill } from "@/lib/delivery";
import { buildBirthdayMessage } from "@/lib/messages";
import { cn, getWhatsAppUrl } from "@/lib/utils";

/** "Birthday today / tomorrow / in 4 days"; nothing when it is further away or unknown. */
export function BirthdayTag({ dob }: { dob: string | null | undefined }) {
  const { t } = useLanguage();
  const days = birthdayIn(dob);
  if (days === null) return null;
  return (
    <span className={cn("inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap", days === 0 ? "bg-gold text-navy" : "bg-amber-100 text-amber-800")}>
      <Cake className="w-3 h-3" /> {days === 0 ? t("bd.today") : days === 1 ? t("bd.tomorrow") : fill(t("bd.inDays"), { n: days })}
    </span>
  );
}

/** Dashboard card: whose birthday is coming up, with a WhatsApp offer the shop can edit. Hidden when there is none. */
export function BirthdaysCard() {
  const { repo, org, currentStore, can } = useApp();
  const { t } = useLanguage();
  const [rows, setRows] = useState<Birthday[]>([]);
  const [to, setTo] = useState<Birthday | null>(null);
  const [text, setText] = useState("");
  const allowed = can("customers.view");
  const orgId = org?.id;

  useEffect(() => {
    if (!orgId || !allowed) return;
    let cancelled = false;
    repo.listBirthdays(orgId).then((r) => !cancelled && setRows(r)).catch(() => {}); // a missing card never blocks the dashboard
    return () => { cancelled = true; };
  }, [repo, orgId, allowed]);

  if (rows.length === 0) return null;
  return (
    <Card className="mb-6">
      <CardHeader title={`${t("bd.title")} (${rows.length})`} icon={<Cake className="w-4 h-4" />} />
      <ul className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
        {rows.map((r) => (
          <li key={r.customer.id} className="px-4 sm:px-5 py-3 flex items-center gap-3">
            <Avatar name={r.customer.name} />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-slate-900 truncate">{r.customer.name}</p>
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">{r.customer.phone} <BirthdayTag dob={r.customer.dob} /></p>
            </div>
            <Button size="sm" variant="outline" className="text-emerald-700 border-emerald-300 hover:bg-emerald-50" onClick={() => { setTo(r); setText(buildBirthdayMessage(r.customer.name, currentStore?.name ?? org?.name ?? "")); }}>
              <MessageCircle className="w-4 h-4" /> {t("bd.send")}
            </Button>
          </li>
        ))}
      </ul>
      <Modal
        open={to !== null}
        onClose={() => setTo(null)}
        title={to?.customer.name}
        footer={
          <a href={to ? getWhatsAppUrl(to.customer.phone, text) : undefined} target="_blank" rel="noreferrer" onClick={() => setTo(null)} className="flex-1">
            <Button variant="success" className="w-full"><MessageCircle className="w-4 h-4" /> {t("bd.sendWa")}</Button>
          </a>
        }
      >
        <Textarea label={t("bd.message")} rows={6} value={text} onChange={(e) => setText(e.target.value)} autoFocus />
      </Modal>
    </Card>
  );
}
