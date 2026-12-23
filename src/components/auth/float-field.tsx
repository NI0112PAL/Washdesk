"use client";

import React, { useId } from "react";
import { cn } from "@/lib/utils";

/**
 * Liquid-glass text field with a floating label: the label sits inside the field and glides up as soon as the
 * field is focused, typed in, or filled by the browser's autofill. Shows its own error under the field.
 */
export const FloatField = React.forwardRef<
  HTMLInputElement,
  Omit<React.InputHTMLAttributes<HTMLInputElement>, "placeholder"> & {
    label: string;
    icon: React.ReactNode;
    error?: string;
    hint?: string;
    /** Something to put at the right end of the field, such as a Show/Hide button. */
    trailing?: React.ReactNode;
    wrapRef?: React.Ref<HTMLDivElement>;
  }
>(({ label, icon, error, hint, trailing, wrapRef, className, id, ...props }, ref) => {
  const auto = useId();
  const fid = id ?? auto;
  const note = error || hint;
  return (
    <div ref={wrapRef} data-field>
      <div className="relative">
        <input
          ref={ref}
          id={fid}
          // A single space keeps :placeholder-shown working, which tells the label whether the field is empty.
          placeholder=" "
          aria-invalid={error ? true : undefined}
          aria-describedby={note ? `${fid}-note` : undefined}
          className={cn(
            "liquid-field peer h-14 w-full rounded-2xl border bg-white/[0.04] pl-11 pt-5 pb-1.5 text-[15px] font-medium text-white outline-none",
            "transition-[border-color,background-color,box-shadow] duration-200",
            "focus:bg-white/[0.07] focus:ring-4",
            error ? "border-red-400/70 focus:ring-red-400/15" : "border-white/12 hover:border-white/20 focus:border-sky-400/70 focus:ring-sky-400/15",
            trailing ? "pr-20" : "pr-4",
            className
          )}
          {...props}
        />
        <span className={cn("pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 transition-colors", error ? "text-red-300" : "text-slate-400 peer-focus:text-sky-300")}>{icon}</span>
        <label
          htmlFor={fid}
          className={cn(
            "pointer-events-none absolute left-11 top-1/2 -translate-y-1/2 origin-left text-[15px] text-slate-400 transition-all duration-200 ease-out",
            "peer-focus:top-[15px] peer-focus:text-[11px] peer-focus:font-semibold peer-focus:tracking-wide",
            "peer-[:not(:placeholder-shown)]:top-[15px] peer-[:not(:placeholder-shown)]:text-[11px] peer-[:not(:placeholder-shown)]:font-semibold peer-[:not(:placeholder-shown)]:tracking-wide",
            "peer-autofill:top-[15px] peer-autofill:text-[11px] peer-autofill:font-semibold",
            error ? "peer-focus:text-red-300" : "peer-focus:text-sky-300"
          )}
        >
          {label}
        </label>
        {trailing && <span className="absolute right-2 top-1/2 -translate-y-1/2">{trailing}</span>}
      </div>
      {note && (
        <p id={`${fid}-note`} role={error ? "alert" : undefined} className={cn("mt-1.5 pl-1 text-xs", error ? "text-red-300" : "text-slate-400")}>
          {note}
        </p>
      )}
    </div>
  );
});
FloatField.displayName = "FloatField";
