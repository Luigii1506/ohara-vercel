"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { Check, Download, Gamepad2, Link2, Smartphone, UserRound, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/components/i18n/I18nProvider";
import { Button, DisplayTitle } from "@/components/oh/primitives";
import { SheetCap } from "@/components/oh/PageSheet";
import { LINK_BONUS } from "@/lib/berries/rules";
import { detectDevice } from "@/lib/pwa/install";
import { PALMSTREET_APP_URL, PALMSTREET_SHOP_URL } from "@/lib/start/palmstreet";
import type { StartInitial } from "@/lib/start/types";
import { GoogleGlyph, openGoogleSignIn } from "@/components/start/google";
import { InviteCode, LinkButton } from "@/components/start/parts";
import { useStart } from "@/components/start/useStart";
import LinkGuide from "@/components/start/LinkGuide";
import DownloadQr from "@/components/start/DownloadQr";

/**
 * «Juega con Ohara» (dueño 2026-12-31): lo primero de /card-list, en lugar del título «Cartas». Le dice a la gente nueva qué
 * hacer, en 4 pasos con su botón: crea tu cuenta (Google) → baja Palmstreet (con el código de Ohara) → vincula → juega. Lo
 * que ya hizo sale como completo y el siguiente, en dorado. Se va con el scroll nativo (y desvaneciéndose: `oh-start-leave`);
 * al buscar o filtrar, CardListClient baja la lista hasta pasarlo, así que se va de la misma manera. Nunca animar su alto.
 */

/** Tocó «Descargar» en este navegador: el siguiente paso pasa a ser vincular (no sabemos si de verdad la instaló). */
const DOWNLOADED_KEY = "ohara-start-app";

type StepKey = "account" | "app" | "link" | "play";
type Step = { key: StepKey; icon: LucideIcon; short: string; title: string; text: string; done: boolean; doneText?: string };

