"use client";

import { browserTimeZone } from "@/lib/time/localZone";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useQueryClient } from "@tanstack/react-query";
import { PENDING_REWARDS_KEY } from "@/components/oh/shell/PendingRewards";
import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { ArrowRight, Check, Gift, Link2, Lock, MapPin, Package, Truck, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatBerries } from "@/lib/berries/rules";
import type { MyRedemption } from "@/lib/berries/rewards";
import { HelpButton, HelpSheet, ShopShell, type HelpContent } from "@/components/shop/kit";
import { Badge, Button, DisplayTitle, PageBand, ResponsiveModal, Skeleton } from "@/components/oh";
import { Party, post, useCountUp, type Celebration } from "@/components/profile/kit";
import { useI18n } from "@/components/i18n/I18nProvider";
import { tx as txl, type Lang } from "@/lib/i18n/lang";

/**
 * /canje (dueño 2026-12-21): la tienda de Berries. Cualquiera ve los premios; para canjear hay que entrar y tener
 * Palmstreet vinculado (así sabemos a quién mandárselo). Canjear descuenta al instante y el premio entra a Pedidos →
 * Empaque como cualquier venta; aquí abajo se ve en qué va («Tus canjes»).
 */

type Reward = { id: number; name: string; description: string | null; imageUrl: string | null; cost: number; stock: number | null };
type Me = { balance: number; pending: number; linked: boolean; address: boolean; redemptions: MyRedemption[] };
type Data = { rewards: Reward[]; me: Me | null };

const rise = (i: number) => ({ "--i": i }) as CSSProperties;
const shortDate = (iso: string, locale = "es-MX") =>
  new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: browserTimeZone() }).format(new Date(iso)).replace(".", "");

function helpOf(lang: Lang): HelpContent {
  const t = (es: string, en: string) => txl(lang, es, en);
  return {
    title: t("¿Cómo canjeo?", "How do I redeem?"),
    intro: t(
      "Junta Berries comprando, entrando cada día y escribiendo en los lives. Luego cámbialos por premios.",
      "Collect Berries by buying, checking in every day and chatting in the lives. Then trade them for rewards.",
    ),
    steps: [
      t(
        "Elige un premio. Si te alcanza, toca «Canjear»: los Berries se descuentan en ese momento.",
        "Pick a reward. If you have enough, tap “Redeem”: the Berries are deducted right away.",
      ),
      t("Lo empacamos y se va en tu siguiente envío con lo demás que compres.", "We pack it and it ships with your next order, along with anything else you buy."),
      t("En «Tus canjes» ves si está preparándose, empacado o enviado.", "In “Your redemptions” you can see if it’s being prepared, packed or shipped."),
    ],
    notes: [
      t(
        "Los Berries «en camino» todavía no se pueden usar: esperan 7 días por si una compra se cancela.",
        "Berries “on the way” can’t be used yet: they wait 7 days in case a purchase is cancelled.",
      ),
      t("Si cancelamos un canje, te regresamos los Berries completos.", "If we cancel a redemption, you get all your Berries back."),
    ],
  };
}

