"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Download } from "lucide-react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { Button, PageBand, Segmented } from "@/components/oh";
import { ShopShell } from "@/components/shop/kit";
import { usePwaInstall } from "@/lib/pwa/installStore";
import type { InstallPlatform } from "@/lib/pwa/install";
import { AppIdentity } from "@/components/pwa/InstallSheet";
import { CopyLinkButton, InstallBenefits, InstallSteps, PhoneQr, guideTitle, stepsFor } from "@/components/pwa/InstallGuide";

type Tab = "iphone" | "android" | "computer";

const TAB_PLATFORM: Record<Tab, InstallPlatform> = { iphone: "ios-safari", android: "android", computer: "desktop-chromium" };

/**
 * /app — «Descarga la app» (dueño 2026-12-23): la página fija para instalar Ohara. Es el link que se comparte (en el
 * live, en redes: «oharatcg.com/app») y a donde llevan el menú y el perfil. Arriba, ESTE teléfono (un toque o sus pasos);
 * abajo, los pasos de iPhone, Android y computadora; en computadora, un QR para abrirla en el celular.
 */
export default function AppInstallPage() {
  const { tx } = useI18n();
  const init = usePwaInstall((s) => s.init);
  const ready = usePwaInstall((s) => s.ready);
  const device = usePwaInstall((s) => s.device);
  const canPrompt = usePwaInstall((s) => s.canPrompt);
  const standalone = usePwaInstall((s) => s.standalone);
  const installed = usePwaInstall((s) => s.installed);
  const promptInstall = usePwaInstall((s) => s.promptInstall);
  const [tab, setTab] = useState<Tab>("iphone");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    init();
  }, [init]);
  useEffect(() => {
    if (!device) return;
    setTab(device.ios ? "iphone" : device.platform === "android" || (device.platform === "in-app" && !device.ios) ? "android" : device.mobile ? "iphone" : "computer");
  }, [device]);

  const platform = device?.platform ?? "desktop-other";
  const desktop = device ? !device.mobile : false;

  let here: React.ReactNode = null;
  if (!ready) {
    here = <div className="h-24 animate-pulse rounded-oh-card bg-oh-muted" />;
  } else if (standalone) {
    here = (
      <p className="flex items-center gap-2 text-[15px] font-semibold text-oh-heading">
        <CheckCircle2 className="h-5 w-5 shrink-0 text-oh-gold-ink" aria-hidden />
        {tx("Ya estás usando Ohara como app.", "You're already using Ohara as an app.")}
      </p>
    );
  } else if (canPrompt) {
    here = (
      <div className="flex flex-col gap-3">
        <p className="text-[15px] text-oh-ink">{tx("Tu navegador la instala en un toque.", "Your browser installs it in one tap.")}</p>
        <Button
          size="lg"
          className="self-start"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await promptInstall();
            setBusy(false);
          }}
        >
          <Download className="h-5 w-5" aria-hidden />
          {tx("Instalar Ohara", "Install Ohara")}
        </Button>
      </div>
    );
  } else if (platform === "desktop-other") {
    here = (
      <p className="text-[15px] text-oh-ink">
        {tx("Este navegador no instala apps. Ábrela en Chrome o Edge, o instálala en tu celular con el código de abajo.", "This browser can't install apps. Open it in Chrome or Edge, or install it on your phone with the code below.")}
      </p>
    );
  } else {
    here = (
      <div className="flex flex-col gap-3">
        {installed ? (
          <p className="flex items-start gap-2 text-[15px] text-oh-ink">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-oh-gold-ink" aria-hidden />
            {tx("Ya la instalaste aquí: búscala como «Ohara TCG». Si la borraste, estos son los pasos:", "You already installed it here: look for “Ohara TCG”. If you deleted it, these are the steps:")}
          </p>
        ) : null}
        <h3 className="text-[15px] font-bold text-oh-heading">{guideTitle(platform, device, false, tx)}</h3>
        <InstallSteps steps={stepsFor(platform, device, tx)} />
        {platform === "in-app" ? <CopyLinkButton className="self-start" /> : null}
      </div>
    );
  }

  return (
    <ShopShell>
      <PageBand
        title={tx("Ohara en tu celular", "Ohara on your phone")}
        description={tx(
          "Instálala como app en un minuto: gratis, sin tienda de apps y siempre en su versión más nueva.",
          "Install it as an app in a minute: free, no app store and always up to date.",
        )}
      />
      <main className="mx-auto flex max-w-3xl flex-col gap-6 px-4 pb-24 pt-4 md:gap-8 md:px-8 md:pt-6">
        <section className="flex flex-col gap-5 rounded-oh-card border border-oh-border bg-oh-surface p-5 shadow-oh-card md:p-6">
          <AppIdentity />
          <InstallBenefits />
          <div className="h-px bg-oh-border" />
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold uppercase tracking-[0.12em] text-oh-subtle">
              {desktop ? tx("En esta computadora", "On this computer") : tx("En este teléfono", "On this phone")}
            </span>
            {here}
          </div>
        </section>

        {desktop ? <PhoneQr size={148} /> : null}

        <section className="flex flex-col gap-4 rounded-oh-card border border-oh-border bg-oh-surface p-5 shadow-oh-card md:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-oh-heading">{tx("Paso a paso", "Step by step")}</h2>
            <Segmented<Tab>
              ariaLabel={tx("Dispositivo", "Device")}
              value={tab}
              onChange={setTab}
              size="sm"
              options={[
                { value: "iphone", label: "iPhone / iPad" },
                { value: "android", label: "Android" },
                { value: "computer", label: tx("Computadora", "Computer") },
              ]}
            />
          </div>
          <InstallSteps steps={stepsFor(TAB_PLATFORM[tab], tab === "android" && device?.platform !== "android" ? fallbackDevice : device, tx)} />
          {tab === "iphone" ? (
            <p className="text-[13px] text-oh-subtle">
              {tx("En iPhone se instala desde Safari (o Chrome con iOS 16.4 o más nuevo). Dentro de Instagram o TikTok no se puede: primero ábrela en Safari.", "On iPhone you install it from Safari (or Chrome on iOS 16.4+). It can't be done inside Instagram or TikTok: open it in Safari first.")}
            </p>
          ) : tab === "computer" ? (
            <p className="text-[13px] text-oh-subtle">
              {tx("En Mac con Safari: Archivo → Agregar al Dock. Firefox no instala apps.", "On Mac with Safari: File → Add to Dock. Firefox can't install apps.")}
            </p>
          ) : null}
        </section>

        <section className="flex flex-col gap-3 px-1">
          <h2 className="text-lg font-bold text-oh-heading">{tx("Preguntas", "Questions")}</h2>
          <Faq q={tx("¿Cuesta o pide datos?", "Does it cost anything or ask for data?")} a={tx("No. Es la misma página de Ohara, guardada como app: tu cuenta y tus carpetas son las mismas.", "No. It's the same Ohara site saved as an app: your account and folders are the same.")} />
          <Faq q={tx("¿Ocupa espacio?", "Does it take space?")} a={tx("Casi nada: solo guarda las imágenes que ya viste para que carguen más rápido.", "Barely: it only keeps the images you've already seen so they load faster.")} />
          <Faq q={tx("¿Se actualiza?", "Does it update?")} a={tx("Sola. Cada vez que la abres tienes la versión más nueva.", "On its own. Every time you open it you get the newest version.")} />
          <Faq q={tx("¿Cómo la quito?", "How do I remove it?")} a={tx("Mantén presionado el ícono y elige «Eliminar app» (iPhone) o «Desinstalar» (Android).", "Press and hold the icon and choose “Remove App” (iPhone) or “Uninstall” (Android).")} />
        </section>
      </main>
    </ShopShell>
  );
}

const fallbackDevice = { platform: "android" as const, mobile: true, ios: false, androidBrowser: "chrome" as const, inApp: null };

function Faq({ q, a }: { q: string; a: string }) {
  return (
    <details className="group rounded-oh-card border border-oh-border bg-oh-surface px-4 py-3 [&_summary::-webkit-details-marker]:hidden">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-[15px] font-semibold text-oh-heading">
        {q}
        <span aria-hidden className="text-oh-subtle transition-transform group-open:rotate-45">+</span>
      </summary>
      <p className="pt-2 text-sm leading-relaxed text-oh-subtle">{a}</p>
    </details>
  );
}
