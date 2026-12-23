"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Mail, Plus, Trash2, UserCircle2 } from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { useToast } from "@/components/ui/toast";
import { Avatar, Badge, Button, Card, CardHeader, ConfirmDialog, Input, Modal, PageHeader, Select, Skeleton } from "@/components/ui";
import { NoAccess } from "@/components/ui/no-access";
import { ROLES } from "@/lib/permissions";
import type { Role } from "@/lib/types/database";
import type { TeamData } from "@/lib/data/types";
import type { TranslationKey } from "@/lib/i18n/translations";

const ROLE_TONE: Record<Role, string> = {
  owner: "bg-violet-100 text-violet-800",
  manager: "bg-sky-100 text-sky-800",
  cashier: "bg-emerald-100 text-emerald-800",
  operator: "bg-amber-100 text-amber-800",
};

export default function TeamPage() {
  const { repo, org, stores, can, user } = useApp();
  const { t } = useLanguage();
  const toast = useToast();
  const [team, setTeam] = useState<TeamData | null>(null);
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("cashier");
  const [storeId, setStoreId] = useState("");
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState<{ kind: "member" | "invite"; id: string } | null>(null);

  const load = useCallback(async () => {
    if (org) setTeam(await repo.listTeam(org.id));
  }, [repo, org]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  if (!can("team.manage") || !org) return <NoAccess />;

  const storeScoped = role !== "owner";
  const storeName = (id: string | null) => (id ? stores.find((s) => s.id === id)?.name ?? "—" : t("team.allStores"));

  async function add() {
    if (!org) return;
    setBusy(true);
    try {
      const sid = role === "owner" ? null : storeId || null;
      const res = await repo.addMember(org.id, email, sid, role);
      toast.success(res === "added" ? t("team.added") : t("team.invited"));
      setOpen(false);
      setEmail("");
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("common.error"));
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    if (!del) return;
    try {
      if (del.kind === "member") await repo.removeMember(del.id);
      else await repo.removeInvite(del.id);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("common.error"));
    }
    setDel(null);
  }

  return (
    <div className="max-w-4xl">
      <PageHeader title={t("nav.team")} subtitle={t("team.subtitle")} actions={<Button onClick={() => { setOpen(true); setStoreId(stores[0]?.id ?? ""); }}><Plus className="w-4 h-4" /> {t("team.add")}</Button>} />

      <Card className="mb-6">
        <CardHeader title={t("team.members")} icon={<UserCircle2 className="w-4 h-4" />} />
        {!team ? (
          <div className="p-5"><Skeleton className="h-24" /></div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {team.members.map((m) => (
              <li key={m.id} className="px-5 py-3.5 flex items-center gap-3">
                <Avatar name={m.user?.name || m.user?.email || "?"} />
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-slate-900 truncate">{m.user?.name || m.user?.email}{m.user_id === user?.id && <span className="text-xs text-slate-400"> ({t("team.you")})</span>}</p>
                  <p className="text-xs text-slate-500 truncate">{m.user?.email} · {storeName(m.shop_id)}</p>
                </div>
                <Badge className={ROLE_TONE[m.role]}>{t(`role.${m.role}` as TranslationKey)}</Badge>
                <button onClick={() => setDel({ kind: "member", id: m.id })} aria-label="Remove" className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"><Trash2 className="w-4 h-4" /></button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {team && team.invites.length > 0 && (
        <Card className="mb-6">
          <CardHeader title={t("team.pending")} icon={<Mail className="w-4 h-4" />} />
          <ul className="divide-y divide-slate-100">
            {team.invites.map((i) => (
              <li key={i.id} className="px-5 py-3.5 flex items-center gap-3">
                <div className="flex-1 min-w-0"><p className="font-medium text-slate-900 truncate">{i.email}</p><p className="text-xs text-slate-500">{storeName(i.shop_id)} · {t("team.pendingHint")}</p></div>
                <Badge className={ROLE_TONE[i.role]}>{t(`role.${i.role}` as TranslationKey)}</Badge>
                <button onClick={() => setDel({ kind: "invite", id: i.id })} aria-label="Remove" className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"><Trash2 className="w-4 h-4" /></button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <CardHeader title={t("team.rolesTitle")} />
        <dl className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          {ROLES.map((r) => (
            <div key={r}>
              <dt><Badge className={ROLE_TONE[r]}>{t(`role.${r}` as TranslationKey)}</Badge></dt>
              <dd className="text-slate-500 mt-1.5">{t(`roleDesc.${r}` as TranslationKey)}</dd>
            </div>
          ))}
        </dl>
      </Card>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={t("team.add")}
        footer={
          <>
            <Button variant="outline" className="flex-1" onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
            <Button className="flex-1" loading={busy} onClick={add} disabled={!email.includes("@")}>{t("team.addBtn")}</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input label={t("login.email")} type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="staff@email.com" hint={t("team.emailHint")} autoFocus />
          <Select label={t("team.role")} value={role} onChange={(e) => setRole(e.target.value as Role)} options={ROLES.map((r) => ({ value: r, label: `${t(`role.${r}` as TranslationKey)} — ${t(`roleDesc.${r}` as TranslationKey)}` }))} />
          {storeScoped && (
            <Select
              label={t("team.access")}
              value={storeId}
              onChange={(e) => setStoreId(e.target.value)}
              options={[...(role === "manager" ? [{ value: "", label: t("team.allStores") }] : []), ...stores.map((s) => ({ value: s.id, label: s.name }))]}
            />
          )}
        </div>
      </Modal>

      <ConfirmDialog open={!!del} onClose={() => setDel(null)} onConfirm={confirmDelete} danger title={t("team.removeTitle")} message={t("team.removeMsg")} confirmLabel={t("common.delete")} cancelLabel={t("common.cancel")} />
    </div>
  );
}
