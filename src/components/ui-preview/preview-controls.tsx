"use client";

import React from "react";
import { Check } from "lucide-react";

export function ToggleSwitch({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      {(label || description) && (
        <div className="min-w-0">
          {label && <div className="text-[13px] font-medium text-slate-900">{label}</div>}
          {description && <div className="text-[12px] text-slate-500 mt-0.5">{description}</div>}
        </div>
      )}
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => !disabled && onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
          disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"
        }`}
        style={
          checked
            ? { backgroundColor: "var(--accent-primary)", borderColor: "var(--accent-primary)" }
            : { backgroundColor: "#E2E8F0", borderColor: "#CBD5E1" }
        }
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-2xs transition-transform ${
            checked ? "translate-x-5" : "translate-x-1"
          }`}
        />
      </button>
    </div>
  );
}

export function TickCheckbox({
  checked,
  onChange,
  label,
  sublabel,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  sublabel?: string;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="flex items-start gap-2.5 p-2.5 rounded-[8px] border text-left transition-colors w-full"
      style={
        checked
          ? { backgroundColor: "var(--accent-soft)", borderColor: "var(--accent-border)" }
          : { backgroundColor: "#FFFFFF", borderColor: "#E5E7EB" }
      }
    >
      <span
        className="mt-0.5 w-4 h-4 rounded-[4px] border flex items-center justify-center shrink-0"
        style={
          checked
            ? { backgroundColor: "var(--accent-primary)", borderColor: "var(--accent-primary)", color: "#FFFFFF" }
            : { backgroundColor: "#FFFFFF", borderColor: "#CBD5E1" }
        }
      >
        {checked && <Check className="w-3 h-3" strokeWidth={2.5} />}
      </span>
      <span className="min-w-0">
        <span className="block text-[13px] font-medium text-slate-900 leading-tight">{label}</span>
        {sublabel && <span className="block text-[12px] text-slate-500 mt-0.5 leading-snug">{sublabel}</span>}
      </span>
    </button>
  );
}