export default function CanjeClient() {
  const { status } = useSession();
  const queryClient = useQueryClient();
  const { tx, lang } = useI18n();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [help, setHelp] = useState(false);
  const [picked, setPicked] = useState<Reward | null>(null);
  const [party, setParty] = useState<Celebration | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/canje", { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || tx("No pudimos cargar los premios", "We couldn’t load the rewards"));
      setData(json as Data);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : tx("No pudimos cargar los premios", "We couldn’t load the rewards"));
    }
  }, [tx]);

  useEffect(() => {
    if (status !== "loading") void load();
  }, [status, load]);

  const me = data?.me ?? null;

  return (
    <ShopShell>
      <style dangerouslySetInnerHTML={{ __html: CJ_CSS }} />
      <PageBand
        title={tx("Canje", "Redeem")}
        meta={me ? <Balance value={me.balance} /> : null}
        description={tx("Cambia tus Berries por premios. Te los mandamos con tu siguiente envío.", "Trade your Berries for rewards. We send them with your next shipment.")}
        actions={
          <>
            <HelpButton onClick={() => setHelp(true)} label={tx("¿Cómo canjeo?", "How do I redeem?")} text="" tone="onPrimary" className="h-11 w-11" />
            <Link
              href="/perfil"
              className="hidden h-11 items-center gap-2 rounded-oh-control border border-white/20 bg-white/5 px-[18px] text-[15px] font-semibold text-oh-on-bar transition-colors hover:border-white/35 hover:bg-white/10 md:inline-flex"
            >
              {tx("Mi perfil", "My profile")}
            </Link>
          </>
        }
      />

      <main className="mx-auto flex max-w-7xl flex-col gap-12 px-4 pb-24 pt-4 md:gap-16 md:px-8 md:pt-6">
        {data ? (
          <>
            <Notice me={me} loggedIn={status === "authenticated"} />
            {data.rewards.length ? (
              <section aria-label={tx("Premios", "Rewards")}>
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
                  {tx("Muy pronto", "Coming soon")}
                </DisplayTitle>
                <p className="block text-[15px] leading-relaxed text-oh-subtle">
                  {tx("Estamos preparando los primeros premios. Mientras, sigue juntando Berries.", "We’re getting the first rewards ready. Meanwhile, keep collecting Berries.")}
                </p>
              </div>
            )}

            {me?.redemptions.length ? (
              <section className="oh-reveal" aria-labelledby="mis-canjes">
                <div className="mb-5 flex flex-col gap-1 md:mb-6">
                  <DisplayTitle as="h2" id="mis-canjes" className="text-[24px] md:text-[30px]">
                    {tx("Tus canjes", "Your redemptions")}
                  </DisplayTitle>
                  <p className="block text-[15px] leading-relaxed text-oh-subtle">
                    {tx("En qué va cada premio que pediste.", "Where each reward you ordered is at.")}
                  </p>
                </div>
                <MyRedemptions items={me.redemptions} />
              </section>
            ) : null}
          </>
        ) : error ? (
          <div className="mx-auto flex max-w-md flex-col items-center gap-4 rounded-oh-card border border-oh-border bg-oh-surface px-6 py-10 text-center">
            <p className="block text-[15px] text-oh-subtle">{error}</p>
            <Button onClick={() => void load()}>{tx("Intentar otra vez", "Try again")}</Button>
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
            setParty({ id: Date.now(), title: tx(`¡Canjeaste ${name}!`, `You redeemed ${name}!`), amount: null });
            await load();
            // El saldo de la barra baja al momento.
            void queryClient.invalidateQueries({ queryKey: PENDING_REWARDS_KEY });
          }}
        />
      ) : null}
      {help ? <HelpSheet content={helpOf(lang)} onClose={() => setHelp(false)} /> : null}
      {party ? <Party key={party.id} party={party} onDone={() => setParty(null)} /> : null}
    </ShopShell>
  );
}

function Balance({ value }: { value: number }) {
  const { tx } = useI18n();
  const shown = useCountUp(value);
  return (
    <span className="tabular-nums">
      ฿ {formatBerries(shown)}
      <span className="sr-only">{tx(" Berries disponibles", " Berries available")}</span>
    </span>
  );
}

/** Lo que le falta para poder canjear (entrar / vincular), en una sola línea. */
function Notice({ me, loggedIn }: { me: Me | null; loggedIn: boolean }) {
  const { tx } = useI18n();
  if (me?.linked) {
    if (!me.pending) return null;
    return (
      <p className="block text-[15px] text-oh-subtle">
        {tx("Tienes", "You have")} <strong className="text-oh-heading">฿ {formatBerries(me.pending)}</strong>{" "}
        {tx("en camino: se pueden usar 7 días después de cada compra.", "on the way: you can use them 7 days after each purchase.")}
      </p>
    );
  }
  const [icon, text, href, cta] = !loggedIn
    ? [
        Lock,
        tx("Entra con tu cuenta para canjear tus Berries.", "Sign in to redeem your Berries."),
        "/login?callbackUrl=%2Fcanje",
        tx("Iniciar sesión", "Sign in"),
      ]
    : [
        Link2,
        tx("Vincula tu Palmstreet para canjear: así sabemos a quién mandárselo.", "Link your Palmstreet to redeem: that way we know who to send it to."),
        "/perfil#vincular",
        tx("Vincular", "Link"),
      ];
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
  const { tx } = useI18n();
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
            {tx("Agotado", "Sold out")}
          </Badge>
        ) : reward.stock !== null && reward.stock <= 5 ? (
          <Badge tone="warn" className="absolute left-3 top-3">
            {reward.stock === 1 ? tx("Queda 1", "1 left") : tx(`Quedan ${reward.stock}`, `${reward.stock} left`)}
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
          </div>
          {me?.linked && !soldOut && missing ? (
            <div className="flex flex-col gap-1.5">
              <div
                className="h-2 overflow-hidden rounded-full bg-oh-muted"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={reward.cost}
                aria-valuenow={me.balance}
                aria-label={tx("Lo que llevas", "Your progress")}
              >
                <span className="cj-bar block h-full rounded-full bg-oh-gold" style={{ width: `${Math.round(progress * 100)}%` }} />
              </div>
              <span className="text-[13px] text-oh-subtle">{tx(`Te faltan ฿ ${formatBerries(missing)}`, `You need ฿ ${formatBerries(missing)} more`)}</span>
            </div>
          ) : null}
          <Button variant={canRedeem ? "gold" : "secondary"} block disabled={!canRedeem} onClick={onPick}>
            {soldOut
              ? tx("Agotado", "Sold out")
              : canRedeem
                ? tx("Canjear", "Redeem")
                : me?.linked
                  ? tx("Aún no te alcanza", "Not enough yet")
                  : tx("Canjear", "Redeem")}
          </Button>
        </div>
      </div>
    </li>
  );
}

