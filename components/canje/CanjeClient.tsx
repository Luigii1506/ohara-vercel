"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { ArrowRight, Check, Gift, Link2, Lock, MapPin, Package, Truck, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { berriesToMxn, formatBerries } from "@/lib/berries/rules";
import type { MyRedemption } from "@/lib/berries/rewards";
import { HelpButton, HelpSheet, ShopShell, type HelpContent } from "@/components/shop/kit";
import { Badge, Button, DisplayTitle, PageBand, ResponsiveModal, Skeleton } from "@/components/oh";
import { Party, post, useCountUp, type Celebration } from "@/components/profile/kit";

/**
 * /canje (dueño 2026-12-21): la tienda de Berries. Cualquiera ve los premios; para canjear hay que entrar y tener
 * Palmstreet vinculado (así sabemos a quién mandárselo). Canjear descuenta al instante y el premio entra a Pedidos →
 * Empaque como cualquier venta; aquí abajo se ve en qué va («Tus canjes»).
 */

type Reward = { id: number; name: string; description: string | null; imageUrl: string | null; cost: number; stock: number | null };
type Me = { balance: number; pending: number; linked: boolean; address: boolean; redemptions: MyRedemption[] };
type Data = { rewards: Reward[]; me: Me | null };

const rise = (i: number) => ({ "--i": i }) as CSSProperties;
const mxn = (n: number) => `$${Math.round(n).toLocaleString("es-MX")}`;
const shortDate = (iso: string) =>
  new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", timeZone: "America/Mexico_City" }).format(new Date(iso)).replace(".", "");

const HELP: HelpContent = {
  title: "¿Cómo canjeo?",
  intro: "Junta Berries comprando, entrando cada día y escribiendo en los lives. Luego cámbialos por premios.",
  steps: [
    "Elige un premio. Si te alcanza, toca «Canjear»: los Berries se descuentan en ese momento.",
    "Lo empacamos y se va en tu siguiente envío con lo demás que compres.",
    "En «Tus canjes» ves si está preparándose, empacado o enviado.",
  ],
  notes: [
    "Los Berries «en camino» todavía no se pueden usar: esperan 7 días por si una compra se cancela.",
    "Si cancelamos un canje, te regresamos los Berries completos.",
  ],
};

