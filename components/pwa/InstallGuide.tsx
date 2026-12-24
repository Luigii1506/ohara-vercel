"use client";

import { useState } from "react";
import QRCode from "react-qr-code";
import {
  Check,
  Copy,
  Ellipsis,
  EllipsisVertical,
  ImageDown,
  Maximize2,
  Menu,
  MonitorDown,
  Share,
  Smartphone,
  SquarePlus,
  Zap,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { Button } from "@/components/oh";
import type { DeviceInfo, InstallPlatform } from "@/lib/pwa/install";
import { cn } from "@/lib/utils";

/**
 * Cómo se instala Ohara en ESTE teléfono/navegador (lo usan el aviso y la página /app). Cada navegador lo hace distinto:
 * Android/Chrome tiene botón «Instalar» (un toque); iPhone solo se agrega desde Compartir → «Agregar a inicio»; dentro de
 * Instagram/TikTok no se puede (hay que abrirla en el navegador). Nunca promete lo que la app no hace (sin modo sin
 * internet). Las notificaciones se ofrecen aparte, ya dentro de la app (components/push/PushHost.tsx).
 */

export const APP_PATH = "/app";

type Tx = (es: string, en: string) => string;
type Step = { icon?: LucideIcon; title: React.ReactNode; detail?: React.ReactNode };

/** Lo que hay que tocar, como se ve en pantalla. */
function Tap({ icon: Icon, children }: { icon?: LucideIcon; children?: React.ReactNode }) {
  return (
    <span className="mx-0.5 inline-flex translate-y-[-1px] items-center gap-1 rounded-oh-badge border border-oh-border-strong bg-oh-surface px-1.5 py-0.5 align-middle text-[13px] font-semibold text-oh-heading">
      {Icon ? <Icon className="h-3.5 w-3.5" aria-hidden /> : null}
      {children}
    </span>
  );
}

export function stepsFor(platform: InstallPlatform, device: DeviceInfo | null, tx: Tx): Step[] {
  switch (platform) {
    case "ios-safari":
      return [
        {
          icon: Share,
          title: (
            <>
              {tx("Toca", "Tap")} <Tap icon={Share}>{tx("Compartir", "Share")}</Tap>
            </>
          ),
          detail: tx(
            "En la barra de Safari: abajo en iPhone, arriba en iPad. ¿No lo ves? Toca ··· primero.",
            "In Safari's bar: bottom on iPhone, top on iPad. Don't see it? Tap ··· first.",
          ),
        },
        {
          icon: SquarePlus,
          title: (
            <>
              {tx("Elige", "Choose")} <Tap icon={SquarePlus}>{tx("Agregar a inicio", "Add to Home Screen")}</Tap>
            </>
          ),
          detail: tx("Si no aparece, desliza la lista hacia arriba.", "If it's not there, scroll the list up."),
        },
        {
          title: (
            <>
              {tx("Toca", "Tap")} <Tap>{tx("Agregar", "Add")}</Tap>
            </>
          ),
          detail: tx("Listo: Ohara queda en tu pantalla de inicio.", "Done: Ohara is on your home screen."),
        },
      ];
    case "ios-browser":
      return [
        {
          icon: Share,
          title: (
            <>
              {tx("Toca", "Tap")} <Tap icon={Share}>{tx("Compartir", "Share")}</Tap>
            </>
          ),
          detail: tx(
            "Junto a la dirección de la página o dentro del menú ···.",
            "Next to the page address or inside the ··· menu.",
          ),
        },
        {
          icon: SquarePlus,
          title: (
            <>
              {tx("Elige", "Choose")} <Tap icon={SquarePlus}>{tx("Agregar a inicio", "Add to Home Screen")}</Tap>
            </>
          ),
          detail: tx("¿No aparece? Abre esta página en Safari y sigue los mismos pasos.", "Not there? Open this page in Safari and follow the same steps."),
        },
        {
          title: (
            <>
              {tx("Toca", "Tap")} <Tap>{tx("Agregar", "Add")}</Tap>
            </>
          ),
        },
      ];
    case "in-app": {
      const browser = device?.ios ? "Safari" : "Chrome";
      return [
        {
          icon: Ellipsis,
          title: (
            <>
              {tx("Toca", "Tap")} <Tap icon={device?.ios ? Ellipsis : EllipsisVertical} /> {tx("arriba a la derecha", "at the top right")}
            </>
          ),
        },
        {
          title: (
            <>
              {tx("Elige", "Choose")} <Tap>{tx(`Abrir en ${browser}`, `Open in ${browser}`)}</Tap>
            </>
          ),
          detail: tx("También puede decir «Abrir en el navegador».", "It may also say “Open in browser”."),
        },
        { title: tx("Ahí te decimos cómo instalarla", "We'll show you how to install it there") },
      ];
    }
    case "android":
      if (device?.androidBrowser === "samsung") {
        return [
          {
            icon: Menu,
            title: (
              <>
                {tx("Toca", "Tap")} <Tap icon={Menu} /> {tx("abajo a la derecha", "at the bottom right")}
              </>
            ),
          },
          {
            title: (
              <>
                <Tap>{tx("Agregar página a", "Add page to")}</Tap> → <Tap>{tx("Pantalla de inicio", "Home screen")}</Tap>
              </>
            ),
          },
          {
            title: (
              <>
                {tx("Toca", "Tap")} <Tap>{tx("Agregar", "Add")}</Tap>
              </>
            ),
          },
        ];
      }
      return [
        {
          icon: EllipsisVertical,
          title: (
            <>
              {tx("Toca", "Tap")} <Tap icon={EllipsisVertical} /> {tx("arriba a la derecha", "at the top right")}
            </>
          ),
        },
        {
          icon: SquarePlus,
          title: (
            <>
              {tx("Elige", "Choose")} <Tap>{tx("Instalar app", "Install app")}</Tap>
            </>
          ),
          detail: tx("En algunos teléfonos dice «Agregar a la pantalla principal».", "On some phones it says “Add to Home screen”."),
        },
        {
          title: (
            <>
              {tx("Toca", "Tap")} <Tap>{tx("Instalar", "Install")}</Tap>
            </>
          ),
        },
      ];
    case "desktop-chromium":
      return [
        {
          icon: MonitorDown,
          title: (
            <>
              {tx("Toca", "Click")} <Tap icon={MonitorDown} /> {tx("al final de la barra de direcciones", "at the end of the address bar")}
            </>
          ),
          detail: tx(
            "O en el menú ⋮ → «Transmitir, guardar y compartir» → «Instalar página como app» (en Edge: «Aplicaciones»).",
            "Or in the ⋮ menu → “Cast, save and share” → “Install page as app” (in Edge: “Apps”).",
          ),
        },
        {
          title: (
            <>
              {tx("Toca", "Click")} <Tap>{tx("Instalar", "Install")}</Tap>
            </>
          ),
          detail: tx("Se abre en su propia ventana, como cualquier programa.", "It opens in its own window, like any program."),
        },
      ];
    case "desktop-safari":
      return [
        {
          title: (
            <>
              {tx("En el menú de arriba", "In the top menu")}: <Tap>{tx("Archivo", "File")}</Tap> → <Tap>{tx("Agregar al Dock", "Add to Dock")}</Tap>
            </>
          ),
          detail: tx("Necesita macOS Sonoma o más nuevo.", "Needs macOS Sonoma or newer."),
        },
        {
          title: (
            <>
              {tx("Toca", "Click")} <Tap>{tx("Agregar", "Add")}</Tap>
            </>
          ),
        },
      ];
    default:
      return [];
  }
}

export function InstallBenefits({ className }: { className?: string }) {
  const { tx } = useI18n();
  const items: { icon: LucideIcon; text: string }[] = [
    { icon: Smartphone, text: tx("Un toque desde tu pantalla de inicio", "One tap from your home screen") },
    { icon: Maximize2, text: tx("Pantalla completa, sin las barras del navegador", "Full screen, no browser bars") },
    { icon: ImageDown, text: tx("Más rápida: guarda las imágenes de las cartas", "Faster: card images are saved") },
    { icon: Zap, text: tx("Sin tienda de apps y casi sin ocupar espacio", "No app store, barely any space") },
  ];
  return (
    <ul className={cn("grid gap-2.5 sm:grid-cols-2", className)}>
      {items.map(({ icon: Icon, text }) => (
        <li key={text} className="flex items-center gap-2.5 text-sm text-oh-ink">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-oh-control bg-oh-gold-soft text-oh-gold-ink">
            <Icon className="h-4 w-4" aria-hidden />
          </span>
          {text}
        </li>
      ))}
    </ul>
  );
}

export function InstallSteps({ steps }: { steps: Step[] }) {
  return (
    <ol className="flex flex-col gap-3">
      {steps.map((step, i) => (
        <li key={i} className="flex gap-3">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-oh-primary text-[13px] font-bold text-oh-on-primary">
            {i + 1}
          </span>
          <span className="flex min-w-0 flex-col gap-0.5 pt-0.5">
            <span className="text-[15px] font-semibold leading-snug text-oh-heading">{step.title}</span>
            {step.detail ? <span className="text-[13px] leading-snug text-oh-subtle">{step.detail}</span> : null}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** «Copiar link» (para pegarlo en Safari/Chrome cuando se abrió dentro de Instagram/TikTok). */
export function CopyLinkButton({ className }: { className?: string }) {
  const { tx } = useI18n();
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="secondary"
      className={className}
      onClick={async () => {
        const url = `${window.location.origin}${APP_PATH}`;
        try {
          await navigator.clipboard.writeText(url);
        } catch {
          window.prompt(tx("Copia este link:", "Copy this link:"), url);
        }
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2500);
      }}
    >
      {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
      {copied ? tx("Link copiado", "Link copied") : tx("Copiar link", "Copy link")}
    </Button>
  );
}

/** QR para abrir /app en el celular (desde la computadora). */
export function PhoneQr({ size = 132, className }: { size?: number; className?: string }) {
  const { tx } = useI18n();
  const [url] = useState(() => (typeof window === "undefined" ? "" : `${window.location.origin}${APP_PATH}?from=qr`));
  if (!url) return null;
  return (
    <div className={cn("flex items-center gap-4 rounded-oh-card border border-oh-border bg-oh-surface p-3.5", className)}>
      <div className="shrink-0 rounded-oh-control bg-white p-2">
        <QRCode value={url} size={size} fgColor="#102642" bgColor="#FFFFFF" />
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <span className="text-[15px] font-semibold text-oh-heading">{tx("¿La quieres en tu celular?", "Want it on your phone?")}</span>
        <span className="text-[13px] leading-snug text-oh-subtle">
          {tx("Apunta la cámara a este código y sigue los pasos.", "Point your camera at this code and follow the steps.")}
        </span>
        <span className="font-oh-mono text-xs text-oh-faint">{url.replace(/^https?:\/\//, "").replace(/\?.*$/, "")}</span>
      </div>
    </div>
  );
}

/** Título del bloque según el caso. */
export function guideTitle(platform: InstallPlatform, device: DeviceInfo | null, canPrompt: boolean, tx: Tx) {
  if (platform === "in-app") {
    return device?.inApp
      ? tx(`Estás dentro de ${device.inApp}`, `You're inside ${device.inApp}`)
      : tx("Ábrela en tu navegador", "Open it in your browser");
  }
  if (canPrompt) return tx("Instálala en un toque", "Install it in one tap");
  if (platform === "desktop-other") return tx("Este navegador no instala apps", "This browser can't install apps");
  return tx("Así se instala", "How to install it");
}