function ConfirmRedeem({ reward, me, onClose, onDone }: { reward: Reward; me: Me; onClose: () => void; onDone: (name: string) => Promise<void> }) {
  const { tx } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <ResponsiveModal
      open
      onOpenChange={(open) => (open ? null : onClose())}
      title={tx("¿Canjear este premio?", "Redeem this reward?")}
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {tx("Ahora no", "Not now")}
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
                setError(e instanceof Error ? e.message : tx("No se pudo canjear", "We couldn’t redeem it"));
                setBusy(false);
              }
            }}
          >
            {busy ? tx("Canjeando…", "Redeeming…") : tx(`Canjear por ฿ ${formatBerries(reward.cost)}`, `Redeem for ฿ ${formatBerries(reward.cost)}`)}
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
            <dt className="text-[13px] text-oh-subtle">{tx("Tienes", "You have")}</dt>
            <dd className="text-[17px] font-bold tabular-nums text-oh-heading">฿ {formatBerries(me.balance)}</dd>
          </div>
          <div className="flex flex-col gap-0.5 bg-oh-surface px-4 py-3">
            <dt className="text-[13px] text-oh-subtle">{tx("Te quedan", "Left after")}</dt>
            <dd className="text-[17px] font-bold tabular-nums text-oh-heading">฿ {formatBerries(me.balance - reward.cost)}</dd>
          </div>
        </dl>
        <p className="flex items-start gap-2 text-[14px] leading-relaxed text-oh-subtle">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          {me.address
            ? tx("Te lo mandamos con tu siguiente envío, a la dirección que ya tenemos.", "We’ll send it with your next shipment, to the address we have on file.")
            : tx(
                "Te lo mandamos con tu siguiente envío. Aún no tenemos tu dirección: te la pediremos antes de enviarlo.",
                "We’ll send it with your next shipment. We don’t have your address yet: we’ll ask for it before shipping.",
              )}
        </p>
        {error ? <p className="block text-[14px] text-oh-live">{error}</p> : null}
      </div>
    </ResponsiveModal>
  );
}

const STAGE: Record<MyRedemption["stage"], { label: string; labelEn: string; icon: typeof Package; tone: "gold" | "neutral" | "ok" | "live" }> = {
  packing: { label: "Preparando", labelEn: "Preparing", icon: Package, tone: "gold" },
  packed: { label: "Empacado", labelEn: "Packed", icon: Check, tone: "neutral" },
  shipped: { label: "Enviado", labelEn: "Shipped", icon: Truck, tone: "ok" },
  cancelled: { label: "Cancelado · te regresamos los Berries", labelEn: "Cancelled · your Berries were refunded", icon: X, tone: "live" },
};

function MyRedemptions({ items }: { items: MyRedemption[] }) {
  const { tx, locale } = useI18n();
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
                  {tx(stage.label, stage.labelEn)}
                </Badge>
                {shortDate(item.at, locale)}
                {item.trackingNumber ? tx(` · Guía ${item.trackingNumber}`, ` · Tracking ${item.trackingNumber}`) : ""}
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