export default function StartBanner({ initial, onDialog }: { initial: StartInitial; onDialog?: (open: boolean) => void }) {
  const { tx } = useI18n();
  const [dialog, setDialogState] = useState<"link" | "qr" | null>(null);
  const setDialog = (next: "link" | "qr" | null) => {
    setDialogState(next);
    onDialog?.(next !== null);
  };
  const start = useStart(initial, dialog === "link");
  const [gotApp, setGotApp] = useState(false);
  const [picked, setPicked] = useState<StepKey | null>(null);
  const { account, name, link } = start;
  const linked = link?.linked ?? null;
  const pending = link?.pending ?? null;

  const steps: Step[] = [
    {
      key: "account",
      icon: UserRound,
      short: tx("Cuenta", "Account"),
      title: tx("Crea tu cuenta", "Create your account"),
      text: tx("Gratis, con tu Google.", "Free, with Google."),
      done: account,
      doneText: name || undefined,
    },
    {
      key: "app",
      icon: Smartphone,
      short: "Palmstreet",
      title: tx("Baja Palmstreet", "Get Palmstreet"),
      text: tx("Ahí son nuestros lives.", "That’s where we go live."),
      done: Boolean(linked || pending),
      doneText: tx("Ya la tienes", "You have it"),
    },
    {
      key: "link",
      icon: Link2,
      short: tx("Vincula", "Link"),
      title: tx("Vincula tu cuenta", "Link your account"),
      text: pending ? tx("Ya tienes tu código.", "You have your code.") : tx(`Y gana +${LINK_BONUS} Berries.`, `Earn +${LINK_BONUS} Berries.`),
      done: Boolean(linked),
      doneText: linked ? `@${linked.username}` : undefined,
    },
    {
      key: "play",
      icon: Gamepad2,
      short: tx("Juega", "Play"),
      title: tx("Juega", "Play"),
      text: tx("Cada sobre te da una ficha.", "Every pack gives you a token."),
      done: false,
    },
  ];
  for (const step of steps) if (step.done) step.text = tx("Completo", "Done");
  const ready = Boolean(linked);
  const current: StepKey = !account ? "account" : ready ? "play" : pending || gotApp ? "link" : "app";
  // Avanzó un paso: en celular se abre el que sigue.
  useEffect(() => setPicked(null), [current]);
  useEffect(() => {
    try {
      if (window.localStorage.getItem(DOWNLOADED_KEY)) setGotApp(true);
    } catch {
      /* sin almacenamiento */
    }
  }, []);
  const shown = steps.find((step) => step.key === (picked ?? current))!;
  const doneCount = steps.filter((step) => step.done).length;

  const actions: Actions = {
    pending: Boolean(pending),
    onDownload: (event) => {
      setGotApp(true);
      try {
        window.localStorage.setItem(DOWNLOADED_KEY, "1");
      } catch {
        /* sin almacenamiento: solo esta visita */
      }
      const device = detectDevice(navigator.userAgent, navigator.maxTouchPoints > 1);
      if (!device.mobile) {
        event.preventDefault();
        setDialog("qr");
      } else if (/Android/i.test(navigator.userAgent)) {
        // Android sí guarda el referido al instalar: directo a la Play Store. iPhone no: abre la página de Ohara, con su código.
        (event.currentTarget as HTMLAnchorElement).href = PALMSTREET_APP_URL;
      }
    },
    onLink: () => setDialog("link"),
  };

  return (
    <section aria-label={tx("Cómo jugar con Ohara", "How to play with Ohara")} className="relative border-t border-white/10 bg-oh-bar text-oh-on-bar">
      <div aria-hidden className="oh-start-rays pointer-events-none absolute inset-0" />
      <div className="oh-start-leave relative px-4 pb-9 md:px-8 md:pb-12">
        {/* Ohara chan se asoma por detrás de la tarjeta. */}
        <div className="relative flex h-[84px] items-center md:h-[116px]">
          <div className="oh-rise flex min-w-0 flex-col gap-0.5 pr-[116px] md:gap-1.5 md:pr-[190px]">
            <DisplayTitle as="h2" className="-my-1 truncate py-1 text-[26px] text-oh-on-bar md:text-[40px]">
              {ready ? (name ? tx(`¡Todo listo, ${name}!`, `All set, ${name}!`) : tx("¡Todo listo!", "All set!")) : tx("Juega con Ohara", "Play with Ohara")}
            </DisplayTitle>
            <p className="block truncate text-[14px] text-oh-bar-subtle md:text-base">
              {ready
                ? tx("Ya puedes entrar a los juegos.", "You can join the games now.")
                : doneCount
                  ? tx(`Ya llevas ${doneCount} de 4 pasos.`, `${doneCount} of 4 steps done.`)
                  : tx("Son 4 pasos y es gratis.", "4 steps, and it’s free.")}
            </p>
          </div>
          <span className="oh-start-pop pointer-events-none absolute right-1 top-1.5 w-[102px] md:right-6 md:top-2 md:w-[146px]" aria-hidden>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/assets/images/start/ohara-brinca.webp" alt="" width={440} height={586} className="oh-start-bob h-auto w-full" />
          </span>
        </div>

        <div className="oh-rise relative rounded-oh-modal bg-oh-surface text-oh-ink shadow-[0_18px_40px_-22px_rgb(0_0_0/0.7)]" style={{ "--i": 1 } as CSSProperties}>
          {/* Escritorio: los 4 pasos a la vez. */}
          <ol className="hidden xl:grid xl:grid-cols-4">
            {steps.map((step, index) => (
              <li
                key={step.key}
                aria-current={step.key === current ? "step" : undefined}
                className={cn("relative flex flex-col gap-3.5 p-5", index > 0 && "border-l border-oh-border")}
              >
                <div className="flex items-center gap-3">
                  <Seal step={step} index={index} current={step.key === current} />
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate text-[17px] font-bold leading-tight text-oh-heading">{step.title}</span>
                    <span className="truncate text-[14px] text-oh-subtle">{step.text}</span>
                  </div>
                </div>
                <StepAction step={step} current={step.key === current} actions={actions} />
              </li>
            ))}
          </ol>

          {/* Celular y tablet: los 4 a la vista y el que toca, abierto. Tocar otro lo enseña. */}
          <div className="flex flex-col gap-3 p-3.5 pt-4 xl:hidden">
            <div className="grid grid-cols-4" role="tablist" aria-label={tx("Pasos", "Steps")}>
              {steps.map((step, index) => {
                const open = step.key === shown.key;
                return (
                  <button
                    key={step.key}
                    type="button"
                    role="tab"
                    aria-selected={open}
                    onClick={() => setPicked(step.key)}
                    className="relative flex flex-col items-center gap-1.5 rounded-oh-control pb-1 outline-none focus-visible:ring-2 focus-visible:ring-oh-gold"
                  >
                    {index > 0 ? (
                      <span
                        aria-hidden
                        className={cn("absolute right-[calc(50%+25px)] top-[19px] h-[3px] w-[calc(100%-50px)] -translate-y-1/2 rounded-full", steps[index - 1].done ? "bg-oh-gold" : "bg-oh-border")}
                      />
                    ) : null}
                    <Seal step={step} index={index} current={step.key === current} small />
                    <span className={cn("max-w-full truncate text-[12.5px] leading-tight", open ? "font-bold text-oh-heading" : "font-medium text-oh-subtle")}>{step.short}</span>
                  </button>
                );
              })}
            </div>
            <div key={shown.key} role="tabpanel" className="oh-fade flex flex-col gap-2.5 rounded-oh-card bg-oh-muted p-3 md:flex-row md:items-center md:justify-between md:pl-4">
              <p className="block truncate text-[14px] text-oh-subtle">
                <strong className="font-bold text-oh-heading">{shown.title}.</strong> {shown.text}
              </p>
              <div className="md:w-[320px] md:shrink-0">
                <StepAction step={shown} current={shown.key === current} actions={actions} />
              </div>
            </div>
          </div>
        </div>
      </div>
      <SheetCap />

      <LinkGuide open={dialog === "link"} onOpenChange={(open) => setDialog(open ? "link" : null)} start={start} />
      <DownloadQr open={dialog === "qr"} onOpenChange={(open) => setDialog(open ? "qr" : null)} />
    </section>
  );
}

