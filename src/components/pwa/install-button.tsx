"use client";

import { useState } from "react";
import { Download, MoreVertical, Share, SquarePlus } from "lucide-react";
import { Button, Modal } from "@/components/ui";
import { useLanguage } from "@/components/providers/language-provider";
import { cn } from "@/lib/utils";
import type { TranslationKey } from "@/lib/i18n/translations";
import { promptInstall, useInstallState } from "./install-store";

type Variant = "default" | "secondary" | "outline" | "ghost" | "gold";

/**
 * "Install app" button. Renders nothing when the app is already installed or the device cannot install it.
 * Android/Chrome: opens the native install dialog. iPhone/iPad and other phones: a short how-to sheet.
 */
export function InstallAppButton({
  variant = "outline",
  size = "md",
  className,
  labelKey = "pwa.install",
}: {
  variant?: Variant;
  size?: "sm" | "md" | "lg";
  className?: string;
  labelKey?: TranslationKey;
}) {
  const { t } = useLanguage();
  const state = useInstallState();
  const [help, setHelp] = useState(false);

  if (state === "none" || state === "installed") return null;

  const steps: { icon: typeof Share; key: TranslationKey }[] =
    state === "ios"
      ? [
          { icon: Share, key: "pwa.iosStep1" },
          { icon: SquarePlus, key: "pwa.iosStep2" },
          { icon: Download, key: "pwa.iosStep3" },
        ]
      : [
          { icon: MoreVertical, key: "pwa.androidStep1" },
          { icon: Download, key: "pwa.androidStep2" },
        ];

  return (
    <>
      <Button
        variant={variant}
        size={size}
        className={cn(className)}
        onClick={async () => {
          if (state === "prompt") await promptInstall();
          else setHelp(true);
        }}
      >
        <Download className="w-4 h-4" /> {t(labelKey)}
      </Button>

      <Modal
        open={help}
        onClose={() => setHelp(false)}
        title={t("pwa.installTitle")}
        footer={
          <Button className="w-full" size="lg" onClick={() => setHelp(false)}>
            {t("pwa.gotIt")}
          </Button>
        }
      >
        <p className="text-sm text-slate-600 mb-4">{t("pwa.installDesc")}</p>
        <ol className="space-y-3">
          {steps.map((s, i) => (
            <li key={s.key} className="flex items-center gap-3 rounded-xl border border-slate-200 p-3">
              <span className="w-9 h-9 shrink-0 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                <s.icon className="w-5 h-5" />
              </span>
              <span className="text-sm text-slate-800">
                <span className="font-bold text-primary mr-1.5">{i + 1}.</span>
                {t(s.key)}
              </span>
            </li>
          ))}
        </ol>
      </Modal>
    </>
  );
}
