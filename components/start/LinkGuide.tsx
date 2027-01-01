"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Copy, MessageCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/components/i18n/I18nProvider";
import { Button, DisplayTitle } from "@/components/oh/primitives";
import { ResponsiveModal } from "@/components/oh/overlays";
import { PENDING_REWARDS_KEY } from "@/components/oh/shell/PendingRewards";
import { Party, post, type Celebration } from "@/components/profile/kit";
import { LINK_BONUS } from "@/lib/berries/rules";
import { PALMSTREET_APP_URL } from "@/lib/start/palmstreet";
import { GoogleGlyph, openGoogleSignIn } from "@/components/start/google";
import { LinkButton } from "@/components/start/parts";
import { useCopy } from "@/components/start/useCopy";
import type { StartState } from "@/components/start/useStart";

/**
 * «Vincula tu Palmstreet» desde el banner (dueño 2026-12-31: «un modal hermoso con las instrucciones, muy claras»). Los 3
 * pasos a la vista y cada uno se hace ahí mismo: tu usuario → tu código → escribirlo en el live. Son las mismas operaciones de
 * /perfil (`POST /api/perfil`: find, link, link_cancel, link_bonus); al escribir «!cuenta» en el live se marca solo.
 */

type Match = { username: string; avatarUrl: string | null; taken: boolean };

