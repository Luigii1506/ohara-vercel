"use client";

import { Languages } from "lucide-react";
import { PrintLanguage } from "@/store/printQueueStore";

interface PrintLanguageToggleProps {
  value: PrintLanguage;
  onChange: (value: PrintLanguage) => void;
  className?: string;
}

const OPTIONS: { value: PrintLanguage; label: string }[] = [
  { value: "en", label: "English" },
  { value: "es", label: "Español" },
];

export default function PrintLanguageToggle({
  value,
  onChange,
  className = "",
}: PrintLanguageToggleProps) {
  return (
    <div
      className={`flex items-center gap-2 rounded-full border border-oh-border bg-oh-surface p-1 ${className}`.trim()}
    >
      <div className="flex items-center gap-2 pl-3 pr-1 text-oh-subtle">
        <Languages className="h-4 w-4" aria-hidden />
        <span className="text-xs font-semibold uppercase tracking-[0.18em]">
          Proxy
        </span>
      </div>
      <div className="flex items-center gap-1">
        {OPTIONS.map((option) => {
          const isActive = option.value === value;

          return (
            <button
              key={option.value}
              type="button"
              onClick={() => onChange(option.value)}
              className={`oh-press h-9 rounded-oh-control px-3.5 text-sm font-semibold outline-none transition focus-visible:ring-2 focus-visible:ring-oh-gold ${
                isActive
                  ? "bg-oh-primary text-oh-on-primary shadow-oh-xs"
                  : "text-oh-subtle hover:bg-oh-muted hover:text-oh-ink"
              }`}
              aria-pressed={isActive}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
