"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { CheckCircle2, X } from "lucide-react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { shouldAutoPrompt } from "@/lib/pwa/install";
import { readInstallMemory, usePwaInstall, writeInstallMemory } from "@/lib/pwa/installStore";
import InstallSheet from "@/components/pwa/InstallSheet";
import { usePush } from "@/lib/push/pushStore";

const SESSION_KEY = "ohara-pwa-session";
const SHOWN_KEY = "ohara-pwa-shown";
/** Una invitación por visita: si ya salió «¿Te avisamos?» (PushHost), el aviso de instalar espera a otra visita. */
const PUSH_SHOWN_KEY = "ohara-push-shown";
const CHECK_EVERY_MS = 3000;

/** Hay otra ventana abierta (anuncio, login, hoja «Más», carrito…): el aviso espera. */
const otherDialogOpen = () => Boolean(document.querySelector('[role="dialog"], [role="alertdialog"]'));

/**
 * Va una vez en la web pública (ClientLayout). Lleva la cuenta de la visita (sesiones, páginas, tiempo con la pestaña a
 * la vista) y abre el aviso SOLO cuando `shouldAutoPrompt` dice. Pinta el aviso y el «¡Listo!» al instalar.
 */
export default function PwaInstallHost() {
  const { tx } = useI18n();
  const pathname = usePathname() ?? "";
  const init = usePwaInstall((s) => s.init);
  const open = usePwaInstall((s) => s.open);
  const justInstalled = usePwaInstall((s) => s.justInstalled);
  const clearJustInstalled = usePwaInstall((s) => s.clearJustInstalled);
  // Acaba de instalarla (Android / computadora): el momento justo para ofrecer las notificaciones.
  const pushReady = usePush((s) => s.support === "ready" && !s.subscribed);
  const enablePush = usePush((s) => s.enable);
  const pages = useRef(0);
  const activeMs = useRef(0);
  const pathRef = useRef(pathname);
  pathRef.current = pathname;

  useEffect(() => {
    init();
    try {
      if (!window.sessionStorage.getItem(SESSION_KEY)) {
        window.sessionStorage.setItem(SESSION_KEY, "1");
        writeInstallMemory({ sessions: readInstallMemory().sessions + 1 });
      }
    } catch {
      /* modo privado sin almacenamiento: el aviso solo sale desde el menú */
    }
  }, [init]);

  useEffect(() => {
    pages.current += 1;
  }, [pathname]);

  // Abrirlo a mano también cuenta como «ya lo vio en esta sesión».
  useEffect(() => {
    if (!open) return;
    try {
      window.sessionStorage.setItem(SHOWN_KEY, "1");
    } catch {
      /* nada */
    }
  }, [open]);

  useEffect(() => {
    let stopped = false;
    let lastTick = Date.now();
    const tick = window.setInterval(() => {
      const now = Date.now();
      if (document.visibilityState === "visible") activeMs.current += Math.min(now - lastTick, 2000);
      lastTick = now;
    }, 1000);
    const check = window.setInterval(() => {
      if (stopped) return;
      const state = usePwaInstall.getState();
      if (!state.ready || !state.device || state.open) return;
      let shown = false;
      try {
        shown = window.sessionStorage.getItem(SHOWN_KEY) === "1" || window.sessionStorage.getItem(PUSH_SHOWN_KEY) === "1";
      } catch {
        shown = true;
      }
      const decision = shouldAutoPrompt({
        memory: readInstallMemory(),
        device: state.device,
        standalone: state.standalone,
        pathname: pathRef.current,
        activeMs: activeMs.current,
        pagesThisSession: pages.current,
        shownThisSession: shown,
        canPrompt: state.canPrompt,
        now: Date.now(),
      });
      if (!decision.show) {
        if (!decision.retry) {
          stopped = true;
          window.clearInterval(check);
        }
        return;
      }
      if (otherDialogOpen() || document.visibilityState !== "visible") return;
      stopped = true;
      window.clearInterval(check);
      state.openSheet("auto");
    }, CHECK_EVERY_MS);
    return () => {
      window.clearInterval(tick);
      window.clearInterval(check);
    };
  }, []);

  useEffect(() => {
    if (!justInstalled) return;
    const t = window.setTimeout(clearJustInstalled, 7000);
    return () => window.clearTimeout(t);
  }, [justInstalled, clearJustInstalled]);

  return (
    <>
      <InstallSheet />
      {justInstalled ? (
        <div
          role="status"
          className="oh-rise fixed inset-x-4 bottom-[calc(var(--oh-tabbar-h,0px)+16px)] z-[60] mx-auto flex max-w-md items-center gap-3 rounded-oh-card border border-oh-border bg-oh-raised p-3.5 font-oh-sans text-oh-ink shadow-oh-pop md:bottom-6"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0 text-oh-gold-ink" aria-hidden />
          <span className="min-w-0 flex-1 text-[15px] font-semibold">
            {tx("¡Listo! Ohara ya está en tu pantalla de inicio.", "Done! Ohara is on your home screen.")}
          </span>
          {pushReady ? (
            <button
              type="button"
              onClick={() => {
                void enablePush().then((ok) => {
                  if (ok) clearJustInstalled();
                });
              }}
              className="oh-press shrink-0 rounded-oh-control bg-oh-primary px-3 py-1.5 text-sm font-semibold text-oh-on-primary"
            >
              {tx("Activar avisos", "Get alerts")}
            </button>
          ) : null}
          <button type="button" onClick={clearJustInstalled} aria-label={tx("Cerrar", "Close")} className="oh-press rounded-oh-control p-1.5 text-oh-subtle hover:bg-oh-muted">
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
      ) : null}
    </>
  );
}
