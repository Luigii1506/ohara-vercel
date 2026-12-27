"use client";

import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { callMessage } from "@/components/juegos/studio/shared";
import { StudioButton } from "@/components/studio/ui";
import { formatCode, type GameKey } from "@/lib/chests/rules";
import { cn } from "@/lib/utils";

/**
 * «Copiar mensaje»: el mensaje completo con su código, listo para pegárselo donde sea (dueño 2026-12-26: «necesito un botón para copiarle el
 * texto y mandárselo»). Sirve también a quien tiene cuenta. Junto va su código; tocarlo copia solo el código. Dice «Copiado» ahí mismo.
 */
export function CopyInvite({ game, name, code, className }: { game: GameKey; name: string; code: string; className?: string }) {
  const [copied, setCopied] = useState<"" | "message" | "code" | "failed">("");
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(""), 2500);
    return () => window.clearTimeout(timer);
  }, [copied]);
  const text = formatCode(code);
  const copy = (what: "message" | "code") =>
    void navigator.clipboard.writeText(what === "code" ? text : callMessage(game, name, code)).then(
      () => setCopied(what),
      () => setCopied("failed"),
    );
  return (
    <div className={cn("flex min-w-0 flex-wrap items-center gap-2", className)}>
      <StudioButton size="sm" title={`Copiar el mensaje con el código de @${name}`} onClick={() => copy("message")} className="flex-1 whitespace-nowrap">
        {copied === "message" ? <Check className="h-3.5 w-3.5 text-st-ok-ink" /> : <Copy className="h-3.5 w-3.5" />}
        {copied === "message" ? "Copiado: pégaselo" : "Copiar mensaje"}
      </StudioButton>
      <button
        type="button"
        title={`Copiar solo el código de @${name}`}
        onClick={() => copy("code")}
        className="h-8 shrink-0 select-text rounded-st-sm px-1.5 font-st-mono text-[13px] font-semibold text-st-ink hover:bg-st-hover"
      >
        {copied === "code" ? <span className="text-st-ok-ink">Copiado</span> : text}
      </button>
      <span role="status" className={cn("w-full text-xs text-st-warn-ink", copied !== "failed" && "sr-only")}>
        {copied === "failed" ? "El navegador no dejó copiar: selecciona el código y cópialo." : copied ? "Copiado" : ""}
      </span>
    </div>
  );
}