export default function CanjeClient() {
  const { status } = useSession();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [help, setHelp] = useState(false);
  const [picked, setPicked] = useState<Reward | null>(null);
  const [party, setParty] = useState<Celebration | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/canje", { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "No pudimos cargar los premios");
      setData(json as Data);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No pudimos cargar los premios");
    }
  }, []);

  useEffect(() => {
    if (status !== "loading") void load();
  }, [status, load]);

  const me = data?.me ?? null;

  return (
    <ShopShell>
      <style dangerouslySetInnerHTML={{ __html: CJ_CSS }} />
      <PageBand
        title="Canje"
        meta={me ? <Balance value={me.balance} /> : null}
        description="Cambia tus Berries por premios. Te los mandamos con tu siguiente envío."
        actions={
          <>
            <HelpButton onClick={() => setHelp(true)} label="¿Cómo canjeo?" text="" tone="onPrimary" className="h-11 w-11" />
            <Link
              href="/perfil"
              className="hidden h-11 items-center gap-2 rounded-oh-control border border-white/20 bg-white/5 px-[18px] text-[15px] font-semibold text-oh-on-bar transition-colors hover:border-white/35 hover:bg-white/10 md:inline-flex"
            >
              Mi perfil
            </Link>
          </>
        }
      />

      <main className="mx-auto flex max-w-7xl flex-col gap-12 px-4 pb-24 pt-4 md:gap-16 md:px-8 md:pt-6">
        {data ? (
          <>
            <Notice me={me} loggedIn={status === "authenticated"} />
            {data.rewards.length ? (
              <section aria-label="Premios">
                <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {data.rewards.map((reward, i) => (
                    <RewardCard key={reward.id} reward={reward} me={me} index={i} onPick={() => setPicked(reward)} />
                  ))}
                </ul>
              </section>
            ) : (
              <div className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-oh-card border border-oh-border bg-oh-surface px-6 py-12 text-center">
                <span className="flex h-14 w-14 items-center justify-center rounded-oh-card bg-oh-gold-soft text-oh-gold-ink" aria-hidden>
                  <Gift className="h-6 w-6" />
                </span>
                <DisplayTitle as="h2" className="text-2xl">
                  Muy pronto
                </DisplayTitle>
                <p className="block text-[15px] leading-relaxed text-oh-subtle">
                  Estamos preparando los primeros premios. Mientras, sigue juntando Berries.
                </p>
              </div>
            )}

            {me?.redemptions.length ? (
              <section className="oh-reveal" aria-labelledby="mis-canjes">
                <div className="mb-5 flex flex-col gap-1 md:mb-6">
                  <DisplayTitle as="h2" id="mis-canjes" className="text-[24px] md:text-[30px]">
                    Tus canjes
                  </DisplayTitle>
                  <p className="block text-[15px] leading-relaxed text-oh-subtle">En qué va cada premio que pediste.</p>
                </div>
                <MyRedemptions items={me.redemptions} />
              </section>
            ) : null}
          </>
        ) : error ? (
          <div className="mx-auto flex max-w-md flex-col items-center gap-4 rounded-oh-card border border-oh-border bg-oh-surface px-6 py-10 text-center">
            <p className="block text-[15px] text-oh-subtle">{error}</p>
            <Button onClick={() => void load()}>Intentar otra vez</Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-[360px] rounded-oh-card" />
            ))}
          </div>
        )}
      </main>

      {picked && me ? (
        <ConfirmRedeem
          reward={picked}
          me={me}
          onClose={() => setPicked(null)}
          onDone={async (name) => {
            setPicked(null);
            setParty({ id: Date.now(), title: `¡Canjeaste ${name}!`, amount: null });
            await load();
          }}
        />
      ) : null}
      {help ? <HelpSheet content={HELP} onClose={() => setHelp(false)} /> : null}
      {party ? <Party key={party.id} party={party} onDone={() => setParty(null)} /> : null}
    </ShopShell>
  );
}

function Balance({ value }: { value: number }) {
  const shown = useCountUp(value);
  return (
    <span className="tabular-nums">
      ฿ {formatBerries(shown)}
      <span className="sr-only"> Berries disponibles</span>
    </span>
  );
}

/** Lo que le falta para poder canjear (entrar / vincular), en una sola línea. */
function Notice({ me, loggedIn }: { me: Me | null; loggedIn: boolean }) {
  if (me?.linked) {
    if (!me.pending) return null;
    return (
      <p className="block text-[15px] text-oh-subtle">
        Tienes <strong className="text-oh-heading">฿ {formatBerries(me.pending)}</strong> en camino: se pueden usar 7 días después de
        cada compra.
      </p>
    );
  }
  const [icon, text, href, cta] = !loggedIn
    ? [Lock, "Entra con tu cuenta para canjear tus Berries.", "/login?callbackUrl=%2Fcanje", "Iniciar sesión"]
    : [Link2, "Vincula tu Palmstreet para canjear: así sabemos a quién mandárselo.", "/perfil#vincular", "Vincular"];
  const Icon = icon;
  return (
    <div className="flex flex-col gap-3 rounded-oh-card border border-oh-border bg-oh-surface p-4 sm:flex-row sm:items-center sm:justify-between md:px-5">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-oh-control bg-oh-gold-soft text-oh-gold-ink" aria-hidden>
          <Icon className="h-5 w-5" />
        </span>
        <p className="block text-[15px] text-oh-heading">{text}</p>
      </div>
      <Link
        href={href}
        className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-oh-control bg-oh-primary px-[18px] text-[15px] font-semibold text-oh-on-primary hover:brightness-110"
      >
        {cta}
        <ArrowRight className="h-4 w-4" aria-hidden />
      </Link>
    </div>
  );
}