export default function LinkGuide({ open, onOpenChange, start }: { open: boolean; onOpenChange: (open: boolean) => void; start: StartState }) {
  const { tx } = useI18n();
  const queryClient = useQueryClient();
  const { account, link, refresh } = start;
  const linked = link?.linked ?? null;
  const pending = link?.pending ?? null;
  const [username, setUsername] = useState("");
  const [match, setMatch] = useState<Match | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [party, setParty] = useState<Celebration | null>(null);
  const { copied, copy } = useCopy();
  const command = pending ? `!cuenta ${pending.code}` : "!cuenta 123456";

  useEffect(() => {
    if (!open) {
      setError(null);
      setMatch(null);
    }
  }, [open]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : tx("Algo falló. Intenta otra vez.", "Something went wrong. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const find = () =>
    run(async () => {
      const res = await post<{ match: Match | null }>({ op: "find", username });
      if (!res.match) {
        throw new Error(
          tx(
            "No encontramos ese usuario. Revisa que esté escrito igual que en Palmstreet y escribe «hola» en el chat de nuestro live.",
            "We couldn’t find that username. Check it matches Palmstreet exactly and say “hi” in our live chat.",
          ),
        );
      }
      setMatch(res.match);
    });

  const getCode = (name: string) =>
    run(async () => {
      await post({ op: "link", username: name });
      await refresh();
      setMatch(null);
    });

  const claim = () =>
    run(async () => {
      const res = await post<{ amount: number }>({ op: "link_bonus" });
      setParty({ id: Date.now(), title: tx("¡Gracias por vincular!", "Thanks for linking!"), amount: res.amount });
      await refresh();
      void queryClient.invalidateQueries({ queryKey: PENDING_REWARDS_KEY });
    });

  return (
    <>
      <ResponsiveModal
        open={open}
        onOpenChange={onOpenChange}
        fullOnMobile={!linked}
        title={linked ? tx("¡Cuenta vinculada!", "Account linked!") : tx("Vincula tu Palmstreet", "Link your Palmstreet")}
        hideTitle={Boolean(linked)}
        description={linked ? undefined : tx(`Son 3 pasos y te regalamos +${LINK_BONUS} Berries.`, `3 steps, and we give you +${LINK_BONUS} Berries.`)}
      >
        {linked ? (
          <div className="flex flex-col items-center gap-5 pb-2 pt-4 text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/assets/images/start/ohara-brinca.webp" alt="" width={440} height={586} className="oh-start-pop h-auto w-[150px]" />
            <div className="flex flex-col gap-1.5">
              <DisplayTitle as="h3" className="text-[28px]">
                {tx("¡Cuenta vinculada!", "Account linked!")}
              </DisplayTitle>
              <p className="block text-[15px] text-oh-subtle">
                {tx("Ya eres", "You’re")} <strong className="text-oh-heading">@{linked.username}</strong> {tx("en Ohara.", "on Ohara.")}
              </p>
            </div>
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
              {link?.bonus ? (
                <Button variant="gold" size="lg" disabled={busy} onClick={() => void claim()}>
                  {busy ? tx("Reclamando…", "Claiming…") : tx(`Reclamar +${LINK_BONUS} Berries`, `Claim +${LINK_BONUS} Berries`)}
                </Button>
              ) : null}
              <LinkButton href="/juegos" gold={!link?.bonus} className="h-12 px-6 text-base">
                {tx("Ir a los juegos", "Go to the games")}
              </LinkButton>
            </div>
            <ErrorLine text={error} />
          </div>
        ) : (
          <div className="flex flex-col pb-1 pt-1">
            {!account ? (
              <div className="mb-5 flex flex-col gap-3 rounded-oh-card bg-oh-muted p-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="block text-[15px] leading-snug text-oh-subtle">
                  <strong className="text-oh-heading">{tx("Primero crea tu cuenta.", "Create your account first.")}</strong> {tx("Es gratis.", "It’s free.")}
                </p>
                <Button variant="gold" onClick={() => openGoogleSignIn()}>
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white">
                    <GoogleGlyph className="h-4 w-4" />
                  </span>
                  {tx("Entrar con Google", "Sign in with Google")}
                </Button>
              </div>
            ) : null}
            {link?.taken && !pending ? (
              <p className="mb-5 block rounded-oh-control bg-oh-live-soft px-3.5 py-3 text-[14px] text-oh-live">
                {tx(
                  `@${link.taken.username} ya la vinculó otra cuenta de Ohara. Si es tuya, escríbenos.`,
                  `@${link.taken.username} is already linked to another Ohara account. If it’s yours, message us.`,
                )}
              </p>
            ) : null}

            <GuideStep n={1} state={pending ? "done" : account ? "now" : "next"} title={tx("Escribe tu usuario de Palmstreet", "Type your Palmstreet username")}>
              {pending ? (
                <div className="flex items-center justify-between gap-3">
                  <Person username={pending.username} avatarUrl={pending.avatarUrl} />
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        await post({ op: "link_cancel" });
                        await refresh();
                      })
                    }
                  >
                    {tx("Cambiar", "Change")}
                  </Button>
                </div>
              ) : match ? (
                <div className="oh-fade flex flex-col gap-3 rounded-oh-card border border-oh-border p-3.5">
                  <Person username={match.username} avatarUrl={match.avatarUrl} note={tx("¿Eres tú?", "Is this you?")} />
                  {match.taken ? (
                    <p className="block text-[14px] text-oh-live">
                      {tx("Esa cuenta ya está vinculada a otra de Ohara. Si es tuya, escríbenos.", "That account is already linked to another Ohara account. If it’s yours, message us.")}
                    </p>
                  ) : null}
                  <div className="flex gap-2">
                    <Button className="flex-1 sm:flex-none" disabled={busy || match.taken} onClick={() => void getCode(match.username)}>
                      {tx("Sí, soy yo", "Yes, it’s me")}
                    </Button>
                    <Button variant="secondary" disabled={busy} onClick={() => setMatch(null)}>
                      {tx("No soy yo", "Not me")}
                    </Button>
                  </div>
                </div>
              ) : (
                <form
                  className="flex flex-col gap-2.5"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (username.trim()) void find();
                  }}
                >
                  <div className="flex gap-2">
                    <div className="relative min-w-0 flex-1">
                      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-base font-semibold text-oh-faint">@</span>
                      <input
                        value={username}
                        onChange={(event) => setUsername(event.target.value.replace(/\s/g, ""))}
                        disabled={!account}
                        aria-label={tx("Tu usuario de Palmstreet", "Your Palmstreet username")}
                        autoComplete="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        placeholder={tx("tu_usuario", "your_username")}
                        className="h-11 w-full rounded-oh-control border border-oh-border-strong bg-oh-surface pl-8 pr-3 text-base text-oh-ink outline-none transition-[border-color,box-shadow] placeholder:text-oh-faint focus:border-oh-primary focus:ring-2 focus:ring-oh-primary/20 disabled:bg-oh-muted"
                      />
                    </div>
                    <Button type="submit" disabled={!account || busy || !username.trim()}>
                      {busy ? tx("Buscando…", "Searching…") : tx("Buscar", "Search")}
                    </Button>
                  </div>
                  <p className="block text-[13.5px] leading-snug text-oh-subtle">
                    {tx("¿Primera vez? Escribe «hola» en el chat de nuestro live para que te encontremos.", "First time? Say “hi” in our live chat so we can find you.")}
                  </p>
                </form>
              )}
              <ErrorLine text={error} />
            </GuideStep>

            <GuideStep n={2} state={pending ? "done" : "next"} title={tx("Recibe tu código", "Get your code")}>
              <div className="flex gap-1.5" aria-label={pending ? pending.code : undefined}>
                {(pending?.code ?? "••••••").split("").map((digit, index) => (
                  <span
                    key={`${pending?.code ?? "x"}-${index}`}
                    className={cn(
                      "flex h-11 w-9 items-center justify-center rounded-oh-control border font-oh-display text-[22px] font-bold tabular-nums sm:w-10",
                      pending ? "oh-rise border-oh-border-strong bg-oh-surface text-oh-heading" : "border-oh-border bg-oh-muted text-oh-faint",
                    )}
                    style={{ "--i": index } as React.CSSProperties}
                  >
                    {digit}
                  </span>
                ))}
              </div>
            </GuideStep>

            <GuideStep n={3} last state={pending ? "now" : "next"} title={tx("Escríbelo en el chat del live", "Type it in the live chat")}>
              <div className={cn("flex flex-col gap-3 rounded-oh-card bg-oh-bar p-4 transition-opacity sm:flex-row sm:items-center sm:justify-between sm:p-3.5 sm:pl-4", !pending && "opacity-55")}>
                <div className="flex min-w-0 flex-col">
                  <span className="truncate text-[13px] text-oh-bar-subtle">@{pending?.username ?? tx("tu_usuario", "your_username")}</span>
                  <span className="whitespace-nowrap font-oh-display text-[26px] font-bold leading-tight text-oh-gold">{command}</span>
                </div>
                <Button variant="gold" disabled={!pending} onClick={() => void copy(command)} className="w-full shrink-0 px-0 sm:w-[116px]">
                  {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
                  {copied ? tx("¡Copiado!", "Copied!") : tx("Copiar", "Copy")}
                </Button>
              </div>
              {pending ? (
                <>
                  <LinkButton href={PALMSTREET_APP_URL} external className="w-full sm:w-auto sm:self-start">
                    <MessageCircle className="h-4 w-4" aria-hidden />
                    {tx("Abrir Palmstreet", "Open Palmstreet")}
                  </LinkButton>
                  <p className="flex items-start gap-2 text-[13.5px] leading-snug text-oh-subtle">
                    <span className="oh-live-dot mt-[5px] h-2 w-2 shrink-0 rounded-full bg-oh-ok" aria-hidden />
                    {tx("Esperando tu mensaje. Al escribirlo, esto se marca solo. Tu código sirve 7 días.", "Waiting for your message. This updates by itself. Your code works for 7 days.")}
                  </p>
                </>
              ) : (
                <p className="block text-[13.5px] leading-snug text-oh-subtle">{tx("Desde tu propia cuenta: a nadie más le sirve tu código.", "From your own account: your code won’t work for anyone else.")}</p>
              )}
            </GuideStep>
          </div>
        )}
      </ResponsiveModal>
      {party ? <Party key={party.id} party={party} onDone={() => setParty(null)} /> : null}
    </>
  );
}

