"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { useEffect, useState, type FormEvent } from "react";
import { Loader2, Play } from "lucide-react";
import { ChestPlays, LinkHint } from "@/components/cofres/ChestPlays";
import { useI18n } from "@/components/i18n/I18nProvider";
import { Button, PageBand, Skeleton } from "@/components/oh";
import { ShopShell, fieldCls } from "@/components/shop/kit";
import type { MyChestPlay } from "@/lib/chests";
import { formatCode, normalizeCode, playHref } from "@/lib/chests/rules";
import { cn } from "@/lib/utils";

/**
 * /cofres — entrar a jugar «Los dos cofres» (dueño 2026-12-25). Con sesión salen solas las partidas que compraste o te
 * regalaron; sin cuenta, se juega con el código. El link que manda el dueño es /cofres#ABCD-EFGH: ya trae el código puesto
 * (va después del # para que no quede en ningún registro).
 */
export default function ChestsClient() {
  const { tx } = useI18n();
  const { status } = useSession();
  const [mine, setMine] = useState<{ plays: MyChestPlay[]; linked: boolean } | null>(null);
  const [text, setText] = useState("");
  const [fromLink, setFromLink] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const read = () => {
      const code = normalizeCode(window.location.hash);
      if (!code) return;
      setText(formatCode(code));
      setFromLink(true);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  useEffect(() => {
    if (status !== "authenticated") return;
    const load = () =>
      fetch("/api/cofres", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : Promise.reject(new Error())))
        .then(setMine)
        .catch(() => setMine((prev) => prev ?? { plays: [], linked: true }));
    void load();
    // Regresar del juego con «atrás» trae esta página guardada: la partida ya cambió.
    const back = (event: PageTransitionEvent) => event.persisted && void load();
    window.addEventListener("pageshow", back);
    return () => window.removeEventListener("pageshow", back);
  }, [status]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const code = normalizeCode(text);
    if (!code) return setError(tx("El código tiene 8 letras y números, como ABCD-2345.", "The code has 8 letters and numbers, like ABCD-2345."));
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/cofres", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "open", code }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || tx("Algo falló", "Something went wrong"));
      window.location.href = playHref(code);
    } catch (e) {
      setError(e instanceof Error ? e.message : tx("Algo falló", "Something went wrong"));
      setBusy(false);
    }
  };

  const codeForm = (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-oh-card border border-oh-border bg-oh-surface p-4 shadow-oh-card md:p-5">
      <label htmlFor="codigo" className="text-[15px] font-semibold text-oh-heading">
        {fromLink ? tx("Tu código ya está puesto", "Your code is ready") : tx("¿Te mandaron un código?", "Did you get a code?")}
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id="codigo"
          value={text}
          onChange={(e) => {
            setText(e.target.value.toUpperCase().slice(0, 12));
            setError(null);
          }}
          placeholder="ABCD-2345"
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "codigo-error" : undefined}
          className={cn(fieldCls, "h-12 min-w-0 shrink-0 text-center sm:shrink sm:flex-1 text-lg font-semibold tracking-[0.12em] sm:text-left")}
        />
        <Button type="submit" className="h-12 px-6" disabled={busy || !text.trim()}>
          {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> : <Play className="mr-2 h-4 w-4 fill-current" aria-hidden />}
          {tx("Jugar", "Play")}
        </Button>
      </div>
      {error ? (
        <p id="codigo-error" role="alert" className="text-sm font-medium text-oh-live">
          {error}
        </p>
      ) : null}
    </form>
  );

  const signedIn = status === "authenticated";
  const plays = mine?.plays ?? [];
  return (
    <ShopShell>
      <PageBand
        title={tx("Los dos cofres", "Two Chests")}
        description={tx("Uno trae la llave. ¿Cuántos abres seguidos?", "One has the key. How many can you open in a row?")}
      />
      <main className="mx-auto grid w-full max-w-7xl gap-6 px-4 pb-16 pt-2 md:grid-cols-[minmax(0,440px)_minmax(0,560px)] md:gap-10 md:px-8 md:pt-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/juegos/cofres/portada.webp"
          alt={tx("Ohara chan detrás del mostrador con dos cofres", "Ohara chan behind the counter with two chests")}
          width={960}
          height={960}
          className="aspect-[4/3] w-full rounded-oh-card object-cover md:aspect-square"
        />
        <div className="flex min-w-0 flex-col gap-5">
          {fromLink ? codeForm : null}
          {status === "loading" || (signedIn && !mine) ? (
            <Skeleton className="h-24 w-full rounded-oh-card" />
          ) : signedIn ? (
            <>
              {plays.length ? (
                <section className="flex flex-col gap-3" aria-labelledby="mias">
                  <h2 id="mias" className="font-oh-display text-xl text-oh-heading">
                    {tx("Tus partidas", "Your games")}
                  </h2>
                  <ChestPlays plays={plays} limit={6} />
                </section>
              ) : null}
              {mine && !mine.linked ? <LinkHint /> : null}
            </>
          ) : null}
          {fromLink ? null : codeForm}
          <p className="text-[15px] leading-relaxed text-oh-subtle">
            {tx(
              "Las partidas se consiguen en el live de Palmstreet. Gana quien abra más cofres en ese live. Si sale vacío, se acabó.",
              "You get games in the Palmstreet live. Whoever opens the most chests in that live wins. Open an empty one and it’s over.",
            )}
            {status === "unauthenticated" ? (
              <>
                {" "}
                <Link href="/login?callbackUrl=%2Fcofres" className="font-semibold text-oh-heading underline underline-offset-4">
                  {tx("Inicia sesión para ver las tuyas", "Sign in to see yours")}
                </Link>
              </>
            ) : null}
          </p>
        </div>
      </main>
    </ShopShell>
  );
}