function RewardImage({ url, className }: { url: string | null; className?: string }) {
  const [broken, setBroken] = useState(false);
  return (
    <div className={cn("flex items-center justify-center overflow-hidden bg-oh-muted", className)}>
      {url && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" loading="lazy" onError={() => setBroken(true)} className="h-full w-full object-contain p-4" />
      ) : (
        <Gift className="h-10 w-10 text-oh-faint" aria-hidden />
      )}
    </div>
  );
}

function RewardCard({ reward, me, index, onPick }: { reward: Reward; me: Me | null; index: number; onPick: () => void }) {
  const soldOut = reward.stock !== null && reward.stock <= 0;
  const missing = me ? Math.max(0, reward.cost - me.balance) : null;
  const progress = me ? Math.min(1, me.balance / reward.cost) : 0;
  const canRedeem = Boolean(me?.linked) && !soldOut && missing === 0;

  return (
    <li
      className="cj-card oh-rise flex flex-col overflow-hidden rounded-oh-card border border-oh-border bg-oh-surface shadow-oh-card"
      style={rise(index)}
    >
      <div className="relative">
        <RewardImage url={reward.imageUrl} className="aspect-[4/3] w-full" />
        {soldOut ? (
          <Badge tone="neutral" className="absolute left-3 top-3">
            Agotado
          </Badge>
        ) : reward.stock !== null && reward.stock <= 5 ? (
          <Badge tone="warn" className="absolute left-3 top-3">
            {reward.stock === 1 ? "Queda 1" : `Quedan ${reward.stock}`}
          </Badge>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex flex-col gap-1">
          <h3 className="text-[17px] font-semibold leading-snug text-oh-heading">{reward.name}</h3>
          {reward.description ? <p className="block text-[14px] leading-relaxed text-oh-subtle">{reward.description}</p> : null}
        </div>
        <div className="mt-auto flex flex-col gap-3">
          <div className="flex items-baseline gap-1.5">
            <span className="font-oh-display text-[15px] font-bold text-oh-gold" aria-hidden>
              ฿
            </span>
            <span className="font-oh-display text-[26px] font-bold leading-none tabular-nums text-oh-heading">{formatBerries(reward.cost)}</span>
            <span className="text-[13px] text-oh-subtle">≈ {mxn(berriesToMxn(reward.cost))} MXN</span>
          </div>
          {me?.linked && !soldOut && missing ? (
            <div className="flex flex-col gap-1.5">
              <div
                className="h-2 overflow-hidden rounded-full bg-oh-muted"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={reward.cost}
                aria-valuenow={me.balance}
                aria-label="Lo que llevas"
              >
                <span className="cj-bar block h-full rounded-full bg-oh-gold" style={{ width: `${Math.round(progress * 100)}%` }} />
              </div>
              <span className="text-[13px] text-oh-subtle">Te faltan ฿ {formatBerries(missing)}</span>
            </div>
          ) : null}
          <Button variant={canRedeem ? "gold" : "secondary"} block disabled={!canRedeem} onClick={onPick}>
            {soldOut ? "Agotado" : canRedeem ? "Canjear" : me?.linked ? "Aún no te alcanza" : "Canjear"}
          </Button>
        </div>
      </div>
    </li>
  );
}

function ConfirmRedeem({ reward, me, onClose, onDone }: { reward: Reward; me: Me; onClose: () => void; onDone: (name: string) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <ResponsiveModal
      open
      onOpenChange={(open) => (open ? null : onClose())}
      title="¿Canjear este premio?"
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Ahora no
          </Button>
          <Button
            variant="gold"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                await post({ op: "redeem", rewardId: reward.id });
                await onDone(reward.name);
              } catch (e) {
                setError(e instanceof Error ? e.message : "No se pudo canjear");
                setBusy(false);
              }
            }}
          >
            {busy ? "Canjeando…" : `Canjear por ฿ ${formatBerries(reward.cost)}`}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4 pb-2">
        <div className="flex items-center gap-4">
          <RewardImage url={reward.imageUrl} className="h-20 w-20 shrink-0 rounded-oh-control" />
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-[17px] font-semibold text-oh-heading">{reward.name}</span>
            <span className="text-[14px] text-oh-subtle">฿ {formatBerries(reward.cost)}</span>
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-oh-card border border-oh-border bg-oh-border">
          <div className="flex flex-col gap-0.5 bg-oh-surface px-4 py-3">
            <dt className="text-[13px] text-oh-subtle">Tienes</dt>
            <dd className="text-[17px] font-bold tabular-nums text-oh-heading">฿ {formatBerries(me.balance)}</dd>
          </div>
          <div className="flex flex-col gap-0.5 bg-oh-surface px-4 py-3">
            <dt className="text-[13px] text-oh-subtle">Te quedan</dt>
            <dd className="text-[17px] font-bold tabular-nums text-oh-heading">฿ {formatBerries(me.balance - reward.cost)}</dd>
          </div>
        </dl>
        <p className="flex items-start gap-2 text-[14px] leading-relaxed text-oh-subtle">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          {me.address
            ? "Te lo mandamos con tu siguiente envío, a la dirección que ya tenemos."
            : "Te lo mandamos con tu siguiente envío. Aún no tenemos tu dirección: te la pediremos antes de enviarlo."}
        </p>
        {error ? <p className="block text-[14px] text-oh-live">{error}</p> : null}
      </div>
    </ResponsiveModal>
  );
}

