"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useI18n } from "@/components/i18n/I18nProvider";
import { useUser } from "@/app/context/UserContext";
import { Button, ResponsiveModal } from "@/components/oh";
import { AppIdentity } from "@/components/pwa/InstallSheet";
import { PushBenefits, PushSettings } from "@/components/push/PushSettings";
import { usePush } from "@/lib/push/pushStore";
import { DEFAULT_PUSH_SETTINGS, parsePromptMemory, shouldOfferPush, type PushPromptMemory, type PushSettings as PushSettingsConfig } from "@/lib/push/rules";
import { isQuietPath } from "@/lib/pwa/install";
import { readInstallMemory } from "@/lib/pwa/installStore";

const MEMORY_KEY = "ohara-push-prompt";
const SHOWN_KEY = "ohara-push-shown";
/** Una invitación por visita: si ya salió la de instalar, esta espera a otra visita (y al revés, en PwaInstallHost). */
const INSTALL_SHOWN_KEY = "ohara-pwa-shown";
const CHECK_EVERY_MS = 1000;

const otherDialogOpen = () => Boolean(document.querySelector('[role="dialog"], [role="alertdialog"]'));

function readMemory(): PushPromptMemory {
  try {
    return parsePromptMemory(window.localStorage.getItem(MEMORY_KEY));
  } catch {
    return parsePromptMemory(null);
  }
}
function writeMemory(patch: Partial<PushPromptMemory>) {
  try {
    window.localStorage.setItem(MEMORY_KEY, JSON.stringify({ ...readMemory(), ...patch }));
  } catch {
    /* modo privado */
  }
}

/**
 * Va una vez en la web pública (ClientLayout, junto a PwaInstallHost). Revisa si este teléfono ya tiene las
 * notificaciones, las vuelve a guardar al cambiar de cuenta (así las Berries le llegan a la cuenta correcta) y ofrece
 * activarlas cuando `shouldOfferPush` dice (dueño 2026-12-24: «un botón para aceptar notificaciones al entrar»; dónde y
 * cuándo se elige en Studio → Notificaciones → Automáticas).
 */
export default function PushHost() {
  const { tx } = useI18n();
  const pathname = usePathname() ?? "";
  const { userId, loading } = useUser();
  const init = usePush((s) => s.init);
  const sync = usePush((s) => s.sync);
  const support = usePush((s) => s.support);
  const subscribed = usePush((s) => s.subscribed);
  const open = usePush((s) => s.promptOpen);
  const mode = usePush((s) => s.promptMode);
  const closePrompt = usePush((s) => s.closePrompt);
  const activeMs = useRef(0);
  const pathRef = useRef(pathname);
  pathRef.current = pathname;
  const signedInRef = useRef(false);
  signedInRef.current = !loading && Boolean(userId);
  // Ajustes del aviso (Studio → Notificaciones → Automáticas). Solo se piden a quien todavía se le puede ofrecer.
  const promptRef = useRef<PushSettingsConfig["prompt"] | null | "loading">(null);

  useEffect(() => {
    void init();
  }, [init]);

  // Cuenta nueva (o sin sesión) = se vuelve a guardar el teléfono con ella.
  useEffect(() => {
    if (loading || support !== "ready") return;
    void sync(userId ? `u${userId}` : "anon");
  }, [loading, support, userId, sync]);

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
      const state = usePush.getState();
      if (state.support === "loading" || state.promptOpen) return;
      let shown = false;
      try {
        shown = window.sessionStorage.getItem(SHOWN_KEY) === "1" || window.sessionStorage.getItem(INSTALL_SHOWN_KEY) === "1";
      } catch {
        shown = true;
      }
      if (state.support === "ready" && Notification.permission === "default" && !state.subscribed) {
        if (promptRef.current === null) {
          promptRef.current = "loading";
          fetch("/api/push/config")
            .then((res) => (res.ok ? res.json() : null))
            .then((data) => {
              promptRef.current = data?.prompt ?? DEFAULT_PUSH_SETTINGS.prompt;
            })
            .catch(() => {
              promptRef.current = DEFAULT_PUSH_SETTINGS.prompt;
            });
        }
        if (promptRef.current === "loading" || promptRef.current === null) return;
      }
      const prompt = promptRef.current && promptRef.current !== "loading" ? promptRef.current : undefined;
      const decision = shouldOfferPush({
        prompt,
        memory: readMemory(),
        standalone: state.standalone,
        permission: state.support === "ready" ? Notification.permission : state.support === "denied" ? "denied" : "unsupported",
        subscribed: state.subscribed,
        quietPath: isQuietPath(pathRef.current),
        shownThisSession: shown,
        returning: readInstallMemory().sessions >= 2,
        signedIn: signedInRef.current,
        activeMs: activeMs.current,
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
      try {
        window.sessionStorage.setItem(SHOWN_KEY, "1");
      } catch {
        /* nada */
      }
      writeMemory({ lastShownAt: Date.now() });
      state.openPrompt("auto");
    }, CHECK_EVERY_MS);
    return () => {
      window.clearInterval(tick);
      window.clearInterval(check);
    };
  }, []);

  const close = () => {
    // Solo cuenta como «Ahora no» el aviso que salió solo y no las activó.
    if (open && mode === "auto" && !usePush.getState().subscribed) {
      const memory = readMemory();
      writeMemory({ dismissals: memory.dismissals + 1, lastDismissAt: Date.now() });
    }
    closePrompt();
  };

  const offering = mode === "auto" && !subscribed && support === "ready";
  const enable = usePush((s) => s.enable);
  const busy = usePush((s) => s.busy);

  return (
    <ResponsiveModal
      open={open}
      onOpenChange={(next) => (next ? undefined : close())}
      title={offering ? tx("¿Te avisamos?", "Want us to let you know?") : tx("Notificaciones", "Notifications")}
      size="sm"
      footer={
        offering ? (
          <div className="flex gap-2">
            <Button variant="ghost" onClick={close} className="flex-1">
              {tx("Ahora no", "Not now")}
            </Button>
            <Button onClick={() => void enable()} disabled={busy} className="flex-[2]" size="lg">
              {tx("Sí, avísame", "Yes, notify me")}
            </Button>
          </div>
        ) : (
          <Button variant="secondary" block onClick={close}>
            {subscribed ? tx("Listo", "Done") : tx("Cerrar", "Close")}
          </Button>
        )
      }
    >
      <div className="flex flex-col gap-5">
        <AppIdentity size={48} />
        {offering ? (
          <>
            <PushBenefits />
            <p className="text-xs text-oh-subtle">
              {tx("Las apagas cuando quieras en tu perfil o en el menú.", "Turn them off anytime in your profile or the menu.")}
            </p>
          </>
        ) : (
          <PushSettings />
        )}
      </div>
    </ResponsiveModal>
  );
}
