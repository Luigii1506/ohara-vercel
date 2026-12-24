"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { CheckCircle2, Download } from "lucide-react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { Button, ResponsiveModal } from "@/components/oh";
import { usePwaInstall } from "@/lib/pwa/installStore";
import {
  APP_PATH,
  CopyLinkButton,
  InstallBenefits,
  InstallSteps,
  PhoneQr,
  guideTitle,
  stepsFor,
} from "@/components/pwa/InstallGuide";

/** La ficha de la app (ícono + nombre), arriba del aviso y de /app. */
export function AppIdentity({ size = 56 }: { size?: number }) {
  return (
    <div className="flex items-center gap-3">
      <Image
        src="/icons/apple-touch-icon-180x180.png"
        alt=""
        width={size}
        height={size}
        className="shrink-0 rounded-[22%] shadow-oh-card"
        style={{ width: size, height: size }}
      />
      <div className="flex min-w-0 flex-col">
        <span className="text-[17px] font-bold text-oh-heading">Ohara TCG</span>
        <span className="font-oh-mono text-xs text-oh-subtle">oharatcg.com</span>
      </div>
    </div>
  );
}

/**
 * El aviso «Instala Ohara» (hoja en celular, diálogo en computadora). Sale solo cuando toca (PwaInstallHost) o desde
 * «Instalar la app» del menú / el perfil. Con botón del navegador = «Instalar» en un toque; si no, los pasos de ESE
 * teléfono.
 */
export default function InstallSheet() {
  const { tx } = useI18n();
  const pathname = usePathname() ?? "";
  const open = usePwaInstall((s) => s.open);
  const mode = usePwaInstall((s) => s.mode);
  const device = usePwaInstall((s) => s.device);
  const canPrompt = usePwaInstall((s) => s.canPrompt);
  const installed = usePwaInstall((s) => s.installed);
  const standalone = usePwaInstall((s) => s.standalone);
  const closeSheet = usePwaInstall((s) => s.closeSheet);
  const promptInstall = usePwaInstall((s) => s.promptInstall);
  const [showSteps, setShowSteps] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) setShowSteps(false);
  }, [open]);

  const platform = device?.platform ?? "desktop-other";
  const desktop = device ? !device.mobile : false;
  const steps = stepsFor(platform, device, tx);
  const alreadyHasIt = installed && !showSteps;

  const install = async () => {
    setBusy(true);
    const outcome = await promptInstall();
    setBusy(false);
    // Dijo que no en la ventana del navegador = «Ahora no».
    if (outcome === "dismissed") closeSheet();
  };

  let body: React.ReactNode;
  if (standalone) {
    body = (
      <p className="flex items-center gap-2 rounded-oh-card bg-oh-muted p-3.5 text-[15px] font-semibold text-oh-heading">
        <CheckCircle2 className="h-5 w-5 shrink-0 text-oh-gold-ink" aria-hidden />
        {tx("Ya estás usando Ohara como app.", "You're already using Ohara as an app.")}
      </p>
    );
  } else if (alreadyHasIt && !canPrompt) {
    body = (
      <div className="flex flex-col gap-3">
        <p className="flex items-start gap-2 rounded-oh-card bg-oh-muted p-3.5 text-[15px] text-oh-ink">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-oh-gold-ink" aria-hidden />
          <span>
            {desktop
              ? tx("Ya la instalaste en esta computadora: búscala como «Ohara TCG» en tus apps.", "You already installed it on this computer: look for “Ohara TCG” in your apps.")
              : tx("Ya la instalaste: búscala como «Ohara TCG» en tu pantalla de inicio.", "You already installed it: look for “Ohara TCG” on your home screen.")}
          </span>
        </p>
        <button type="button" onClick={() => setShowSteps(true)} className="self-start text-sm font-semibold text-oh-gold-ink underline underline-offset-4">
          {tx("¿No la encuentras? Instálala otra vez", "Can't find it? Install it again")}
        </button>
        {desktop ? <PhoneQr /> : null}
      </div>
    );
  } else {
    body = (
      <div className="flex flex-col gap-5">
        <InstallBenefits />
        {canPrompt ? null : platform === "desktop-other" ? (
          <p className="text-[15px] text-oh-ink">
            {tx("Ábrela en Chrome o Edge para instalarla en tu computadora, o instálala en tu celular:", "Open it in Chrome or Edge to install it on your computer, or install it on your phone:")}
          </p>
        ) : (
          <section className="flex flex-col gap-3">
            <h3 className="text-[15px] font-bold text-oh-heading">{guideTitle(platform, device, canPrompt, tx)}</h3>
            <InstallSteps steps={steps} />
            {platform === "in-app" ? <CopyLinkButton className="self-start" /> : null}
          </section>
        )}
        {desktop ? <PhoneQr /> : null}
        {pathname !== APP_PATH ? (
          <Link href={APP_PATH} onClick={closeSheet} className="self-start text-sm font-semibold text-oh-gold-ink underline underline-offset-4">
            {tx("Ver la guía completa (iPhone, Android y computadora)", "See the full guide (iPhone, Android and computer)")}
          </Link>
        ) : null}
      </div>
    );
  }

  const footer =
    !standalone && canPrompt ? (
      <div className="flex gap-2">
        {mode === "auto" ? (
          <Button variant="ghost" onClick={closeSheet} className="flex-1">
            {tx("Ahora no", "Not now")}
          </Button>
        ) : null}
        <Button onClick={install} disabled={busy} className="flex-[2]" size="lg">
          <Download className="h-5 w-5" aria-hidden />
          {tx("Instalar", "Install")}
        </Button>
      </div>
    ) : (
      <Button variant={mode === "auto" ? "ghost" : "secondary"} block onClick={closeSheet}>
        {mode === "auto" && !installed ? tx("Ahora no", "Not now") : tx("Entendido", "Got it")}
      </Button>
    );

  return (
    <ResponsiveModal
      open={open}
      onOpenChange={(next) => (next ? undefined : closeSheet())}
      title={tx("Instala Ohara", "Install Ohara")}
      footer={footer}
      size="sm"
    >
      <div className="flex flex-col gap-5">
        <AppIdentity size={48} />
        {body}
      </div>
    </ResponsiveModal>
  );
}