function ErrorLine({ text }: { text: string | null }) {
  return text ? (
    <p role="alert" className="block text-[14px] leading-snug text-oh-live">
      {text}
    </p>
  ) : null;
}

/** Un paso de la guía: sello con su número, línea al que sigue y lo que se hace ahí mismo. */
function GuideStep({ n, title, state, last, children }: { n: number; title: string; state: "done" | "now" | "next"; last?: boolean; children: ReactNode }) {
  const { tx } = useI18n();
  return (
    <div className="grid grid-cols-[40px_minmax(0,1fr)] gap-x-3.5">
      <div className="flex flex-col items-center">
        <span
          className={cn(
            "flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-oh-display text-[17px] font-bold",
            state === "done" ? "bg-oh-gold text-oh-on-gold" : state === "now" ? "bg-oh-primary text-oh-on-primary" : "bg-oh-muted text-oh-subtle",
          )}
        >
          {state === "done" ? <Check className="h-5 w-5" strokeWidth={3} aria-label={tx("Completo", "Done")} /> : n}
        </span>
        {last ? null : <span aria-hidden className={cn("w-[3px] flex-1", state === "done" ? "bg-oh-gold" : "bg-oh-border")} />}
      </div>
      <div className={cn("flex min-w-0 flex-col gap-3 pt-2", last ? "pb-1" : "pb-7")}>
        <p className={cn("block text-[17px] font-bold leading-tight", state === "next" ? "text-oh-subtle" : "text-oh-heading")}>{title}</p>
        {children}
      </div>
    </div>
  );
}

function Person({ username, avatarUrl, note }: { username: string; avatarUrl: string | null; note?: string }) {
  const [broken, setBroken] = useState(false);
  return (
    <div className="flex min-w-0 items-center gap-3">
      {avatarUrl && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={avatarUrl} alt="" width={44} height={44} onError={() => setBroken(true)} className="h-11 w-11 shrink-0 rounded-full object-cover" />
      ) : (
        <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-oh-muted font-oh-display text-[18px] font-bold text-oh-heading">
          {username.charAt(0).toUpperCase()}
        </span>
      )}
      <div className="flex min-w-0 flex-col">
        {note ? <span className="text-[13px] text-oh-subtle">{note}</span> : null}
        <span className="truncate text-[17px] font-bold text-oh-heading">@{username}</span>
      </div>
    </div>
  );
}