/** El sello de cada paso: número → (en curso) con anillo dorado → palomita dorada que se dibuja. */
function Seal({ step, index, current, small }: { step: Step; index: number; current: boolean; small?: boolean }) {
  const { tx } = useI18n();
  return (
    <span
      className={cn(
        "relative flex shrink-0 items-center justify-center rounded-full font-oh-display font-bold tabular-nums",
        small ? "h-[38px] w-[38px] text-[16px] ring-4 ring-oh-surface" : "h-12 w-12 text-[20px]",
        step.done ? "bg-oh-gold text-oh-on-gold" : current ? "bg-oh-primary text-oh-on-primary" : "bg-oh-muted text-oh-subtle",
        current && !step.done && "oh-start-now",
      )}
    >
      {step.done ? (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" className={small ? "h-5 w-5" : "h-6 w-6"} role="img" aria-label={tx("Completo", "Done")}>
          <path d="M5 12.5l4.6 4.6L19 7.6" pathLength={1} className="oh-start-check" />
        </svg>
      ) : (
        index + 1
      )}
    </span>
  );
}

type Actions = { pending: boolean; onDownload: (event: React.MouseEvent) => void; onLink: () => void };

/** El botón de cada paso. Completo = renglón tranquilo con lo que ya tiene. El que toca va en dorado. */
function StepAction({ step, current, actions }: { step: Step; current: boolean; actions: Actions }) {
  const { tx } = useI18n();
  const variant = current ? "gold" : "secondary";
  if (step.done) {
    return (
      <p className="flex h-11 min-w-0 items-center gap-2 rounded-oh-control bg-oh-ok-soft px-3.5 text-[14px] font-semibold text-oh-ok">
        <Check className="h-4 w-4 shrink-0" strokeWidth={2.6} aria-hidden />
        <span className="truncate">{step.doneText ?? tx("Completo", "Done")}</span>
      </p>
    );
  }
  switch (step.key) {
    case "account":
      return (
        <Button variant={variant} block onClick={() => openGoogleSignIn()}>
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white">
            <GoogleGlyph className="h-4 w-4" />
          </span>
          {tx("Entrar con Google", "Sign in with Google")}
        </Button>
      );
    case "app":
      return (
        <div className="flex gap-2">
          <LinkButton href={PALMSTREET_SHOP_URL} external gold={current} className="flex-1" onClick={actions.onDownload}>
            <Download className="h-4 w-4 shrink-0" aria-hidden />
            {tx("Descargar", "Download")}
          </LinkButton>
          <InviteCode />
        </div>
      );
    case "link":
      return (
        <Button variant={variant} block onClick={actions.onLink}>
          <Link2 className="h-4 w-4" aria-hidden />
          {actions.pending ? tx("Ver mi código", "See my code") : tx("Vincular ahora", "Link now")}
        </Button>
      );
    case "play":
      return (
        <LinkButton href="/juegos" gold={current} className="w-full">
          <Gamepad2 className="h-[18px] w-[18px] shrink-0" aria-hidden />
          {tx("Ir a los juegos", "Go to the games")}
        </LinkButton>
      );
  }
}