const STAGE: Record<MyRedemption["stage"], { label: string; icon: typeof Package; tone: "gold" | "neutral" | "ok" | "live" }> = {
  packing: { label: "Preparando", icon: Package, tone: "gold" },
  packed: { label: "Empacado", icon: Check, tone: "neutral" },
  shipped: { label: "Enviado", icon: Truck, tone: "ok" },
  cancelled: { label: "Cancelado · te regresamos los Berries", icon: X, tone: "live" },
};

function MyRedemptions({ items }: { items: MyRedemption[] }) {
  return (
    <ul className="divide-y divide-oh-border overflow-hidden rounded-oh-card border border-oh-border bg-oh-surface">
      {items.map((item) => {
        const stage = STAGE[item.stage];
        const Icon = stage.icon;
        return (
          <li key={item.id} className="flex items-center gap-3.5 px-4 py-3">
            <RewardImage url={item.imageUrl} className="h-14 w-14 shrink-0 rounded-[6px]" />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="truncate text-[15px] font-semibold text-oh-heading">{item.name}</span>
              <span className="flex flex-wrap items-center gap-2 text-[13px] text-oh-subtle">
                <Badge tone={stage.tone} className="h-5 px-1.5 text-[11px]">
                  <Icon className="h-3 w-3" aria-hidden />
                  {stage.label}
                </Badge>
                {shortDate(item.at)}
                {item.trackingNumber ? ` · Guía ${item.trackingNumber}` : ""}
              </span>
            </div>
            <span className={cn("shrink-0 text-[15px] font-bold tabular-nums", item.status === "CANCELLED" ? "text-oh-faint line-through" : "text-oh-heading")}>
              ฿ {formatBerries(item.cost)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

const CJ_CSS = `
.cj-card { transition: transform .2s var(--oh-ease), box-shadow .2s var(--oh-ease); }
@media (hover: hover) { .cj-card:hover { transform: translateY(-2px); } }
.cj-bar { transform-origin: left; animation: cj-grow .9s var(--oh-ease) both .2s; }
@keyframes cj-grow { from { transform: scaleX(0); } to { transform: scaleX(1); } }
@media (prefers-reduced-motion: reduce) { .cj-card, .cj-bar { animation: none !important; transition: none !important; } }
`;
