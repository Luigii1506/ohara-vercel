"use client";

import { browserTimeZone, timeZoneHeaders } from "@/lib/time/localZone";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
  ArrowRight,
  Cake,
  Camera,
  Check,
  Clock,
  Copy,
  Crown,
  Flame,
  ImagePlus,
  Link2,
  Loader2,
  Lock,
  MapPin,
  MessageCircle,
  ShoppingBag,
  Sparkles,
  Star,
  Swords,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { getOptimizedImageUrl } from "@/lib/imageOptimization";
import type { MyProfile } from "@/lib/profile";
import {
  ADDRESS_BONUS,
  DAILY_BERRIES,
  DAILY_STREAK_BONUS,
  LINK_BONUS,
  LIVE_CLAIM_HOURS,
  LIVE_BERRIES,
  MIN_MY_LIVE_MESSAGES,
  LIVE_STREAK_BONUS,
  PURCHASE_HOLD_DAYS,
  PURCHASE_RATE,
  formatBerries,
} from "@/lib/berries/rules";
import { HelpButton, HelpSheet, LoginGate, ShopShell, type HelpContent } from "@/components/shop/kit";
import { Badge, Button, DisplayTitle, PageSheet, ResponsiveModal, SheetCap, Skeleton } from "@/components/oh";
import { InstallAppCard, useShowInstallEntry } from "@/components/pwa/InstallAppButton";
import { PushSettingsCard, usePushAvailable } from "@/components/push/PushSettings";
import { Party, post, useCountUp, type Celebration } from "@/components/profile/kit";
import { PurchaseLog } from "@/components/profile/PurchaseLog";
import { ChestPlays, Fichas } from "@/components/juegos/ChestPlays";
import { useI18n } from "@/components/i18n/I18nProvider";
import { useQueryClient } from "@tanstack/react-query";
import { PENDING_REWARDS_KEY } from "@/components/oh/shell/PendingRewards";
import { tx as txl, type Lang } from "@/lib/i18n/lang";
import { berryMoveLabel } from "@/lib/profile/i18n";

/**
 * /perfil (dueño 2026-12-21): mi foto, mi título (Rey / Yonko / VIP), mis Berries, cómo ganar más, mis números,
 * mis mejores cartas, mis compras y mis movimientos. Mismo estilo que /tienda: portada azul marino que sigue a la
 * barra, secciones con encabezado editorial. La tarjeta de Berries es el «cartel de recompensa».
 * Vincular Palmstreet: usuario exacto → «¿eres tú?» → código «!cuenta 123456» para escribir en el live.
 */

const rise = (i: number) => ({ "--i": i }) as CSSProperties;

const prefersMotion = () => typeof window !== "undefined" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Aparece al entrar a la vista (una vez). Sin IntersectionObserver o con «reducir movimiento»: visible de una. */
function useReveal<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || !prefersMotion() || !("IntersectionObserver" in window)) {
      setShown(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShown(true);
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return [ref, shown] as const;
}

/**
 * Inclinación 3D que sigue al mouse (solo con mouse y sin «reducir movimiento»). Escribe variables CSS sin volver a
 * dibujar React: --rx/--ry (grados) y --mx/--my (dónde está el mouse, para la luz de `.pf-spot`).
 */
function useTilt<T extends HTMLElement>(max: number) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !prefersMotion() || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    let raf = 0;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      const y = (e.clientY - r.top) / r.height;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        el.dataset.moving = "";
        el.style.setProperty("--ry", `${((x - 0.5) * 2 * max).toFixed(2)}deg`);
        el.style.setProperty("--rx", `${((0.5 - y) * 2 * max).toFixed(2)}deg`);
        el.style.setProperty("--mx", `${(x * 100).toFixed(1)}%`);
        el.style.setProperty("--my", `${(y * 100).toFixed(1)}%`);
      });
    };
    const leave = () => {
      cancelAnimationFrame(raf);
      delete el.dataset.moving;
      el.style.setProperty("--rx", "0deg");
      el.style.setProperty("--ry", "0deg");
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
    };
  }, [max]);
  return ref;
}

/** Número que sube de 0 a su valor cuando `active` (al aparecer su sección). */
function CountUpValue({ value, active, format }: { value: number; active: boolean; format: (n: number) => string }) {
  const n = useCountUp(active ? value : 0, 1100);
  return <>{format(n)}</>;
}
// Las fechas se ven en la hora local de cada quien (solo se pintan en el navegador: los datos llegan por fetch).
const TZ = browserTimeZone();

const shortDate = (iso: string, locale = "es-MX") =>
  new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: TZ }).format(new Date(iso)).replace(".", "");
const monthYear = (iso: string, locale = "es-MX") =>
  new Intl.DateTimeFormat(locale, { month: "short", year: "numeric", timeZone: TZ }).format(new Date(iso)).replace(".", "");
const pct = (rate: number, locale = "es-MX") =>
  `${(rate * 100).toLocaleString(locale, { maximumFractionDigits: 1 })}${locale === "es-MX" ? " " : ""}%`;
/** «23 dic, 3:50 a. m.» (cuándo se pierde lo de un live). */
const claimDeadline = (iso: string, locale = "es-MX") =>
  new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: TZ })
    .format(new Date(iso))
    .replace(".", "");
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function helpOf(lang: Lang): HelpContent {
  const t = (es: string, en: string) => txl(lang, es, en);
  const loc = lang === "en" ? "en-US" : "es-MX";
  const dailyDays = Object.keys(DAILY_STREAK_BONUS).join(", ");
  const liveDays = Object.keys(LIVE_STREAK_BONUS).join(", ");
  return {
    title: t("¿Cómo funcionan los Berries?", "How do Berries work?"),
    intro: t(`Los Berries son los puntos de Ohara. Pronto los podrás canjear en la tienda.`, `Berries are Ohara’s reward points. Soon you’ll be able to redeem them in the shop.`),
    steps: [
      t(
        `Compra en el live, en el Mystery o en las carpetas: ganas ${pct(PURCHASE_RATE.normal)} de lo que pagas (los VIP ${pct(PURCHASE_RATE.vip)}).`,
        `Buy in the live, the Mystery or the folders: you earn ${pct(PURCHASE_RATE.normal, loc)} of what you pay (VIPs ${pct(PURCHASE_RATE.vip, loc)}).`,
      ),
      t(
        `Vincula tu cuenta de Palmstreet (+${LINK_BONUS}) y deja tu dirección de envío (+${ADDRESS_BONUS}). Una sola vez.`,
        `Link your Palmstreet account (+${LINK_BONUS}) and add your shipping address (+${ADDRESS_BONUS}). One time only.`,
      ),
      t(
        `Nada llega solo (menos lo de tus compras): entra a tu perfil y toca «Reclamar». El de cada día se pierde si no lo reclamas ese día y el de cada live, ${LIVE_CLAIM_HOURS / 24} días después del live.`,
        `Nothing arrives on its own (except your purchases): open your profile and tap “Claim”. The daily reward is lost if you don’t claim it that day, and each live’s reward ${LIVE_CLAIM_HOURS / 24} days after the live.`,
      ),
      t(
        `Entra cada día y toca «Reclamar» (+${DAILY_BERRIES}). A los ${dailyDays} días seguidos te damos un bono (cada bono, una vez al mes).`,
        `Come by every day and tap “Claim” (+${DAILY_BERRIES}). At ${dailyDays} days in a row you get a bonus (each bonus once a month).`,
      ),
      t(
        `Platica en el chat de cada live: con ${MIN_MY_LIVE_MESSAGES} mensajes cuenta (+${LIVE_BERRIES}). Si vienes a ${liveDays} lives seguidos, bono extra (cada bono, una vez al mes).`,
        `Chat during each live: ${MIN_MY_LIVE_MESSAGES} messages and it counts (+${LIVE_BERRIES}). Come to ${liveDays} lives in a row for an extra bonus (each bonus once a month).`,
      ),
    ],
    terms: [
      { label: t("Disponibles", "Available"), text: t("Los que ya puedes usar.", "The ones you can use now."), tone: "ok" },
      {
        label: t("En camino", "On the way"),
        text: t(
          `Los de compras recientes: se pueden usar ${PURCHASE_HOLD_DAYS} días después de la compra.`,
          `From recent purchases: you can use them ${PURCHASE_HOLD_DAYS} days after the purchase.`,
        ),
        tone: "warn",
      },
    ],
    notes: [
      t("Si Palmstreet cancela o reembolsa una compra, se quitan sus Berries.", "If Palmstreet cancels or refunds a purchase, its Berries are removed."),
      t("Para reclamar cada día y ganar por los lives necesitas tu Palmstreet vinculado.", "To claim daily and earn from lives, you need your Palmstreet linked."),
    ],
  };
}


export default function ProfileClient() {
  const { status } = useSession();
  const { tx, lang } = useI18n();
  const [profile, setProfile] = useState<MyProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [help, setHelp] = useState(false);
  const showInstall = useShowInstallEntry();
  const showPush = usePushAvailable();
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [party, setParty] = useState<Celebration | null>(null);
  const wasPending = useRef(false);
  const queryClient = useQueryClient();

  const celebrate = useCallback((title: string, amount: number | null) => {
    setParty({ id: Date.now(), title, amount });
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/perfil", { cache: "no-store", headers: timeZoneHeaders() });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || tx("No pudimos cargar tu perfil", "We couldn’t load your profile"));
      const next = json.profile as MyProfile;
      if (wasPending.current && next.linked)
        celebrate(tx(`¡Listo, @${next.linked.username}! Reclama tus Berries`, `You’re in, @${next.linked.username}! Claim your Berries`), null);
      wasPending.current = Boolean(next.pending);
      setProfile(next);
      setError(null);
      // El punto dorado del menú («por reclamar») se pone al día con lo que acaba de pasar aquí.
      void queryClient.invalidateQueries({ queryKey: PENDING_REWARDS_KEY });
    } catch (e) {
      setError(e instanceof Error ? e.message : tx("No pudimos cargar tu perfil", "We couldn’t load your profile"));
    }
  }, [celebrate, tx, queryClient]);

  useEffect(() => {
    if (status === "authenticated") void load();
  }, [status, load]);

  // Llegó desde el aviso del menú (/perfil#ganar): el perfil carga después, así que bajamos a mano UNA vez.
  const scrolledToHash = useRef(false);
  useEffect(() => {
    if (!profile || scrolledToHash.current) return;
    scrolledToHash.current = true;
    const id = window.location.hash.slice(1);
    if (!id) return;
    window.requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }, [profile]);

  // Mientras espera su «!cuenta», revisa cada 4 s (solo con la pestaña a la vista).
  const pendingCode = profile?.pending?.code ?? null;
  useEffect(() => {
    if (!pendingCode) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 4000);
    return () => window.clearInterval(timer);
  }, [pendingCode, load]);

  if (status === "unauthenticated") {
    return (
      <ShopShell>
        <section className="border-t border-white/10 bg-oh-bar text-oh-on-bar">
          <div className="mx-auto max-w-7xl px-4 pb-10 pt-8 md:px-8 md:pb-14 md:pt-12">
            <span className="oh-rise text-[12px] font-semibold uppercase tracking-[0.16em] text-oh-gold">{tx("Mi perfil", "My profile")}</span>
            <DisplayTitle className="oh-rise mt-3 text-[30px] text-oh-on-bar md:text-[40px]" style={rise(1)}>
              {tx("Tus Berries te esperan", "Your Berries are waiting")}
            </DisplayTitle>
            <p className="oh-rise mt-3 max-w-xl text-[15px] leading-relaxed text-oh-bar-subtle md:text-[17px]" style={rise(2)}>
              {tx("Gana puntos con cada compra, cada live y cada día que entras.", "Earn points with every purchase, every live and every day you visit.")}
            </p>
          </div>
        </section>
        <main className="mx-auto max-w-7xl px-4 py-10 md:px-8 md:py-16">
          <LoginGate
            callbackUrl="/perfil"
            title={tx("Entra para ver tu perfil", "Sign in to see your profile")}
            text={tx("Tu foto, tus compras, tus números y tus Berries, en un solo lugar.", "Your photo, purchases, stats and Berries, all in one place.")}
          />
        </main>
      </ShopShell>
    );
  }

  return (
    <ShopShell>
      <style dangerouslySetInnerHTML={{ __html: PF_CSS }} />
      {profile ? (
        <>
          <Hero
            profile={profile}
            onHelp={() => setHelp(true)}
            onAvatar={() => setAvatarOpen(true)}
            onDaily={async () => {
              const res = await post<{ amount: number; streak: number; bonus: number }>({ op: "daily" });
              celebrate(res.bonus ? tx(`¡Racha de ${res.streak} días!`, `${res.streak}-day streak!`) : tx("¡Berries de hoy!", "Today’s Berries!"), res.amount);
              await load();
            }}
          />
          <ProfileBands
            blocks={[
              {
                key: "ganar",
                label: tx("Recompensas", "Rewards"),
                lead: !profile.linked ? (
                  <section id="vincular" className="scroll-mt-24" aria-labelledby="vincular-title">
                    <LinkPalmstreet profile={profile} onChanged={load} />
                  </section>
                ) : null,
                node: (
                  <section id="ganar" className="scroll-mt-24" aria-labelledby="ganar-title">
                    <SectionHead
                      id="ganar-title"
                      title={tx("Gana Berries", "Earn Berries")}
                      subtitle={tx("Todo lo que ya haces en Ohara te da puntos.", "Everything you already do at Ohara earns you points.")}
                      help={<HelpButton onClick={() => setHelp(true)} label={tx("¿Cómo funcionan los Berries?", "How do Berries work?")} />}
                    />
                    <EarnGrid
                      profile={profile}
                      onAddress={async () => {
                        const res = await post<{ amount: number }>({ op: "address" });
                        celebrate(tx("¡Gracias por tu dirección!", "Thanks for your address!"), res.amount);
                        await load();
                      }}
                      onLink={async () => {
                        const res = await post<{ amount: number }>({ op: "link_bonus" });
                        celebrate(tx("¡Gracias por vincular tu Palmstreet!", "Thanks for linking your Palmstreet!"), res.amount);
                        await load();
                      }}
                      onLives={async () => {
                        const res = await post<{ amount: number; streak: number; bonus: number }>({ op: "lives" });
                        celebrate(
                          res.bonus ? tx(`¡Racha de ${res.streak} lives!`, `${res.streak}-live streak!`) : tx("¡Gracias por venir al live!", "Thanks for coming to the live!"),
                          res.amount,
                        );
                        await load();
                      }}
                    />
                  </section>
                ),
              },
              // Partidas de los juegos de Ohara chan que compró o le regalaron (dueño 2026-12-25).
              profile.chests && (profile.chests.fichas || profile.chests.plays.length)
                ? {
                    key: "juegos",
                    label: tx("Juegos", "Games"),
                    node: (
                      <section id="juegos" className="scroll-mt-24 max-w-3xl" aria-labelledby="juegos-title">
                        <SectionHead
                          id="juegos-title"
                          title={tx("Tus juegos", "Your games")}
                          subtitle={tx("Cada sobre que compras en el live te da una ficha para jugar.", "Every pack you buy in the live gives you a ticket to play.")}
                        />
                        <div className="flex flex-col gap-4">
                          {profile.chests.fichas ? <Fichas mine={profile.chests} /> : null}
                          {profile.chests.plays.length ? <ChestPlays plays={profile.chests.plays} limit={5} /> : null}
                        </div>
                      </section>
                    ),
                  }
                : null,
              profile.stats.orders || profile.stats.messages
                ? {
                    key: "numeros",
                    label: tx("Estadísticas", "Stats"),
                    node: (
                      <section aria-labelledby="numeros-title">
                        <SectionHead
                          id="numeros-title"
                          title={tx("Tus números", "Your stats")}
                          subtitle={tx("Desde que llegaste a Ohara. Solo tú los ves.", "Since you joined Ohara. Only you can see them.")}
                        />
                        <Numbers profile={profile} />
                      </section>
                    ),
                  }
                : null,
              profile.best.length
                ? {
                    key: "cartas",
                    label: tx("Colección", "Collection"),
                    node: (
                      <section aria-labelledby="cartas-title">
                        <SectionHead
                          id="cartas-title"
                          title={tx("Tus mejores cartas", "Your best cards")}
                          subtitle={tx("Lo que más vale de lo que te llevaste en Mystery y carpetas.", "Your most valuable pulls from Mystery and folders.")}
                        />
                        <BestCards cards={profile.best} />
                      </section>
                    ),
                  }
                : null,
              profile.purchases.days.length
                ? {
                    key: "compras",
                    label: tx("Compras", "Purchases"),
                    node: (
                      <section id="compras" className="scroll-mt-24" aria-labelledby="compras-title">
                        <SectionHead
                          id="compras-title"
                          title={tx("Tus compras", "Your purchases")}
                          subtitle={tx(
                            "Todo lo que te has llevado: lives de Palmstreet, Mystery y carpetas. Solo tú lo ves.",
                            "Everything you’ve picked up: Palmstreet lives, Mystery and folders. Only you can see it.",
                          )}
                        />
                        <PurchaseLog history={profile.purchases} />
                      </section>
                    ),
                  }
                : null,
              profile.berries.moves.length
                ? {
                    key: "historial",
                    label: tx("Movimientos", "Activity"),
                    node: (
                      <section aria-labelledby="movimientos-title" className="max-w-3xl">
                        <SectionHead
                          id="movimientos-title"
                          title={tx("Movimientos", "Activity")}
                          subtitle={tx("Cada Berry que ganas, como tu estado de cuenta.", "Every Berry you earn, like a bank statement.")}
                        />
                        <Moves moves={profile.berries.moves} />
                      </section>
                    ),
                  }
                : null,
              // Instalar la app siempre a la mano (dueño 2026-12-23; no sale si ya estás dentro de la app) y las
              // notificaciones de este teléfono (dueño 2026-12-24).
              showInstall || showPush
                ? {
                    key: "app",
                    label: "App",
                    node: (
                      <section id="app" className="scroll-mt-24 max-w-3xl" aria-labelledby="app-title">
                        <SectionHead
                          id="app-title"
                          title={tx("Ohara en tu celular", "Ohara on your phone")}
                          subtitle={
                            showInstall
                              ? tx("Instálala como app y activa los avisos.", "Install it as an app and turn on alerts.")
                              : tx("Qué te avisamos en este teléfono.", "What we notify you about on this device.")
                          }
                        />
                        <div className="flex flex-col gap-3">
                          <InstallAppCard />
                          <PushSettingsCard />
                        </div>
                      </section>
                    ),
                  }
                : null,
            ]}
          />
        </>
      ) : error ? (
        <main className="mx-auto max-w-7xl px-4 py-16 md:px-8">
          <div className="mx-auto flex max-w-md flex-col items-center gap-4 rounded-oh-card border border-oh-border bg-oh-surface px-6 py-10 text-center">
            <p className="block text-[15px] text-oh-subtle">{error}</p>
            <Button onClick={() => void load()}>{tx("Intentar otra vez", "Try again")}</Button>
          </div>
        </main>
      ) : (
        <ProfileSkeleton />
      )}

      {profile ? (
        <AvatarPicker
          open={avatarOpen}
          onOpenChange={setAvatarOpen}
          profile={profile}
          onSaved={(url) => setProfile((p) => (p ? { ...p, avatarUrl: url } : p))}
        />
      ) : null}
      {help ? <HelpSheet content={helpOf(lang)} onClose={() => setHelp(false)} /> : null}
      {party ? <Party key={party.id} party={party} onDone={() => setParty(null)} /> : null}
    </ShopShell>
  );
}

// ─── Portada ──────────────────────────────────────────────────────────────

function ProfileSkeleton() {
  return (
    <>
      <section className="relative border-t border-white/10 bg-oh-bar">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 pb-[60px] pt-8 md:px-8 md:pb-[84px] md:pt-12 lg:grid-cols-[minmax(0,1fr)_400px]">
          <div className="flex items-center gap-5">
            <div className="h-24 w-24 animate-pulse rounded-full bg-white/10" />
            <div className="flex flex-col gap-3">
              <div className="h-4 w-24 animate-pulse rounded bg-white/10" />
              <div className="h-9 w-56 animate-pulse rounded bg-white/10" />
            </div>
          </div>
          <div className="h-[300px] animate-pulse rounded-oh-card bg-white/10" />
        </div>
        <SheetCap />
      </section>
      <main className="mx-auto grid max-w-7xl gap-4 px-4 pt-4 md:grid-cols-4 md:px-8">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-40 rounded-oh-card" />
        ))}
      </main>
    </>
  );
}

function Avatar({ url, name, size, className }: { url: string | null; name: string; size: number; className?: string }) {
  const [broken, setBroken] = useState(false);
  if (!url || broken) {
    return (
      <span
        className={cn("flex shrink-0 items-center justify-center rounded-full bg-white/15 font-oh-display font-bold text-oh-on-bar", className)}
        style={{ width: size, height: size, fontSize: size * 0.42 }}
        aria-hidden
      >
        {name.replace(/^@/, "").charAt(0).toUpperCase() || "?"}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt=""
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
      className={cn("shrink-0 rounded-full bg-white/15 object-cover", className)}
      style={{ width: size, height: size }}
    />
  );
}

/** Título del ranking / VIP sobre la portada. */
function Titles({ profile }: { profile: MyProfile }) {
  const { tx } = useI18n();
  const chips: { key: string; icon: LucideIcon; text: string; gold?: boolean }[] = [];
  if (profile.rank?.title === "king") chips.push({ key: "king", icon: Crown, text: tx("Rey de los Piratas", "Pirate King"), gold: true });
  if (profile.rank?.title === "yonko")
    chips.push({ key: "yonko", icon: Swords, text: tx(`Yonko · ${profile.rank.place}.º lugar`, `Yonko · #${profile.rank.place}`) });
  if (profile.vip?.active) chips.push({ key: "vip", icon: Star, text: "VIP" });
  if (!chips.length) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {chips.map(({ key, icon: Icon, text, gold }) => (
        <span
          key={key}
          className={cn(
            "inline-flex h-7 items-center gap-1.5 rounded-oh-badge px-2.5 text-[13px] font-semibold",
            gold ? "bg-oh-gold text-oh-navy" : "bg-white/10 text-oh-on-bar",
          )}
        >
          <Icon className="h-3.5 w-3.5" aria-hidden />
          {text}
        </span>
      ))}
    </div>
  );
}

function Hero({
  profile,
  onHelp,
  onAvatar,
  onDaily,
}: {
  profile: MyProfile;
  onHelp: () => void;
  onAvatar: () => void;
  onDaily: () => Promise<void>;
}) {
  const { tx, locale } = useI18n();
  const facts: { icon: LucideIcon; text: string }[] = [];
  if (profile.since)
    facts.push({ icon: Sparkles, text: tx(`En Ohara desde ${monthYear(profile.since)}`, `At Ohara since ${monthYear(profile.since, locale)}`) });
  if (profile.stats.lives) facts.push({ icon: MessageCircle, text: `${profile.stats.lives} ${profile.stats.lives === 1 ? "live" : "lives"}` });
  if (profile.birthday)
    facts.push({
      icon: Cake,
      text: tx(
        `Cumple ${profile.birthday.day} ${MONTHS[profile.birthday.month - 1]}`,
        `Birthday ${MONTHS_EN[profile.birthday.month - 1]} ${profile.birthday.day}`,
      ),
    });

  return (
    // Banda azul COMPACTA (dueño 2026-12-21): la tarjeta «Recompensa» sobresale del borde de abajo y descansa sobre la
    // hoja (`PageSheet hang`). La tarjeta lleva margen negativo (H) y la hoja, que sube 20/28 px sobre el azul, reserva
    // lo que cuelga: nunca se encima con «Gana Berries». Celular: H 96 px, P 32 px → cuelga 64 px. Escritorio: H 112 px.
    <section
      className="relative border-t border-white/10 bg-oh-bar text-oh-on-bar"
      aria-labelledby="perfil-title"
    >
      {/* Resplandor dorado muy lento detrás de la identidad (decorativo; en su propia capa para no recortar la tarjeta). */}
      <div className="relative mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)] gap-6 px-4 pb-8 pt-6 md:px-8 md:pt-8 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-center lg:gap-12 lg:pb-8 lg:pt-8">
        <div className="flex min-w-0 flex-col gap-5">
          <span className="oh-rise text-[12px] font-semibold uppercase tracking-[0.16em] text-oh-gold">{tx("Mi perfil", "My profile")}</span>
          <div className="flex min-w-0 items-center gap-4 md:gap-6">
            <div className="oh-rise pf-avatar relative shrink-0" style={rise(1)}>
              <Avatar
                url={profile.avatarUrl}
                name={profile.name}
                size={96}
                className="h-20 w-20 ring-2 ring-oh-gold ring-offset-4 ring-offset-oh-bar md:h-28 md:w-28"
              />
              <button
                type="button"
                onClick={onAvatar}
                aria-label={tx("Cambiar foto", "Change photo")}
                className="oh-press absolute -bottom-1 -right-1 flex h-9 w-9 items-center justify-center rounded-full border-2 border-oh-bar bg-oh-on-bar text-oh-navy outline-none hover:bg-white focus-visible:ring-2 focus-visible:ring-oh-gold"
              >
                <Camera className="h-4 w-4" aria-hidden />
              </button>
            </div>
            <div className="flex min-w-0 flex-col gap-2.5">
              <DisplayTitle id="perfil-title" className="oh-rise truncate text-[28px] text-oh-on-bar md:text-[40px]" style={rise(2)}>
                {profile.handle ? `@${profile.handle}` : profile.name}
              </DisplayTitle>
              <div className="oh-rise" style={rise(3)}>
                <Titles profile={profile} />
              </div>
            </div>
          </div>
          {facts.length ? (
            <ul className="oh-rise flex flex-wrap gap-x-5 gap-y-2 text-[14px] text-oh-bar-subtle" style={rise(4)}>
              {facts.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-center gap-1.5">
                  <Icon className="h-4 w-4 text-oh-gold" aria-hidden />
                  {text}
                </li>
              ))}
            </ul>
          ) : null}
          {!profile.linked ? (
            <a
              href="#vincular"
              className="oh-rise oh-press group flex max-w-xl items-center gap-3.5 rounded-oh-card border border-white/10 bg-oh-bar-field p-3.5 outline-none transition-colors hover:border-white/25 focus-visible:ring-2 focus-visible:ring-oh-gold"
              style={rise(5)}
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-oh-control bg-white/10 text-oh-gold" aria-hidden>
                <Link2 className="h-5 w-5" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-[15px] font-semibold">
                  {tx("Vincula tu Palmstreet", "Link your Palmstreet")} · +{LINK_BONUS} Berries
                </span>
                <span className="text-[13px] text-oh-bar-subtle">
                  {tx("Así juntamos tus compras del live y ganas puntos cada día.", "That way we connect your live purchases and you earn points every day.")}
                </span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0 text-oh-gold transition-transform duration-300 group-hover:translate-x-1" aria-hidden />
            </a>
          ) : null}
        </div>

        <div className="oh-rise relative z-10 -mb-24 lg:-mb-28" style={rise(3)}>
          <BountyCard profile={profile} onHelp={onHelp} onDaily={onDaily} />
        </div>
      </div>
    </section>
  );
}

const weekday = (day: string, locale = "es-MX") =>
  new Intl.DateTimeFormat(locale, { weekday: "narrow", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`)).toUpperCase();

/** El «cartel de recompensa»: saldo, lo que viene en camino y el reclamo de hoy. */
function BountyCard({ profile, onHelp, onDaily }: { profile: MyProfile; onHelp: () => void; onDaily: () => Promise<void> }) {
  const { tx, locale } = useI18n();
  const balance = useCountUp(profile.berries.balance);
  const tilt = useTilt<HTMLDivElement>(3);
  const { daily } = profile.tasks;
  // Lo demás que ya ganó y falta tocar (nada llega solo, dueño 2026-12-21): lo avisamos aquí arriba.
  const toClaim =
    (profile.tasks.linkBonus === "ready" ? LINK_BONUS : 0) +
    (profile.tasks.address === "ready" && profile.linked ? ADDRESS_BONUS : 0) +
    (profile.tasks.lives.claimable?.amount ?? 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <div ref={tilt} className="pf-poster pf-tilt pf-spot relative rounded-2xl border border-oh-line/90 bg-oh-surface p-5 text-oh-ink shadow-lg shadow-oh-navy/10 md:p-6 [[data-theme=noche]_&]:border-oh-gold/30 [[data-theme=noche]_&]:shadow-[0_24px_60px_-24px_rgb(0_0_0/0.9),0_0_0_1px_rgb(var(--oh-gold)/0.12)]">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[12px] font-semibold uppercase tracking-[0.16em] text-oh-subtle">{tx("Recompensa", "Reward")}</span>
        <HelpButton onClick={onHelp} label={tx("¿Cómo funcionan los Berries?", "How do Berries work?")} text="" className="-my-1" />
      </div>

      <div className="mt-2 flex items-end gap-2">
        <span className="pf-coin font-oh-display text-[34px] font-bold leading-none text-oh-gold md:text-[40px]" aria-hidden>
          ฿
        </span>
        <span className="font-oh-display text-[48px] font-bold leading-[0.9] tabular-nums tracking-[-0.03em] text-oh-heading md:text-[56px]">
          {formatBerries(balance)}
        </span>
        <span className="sr-only">{formatBerries(profile.berries.balance)} Berries</span>
      </div>
      <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[14px] text-oh-subtle">
        <span>Berries</span>
        {profile.berries.pending > 0 ? (
          <Badge tone="warn">
            <Clock className="h-3 w-3" aria-hidden />+{formatBerries(profile.berries.pending)} {tx("en camino", "on the way")}
          </Badge>
        ) : null}
      </p>

      <Link
        href="/canje"
        className="oh-sheen group mt-4 inline-flex h-11 w-full items-center justify-center gap-2 overflow-hidden rounded-oh-control bg-oh-gold px-[18px] text-[15px] font-semibold text-oh-on-gold shadow-[0_6px_18px_-8px_rgb(var(--oh-gold)/0.7)] transition hover:brightness-105 hover:shadow-[0_10px_26px_-8px_rgb(var(--oh-gold)/0.8)]"
      >
        {tx("Canjear mis Berries", "Redeem my Berries")}
        <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" aria-hidden />
      </Link>
      {profile.redemptions.some((r) => r.stage === "packing" || r.stage === "packed") ? (
        <p className="mt-2 block text-center text-[13px] text-oh-subtle">
          {(() => {
            const n = profile.redemptions.filter((r) => r.stage === "packing" || r.stage === "packed").length;
            return n === 1
              ? tx("Tienes 1 premio en camino", "You have 1 reward on the way")
              : tx(`Tienes ${n} premios en camino`, `You have ${n} rewards on the way`);
          })()}
        </p>
      ) : null}

      <div aria-hidden className="my-5 h-px bg-oh-border" />

      {profile.linked ? (
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className={cn("pf-flame flex h-10 w-10 items-center justify-center rounded-oh-control", daily.streak ? "bg-oh-gold-soft text-oh-gold-ink" : "bg-oh-muted text-oh-faint")}>
                <Flame className="h-5 w-5" aria-hidden />
              </span>
              <div className="flex flex-col">
                <span className="text-[15px] font-semibold text-oh-heading">
                  {daily.streak
                    ? daily.streak === 1
                      ? tx("Racha: 1 día", "Streak: 1 day")
                      : tx(`${daily.streak} días seguidos`, `${daily.streak} days in a row`)
                    : tx("Empieza tu racha", "Start your streak")}
                </span>
                <span className="text-[13px] text-oh-subtle">
                  {daily.next
                    ? tx(`A los ${daily.next.at} días: +${daily.next.berries} extra`, `At ${daily.next.at} days: +${daily.next.berries} extra`)
                    : tx("¡Racha máxima!", "Max streak!")}
                </span>
              </div>
            </div>
          </div>
          <ol className="grid grid-cols-7 gap-1.5" aria-label={tx("Tu semana", "Your week")}>
            {daily.week.map((d, i) => (
              <li key={d.day} className="flex flex-col items-center gap-1">
                <span
                  className={cn(
                    "pf-dot flex h-8 w-full items-center justify-center rounded-oh-badge text-[12px] font-semibold",
                    d.done ? "bg-oh-primary text-oh-on-primary" : "bg-oh-muted text-oh-faint",
                  )}
                  style={rise(i)}
                >
                  {d.done ? <Check className="h-3.5 w-3.5" aria-label={tx("Reclamado", "Claimed")} /> : null}
                </span>
                <span className="text-[11px] font-medium text-oh-subtle">{weekday(d.day, locale)}</span>
              </li>
            ))}
          </ol>
          <Button
            size="lg"
            block
            className={cn(!daily.claimedToday && "oh-claim-glow")}
            disabled={daily.claimedToday || busy}
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                await onDaily();
              } catch (e) {
                setError(e instanceof Error ? e.message : tx("No se pudo", "Something went wrong"));
              } finally {
                setBusy(false);
              }
            }}
          >
            {daily.claimedToday ? (
              <>
                <Check className="h-4 w-4" aria-hidden />
                {tx("Ya reclamaste hoy · vuelve mañana", "Claimed today · come back tomorrow")}
              </>
            ) : busy ? (
              tx("Reclamando…", "Claiming…")
            ) : (
              tx(`Reclamar +${DAILY_BERRIES} de hoy`, `Claim today’s +${DAILY_BERRIES}`)
            )}
          </Button>
          {error ? <p className="block text-[13px] text-oh-live">{error}</p> : null}
          {toClaim ? (
            <a
              href="#ganar"
              className="oh-press flex items-center justify-between gap-3 rounded-oh-control border border-oh-gold/40 bg-oh-gold-soft px-3.5 py-2.5 text-[14px] font-semibold text-oh-heading outline-none focus-visible:ring-2 focus-visible:ring-oh-primary"
            >
              <span>{tx(`Tienes +${toClaim} ฿ más por reclamar`, `You have +${toClaim} ฿ more to claim`)}</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
            </a>
          ) : null}
        </div>
      ) : (
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-oh-control bg-oh-muted text-oh-subtle" aria-hidden>
            <Lock className="h-5 w-5" />
          </span>
          <p className="block text-[14px] leading-relaxed text-oh-subtle">
            {tx("Vincula tu Palmstreet para reclamar", "Link your Palmstreet to claim")}{" "}
            <strong className="text-oh-heading">{tx(`+${DAILY_BERRIES} cada día`, `+${DAILY_BERRIES} every day`)}</strong>{" "}
            {tx("y ganar por cada live.", "and earn from every live.")}
          </p>
        </div>
      )}
    </div>
  );
}

// ─── Vincular Palmstreet ──────────────────────────────────────────────────

type Match = { viewerKey: string; username: string; avatarUrl: string | null; taken: boolean };

function LinkPalmstreet({ profile, onChanged }: { profile: MyProfile; onChanged: () => Promise<void> }) {
  const { tx } = useI18n();
  const [username, setUsername] = useState("");
  const [match, setMatch] = useState<Match | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : tx("Algo falló", "Something went wrong"));
    } finally {
      setBusy(false);
    }
  };

  const pending = profile.pending;

  return (
    <div className="grid overflow-hidden rounded-oh-card border border-oh-border bg-oh-surface md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex flex-col gap-5 bg-oh-bar p-5 text-oh-on-bar md:p-8">
        <span className="text-[12px] font-semibold uppercase tracking-[0.16em] text-oh-gold">+{LINK_BONUS} Berries</span>
        <DisplayTitle as="h2" id="vincular-title" className="text-[24px] text-oh-on-bar md:text-[30px]">
          {tx("Vincula tu Palmstreet", "Link your Palmstreet")}
        </DisplayTitle>
        <ol className="flex flex-col gap-3.5">
          {[
            tx("Escribe tu usuario de Palmstreet exacto.", "Type your exact Palmstreet username."),
            tx("Te damos un código de un solo uso.", "We give you a one-time code."),
            tx("Escríbelo en el chat del live desde tu cuenta.", "Type it in the live chat from your account."),
          ].map((text, i) => (
            <li key={text} className="flex items-start gap-3 text-[15px] leading-snug text-oh-bar-subtle">
              <span
                className={cn(
                  "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-bold",
                  (pending ? 2 : match ? 1 : 0) >= i ? "bg-oh-gold text-oh-navy" : "bg-white/10 text-oh-on-bar",
                )}
              >
                {i + 1}
              </span>
              <span className="pt-0.5">{text}</span>
            </li>
          ))}
        </ol>
        <p className="mt-auto block text-[13px] leading-relaxed text-oh-bar-subtle">
          {tx(
            "Solo funciona escrito desde TU cuenta: aunque otros vean el código en el chat, a ellos no les sirve.",
            "It only works when typed from YOUR account: even if others see the code in the chat, it won’t work for them.",
          )}
        </p>
      </div>

      <div className="flex flex-col justify-center gap-5 p-5 md:p-8">
        {profile.taken && !pending ? (
          <p className="block rounded-oh-control bg-oh-live-soft px-3.5 py-3 text-[14px] text-oh-live">
            {tx(
              `@${profile.taken.username} ya la vinculó otra cuenta de Ohara antes que tú, así que tu código ya no sirve. Si esa cuenta de Palmstreet es tuya, escríbenos.`,
              `Another Ohara account linked @${profile.taken.username} before you, so your code no longer works. If that Palmstreet account is yours, message us.`,
            )}
          </p>
        ) : null}
        {pending ? (
          <PendingCode
            pending={pending}
            busy={busy}
            onCancel={() =>
              run(async () => {
                await post({ op: "link_cancel" });
                setMatch(null);
                await onChanged();
              })
            }
            onRenew={() =>
              run(async () => {
                await post({ op: "link", username: pending.username });
                await onChanged();
              })
            }
          />
        ) : match ? (
          <div className="pf-pop flex flex-col gap-5">
            <p className="block text-[15px] font-semibold text-oh-heading">{tx("¿Eres tú?", "Is this you?")}</p>
            <div className="flex items-center gap-4 rounded-oh-card border border-oh-border bg-oh-bg p-4">
              <Avatar url={match.avatarUrl} name={match.username} size={56} className="bg-oh-muted text-oh-heading" />
              <div className="flex min-w-0 flex-col">
                <span className="truncate text-[18px] font-bold text-oh-heading">@{match.username}</span>
                <span className="text-[13px] text-oh-subtle">{tx("Cuenta de Palmstreet", "Palmstreet account")}</span>
              </div>
            </div>
            {match.taken ? (
              <p className="block rounded-oh-control bg-oh-live-soft px-3.5 py-3 text-[14px] text-oh-live">
                {tx(
                  "Esa cuenta ya está vinculada a otra cuenta de Ohara. Si es tuya, escríbenos.",
                  "That account is already linked to another Ohara account. If it’s yours, message us.",
                )}
              </p>
            ) : null}
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                size="lg"
                disabled={busy || match.taken}
                onClick={() =>
                  run(async () => {
                    await post({ op: "link", username: match.username });
                    await onChanged();
                  })
                }
              >
                {tx("Sí, soy yo: dame mi código", "Yes, it’s me: give me my code")}
              </Button>
              <Button size="lg" variant="ghost" disabled={busy} onClick={() => setMatch(null)}>
                {tx("No soy yo", "Not me")}
              </Button>
            </div>
          </div>
        ) : (
          <form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (!username.trim()) return;
              void run(async () => {
                const res = await post<{ match: Match | null }>({ op: "find", username });
                if (!res.match) {
                  throw new Error(
                    tx(
                      "No encontramos ese usuario. Escríbelo exacto como sale en Palmstreet; si nunca has escrito en el chat de nuestro live, escribe algo primero.",
                      "We couldn’t find that username. Type it exactly as it appears on Palmstreet; if you’ve never written in our live chat, say something there first.",
                    )
                  );
                }
                setMatch(res.match);
              });
            }}
          >
            <label htmlFor="ps-user" className="text-[15px] font-semibold text-oh-heading">
              {tx("Tu usuario de Palmstreet", "Your Palmstreet username")}
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-base font-semibold text-oh-faint">@</span>
                <input
                  id="ps-user"
                  value={username}
                  onChange={(e) => setUsername(e.target.value.replace(/\s/g, ""))}
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder={tx("tu_usuario", "your_username")}
                  className="h-12 w-full rounded-oh-control border border-oh-border-strong bg-oh-surface pl-9 pr-4 text-base text-oh-ink outline-none transition-[border-color,box-shadow] placeholder:text-oh-faint focus:border-oh-primary focus:ring-2 focus:ring-oh-primary/20"
                />
              </div>
              <Button type="submit" size="lg" disabled={busy || !username.trim()}>
                {busy ? tx("Buscando…", "Searching…") : tx("Buscar", "Search")}
              </Button>
            </div>
            <p className="block text-[13px] text-oh-subtle">{tx("Tal cual sale en tu perfil de Palmstreet, sin espacios.", "Exactly as it appears on your Palmstreet profile, no spaces.")}</p>
          </form>
        )}
        {error ? <p className="block text-[14px] text-oh-live">{error}</p> : null}
      </div>
    </div>
  );
}

function useRemaining(expiresAt: string) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return Math.max(0, new Date(expiresAt).getTime() - now);
}

function PendingCode({
  pending,
  busy,
  onCancel,
  onRenew,
}: {
  pending: NonNullable<MyProfile["pending"]>;
  busy: boolean;
  onCancel: () => void;
  onRenew: () => void;
}) {
  const { tx } = useI18n();
  const left = useRemaining(pending.expiresAt);
  const [copied, setCopied] = useState(false);
  const command = `!cuenta ${pending.code}`;
  const expired = left <= 0;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3">
        <Avatar url={pending.avatarUrl} name={pending.username} size={40} className="bg-oh-muted text-oh-heading" />
        <p className="block text-[15px] leading-snug text-oh-subtle">
          {tx("Escribe esto en el chat de nuestro live", "Type this in our live chat")}{" "}
          <strong className="text-oh-heading">{tx(`desde @${pending.username}`, `from @${pending.username}`)}</strong>:
        </p>
      </div>

      <div className="flex items-stretch gap-2">
        <div className="flex flex-1 flex-wrap items-center justify-center gap-1.5 rounded-oh-card border border-oh-border bg-oh-bg px-3 py-4 sm:flex-nowrap sm:gap-2">
          <span className="w-full pb-1 text-center font-oh-display text-[18px] font-bold text-oh-subtle sm:w-auto sm:pb-0 sm:pr-1 sm:text-[22px]">!cuenta</span>
          {pending.code.split("").map((digit, i) => (
            <span
              key={`${pending.code}-${i}`}
              className="pf-digit flex h-11 w-8 items-center justify-center rounded-oh-control bg-oh-surface font-oh-display text-[24px] font-bold tabular-nums text-oh-heading shadow-oh-card sm:h-14 sm:w-10 sm:text-[30px]"
              style={rise(i)}
            >
              {digit}
            </span>
          ))}
        </div>
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(command);
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1800);
            } catch {
              setCopied(false);
            }
          }}
          aria-label={tx("Copiar", "Copy")}
          className="oh-press flex w-14 shrink-0 flex-col items-center justify-center gap-1 rounded-oh-card border border-oh-border-strong bg-oh-surface text-[11px] font-semibold text-oh-heading outline-none hover:bg-oh-muted focus-visible:ring-2 focus-visible:ring-oh-primary"
        >
          {copied ? <Check className="h-5 w-5 text-oh-ok" aria-hidden /> : <Copy className="h-5 w-5" aria-hidden />}
          {copied ? tx("Listo", "Done") : tx("Copiar", "Copy")}
        </button>
      </div>

      {expired ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="block text-[14px] text-oh-live">{tx("Este código ya venció.", "This code has expired.")}</p>
          <Button disabled={busy} onClick={onRenew}>
            {tx("Darme otro código", "Get a new code")}
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-1.5 text-[13px]">
          <span className="flex items-center gap-2 font-medium text-oh-heading">
            <span className="oh-live-dot h-2 w-2 rounded-full bg-oh-ok" aria-hidden />
            {tx("Esperando tu mensaje…", "Waiting for your message…")}
          </span>
          <span className="text-oh-subtle">
            {tx(
              `Tu código sirve hasta que lo escribas en el live (7 días). Si otra persona vincula @${pending.username} primero, se te quita.`,
              `Your code works until you type it in the live (7 days). If someone else links @${pending.username} first, you lose it.`,
            )}
          </span>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="block text-[13px] text-oh-subtle">{tx("En cuanto lo escribas, esta página se actualiza sola.", "As soon as you type it, this page updates on its own.")}</p>
        <Button variant="ghost" size="sm" disabled={busy} onClick={onCancel}>
          {tx("Cancelar", "Cancel")}
        </Button>
      </div>
    </div>
  );
}

// ─── Gana Berries ─────────────────────────────────────────────────────────

function EarnTile({
  icon: Icon,
  title,
  reward,
  children,
  done,
  locked,
  claimable,
  index,
}: {
  icon: LucideIcon;
  title: string;
  reward: string;
  children: ReactNode;
  done?: boolean;
  locked?: boolean;
  /** Ya lo ganó y falta tocar «Reclamar»: brilla en dorado. */
  claimable?: boolean;
  index: number;
}) {
  const { tx } = useI18n();
  return (
    <div className="oh-rise flex" style={rise(index)}>
      {/* Celular: renglón (ícono a la izquierda) para que las 4 no ocupen media pantalla cada una. Desde sm: tarjeta. */}
      <div
        className={cn(
          "pf-tile flex w-full gap-3.5 rounded-2xl border p-4 sm:flex-col sm:gap-4 sm:p-5",
          done
            ? "border-oh-ok/25 bg-oh-ok-soft/60"
            : "border-oh-line bg-oh-surface shadow-oh-xs hover:border-oh-border-strong hover:shadow-oh-card",
          claimable && "oh-claim-glow",
        )}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 sm:w-full">
          <span
            className={cn(
              "pf-tile-icon flex h-10 w-10 items-center justify-center rounded-oh-control sm:h-11 sm:w-11",
              done ? "bg-oh-ok/15 text-oh-ok" : "bg-oh-gold-soft text-oh-gold-ink",
            )}
            aria-hidden
          >
            {done ? <Check className="h-5 w-5" /> : <Icon className="h-5 w-5" />}
          </span>
          {locked ? <LockedBadge className="hidden sm:inline-flex" /> : null}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-3 sm:gap-4">
          <div className="flex flex-col gap-0.5 sm:gap-1">
            <div className="flex items-start justify-between gap-2">
              <p className="block text-[15px] font-bold leading-snug text-oh-heading sm:text-[16px]">{title}</p>
              {done ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-oh-ok sm:hidden" aria-label={tx("Completado", "Completed")} /> : null}
            </div>
            <p className="block font-oh-display text-[19px] font-bold tabular-nums text-oh-gold-ink sm:text-[22px]">{reward}</p>
          </div>
          {locked ? <LockedBadge className="self-start sm:hidden" /> : null}
          <div className="mt-auto flex flex-col gap-3 text-[14px] leading-relaxed text-oh-subtle">{children}</div>
          {done ? (
            <Badge tone="ok" className="hidden self-start border border-oh-ok/25 bg-oh-surface sm:inline-flex">
              <Check className="h-3 w-3" aria-hidden />
              {tx("Completado", "Completed")}
            </Badge>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function LockedBadge({ className }: { className?: string }) {
  const { tx } = useI18n();
  return (
    <Badge className={className}>
      <Lock className="h-3 w-3" aria-hidden />
      {tx("Vincula Palmstreet", "Link Palmstreet")}
    </Badge>
  );
}

function EarnGrid({
  profile,
  onAddress,
  onLink,
  onLives,
}: {
  profile: MyProfile;
  onAddress: () => Promise<void>;
  onLink: () => Promise<void>;
  onLives: () => Promise<void>;
}) {
  const { tx, lang, locale } = useI18n();
  const [busy, setBusy] = useState<"address" | "link" | "lives" | null>(null);
  const [error, setError] = useState<{ on: "address" | "link" | "lives"; text: string } | null>(null);
  const vip = Boolean(profile.vip?.active);
  const linked = Boolean(profile.linked);
  const { lives, address, linkBonus } = profile.tasks;
  const claim = (on: "address" | "link" | "lives", run: () => Promise<void>) => async () => {
    setBusy(on);
    setError(null);
    try {
      await run();
    } catch (e) {
      setError({ on, text: e instanceof Error ? e.message : tx("No se pudo", "Something went wrong") });
    } finally {
      setBusy(null);
    }
  };
  const errorOf = (on: "address" | "link" | "lives") =>
    error?.on === on ? <p className="block text-[13px] text-oh-live">{error.text}</p> : null;

  return (
    <div className="grid gap-3 sm:grid-cols-2 md:gap-4 lg:grid-cols-4">
      <EarnTile
        icon={ShoppingBag}
        title={tx("Cada compra", "Every purchase")}
        reward={tx(`${pct(profile.berries.rate)} de vuelta`, `${pct(profile.berries.rate, locale)} back`)}
        index={0}
      >
        <p className="block">
          {vip
            ? tx("Eres VIP: ganas el doble.", "You’re VIP: you earn double.")
            : tx(`Los VIP ganan ${pct(PURCHASE_RATE.vip)}.`, `VIPs earn ${pct(PURCHASE_RATE.vip, locale)}.`)}{" "}
          {tx(
            `En el live, el Mystery y las carpetas. Llegan en ${PURCHASE_HOLD_DAYS} días.`,
            `In the live, the Mystery and folders. They arrive in ${PURCHASE_HOLD_DAYS} days.`,
          )}
        </p>
      </EarnTile>

      <EarnTile
        icon={MessageCircle}
        title={tx("Ven a los lives", "Come to the lives")}
        reward={tx(`+${LIVE_BERRIES} por live`, `+${LIVE_BERRIES} per live`)}
        locked={!linked}
        claimable={linked && Boolean(lives.claimable)}
        index={1}
      >
        {linked ? (
          <>
            <p className="block">
              {tx(`Escribe ${MIN_MY_LIVE_MESSAGES} mensajes en el chat y ya cuenta.`, `Send ${MIN_MY_LIVE_MESSAGES} messages in the chat and it counts.`)}
            </p>
            <div className="flex items-center gap-2 rounded-oh-control bg-oh-muted px-3 py-2">
              <Flame className={cn("h-4 w-4", lives.streak ? "text-oh-gold-ink" : "text-oh-faint")} aria-hidden />
              <span className="text-[13px] font-semibold text-oh-heading">
                {lives.streak
                  ? lives.streak === 1
                    ? tx("Racha: 1 live", "Streak: 1 live")
                    : tx(`${lives.streak} lives seguidos`, `${lives.streak} lives in a row`)
                  : tx("Sin racha aún", "No streak yet")}
              </span>
              {lives.next ? (
                <span className="ml-auto text-[12px]">
                  {tx(`a los ${lives.next.at}: +${lives.next.berries}`, `at ${lives.next.at}: +${lives.next.berries}`)}
                </span>
              ) : null}
            </div>
            {lives.onAirNow && !(lives.attendedNow && lives.claimable) ? (
              <p className="block text-[13px] font-medium text-oh-ok">
                {lives.attendedNow
                  ? tx("Ya contamos el live de hoy.", "Today’s live already counts.")
                  : tx(`¡Estamos en vivo! Escribe ${MIN_MY_LIVE_MESSAGES} mensajes en el chat.`, `We’re live! Send ${MIN_MY_LIVE_MESSAGES} messages in the chat.`)}
              </p>
            ) : null}
            {lives.claimable ? (
              <>
                <Button disabled={busy === "lives"} onClick={claim("lives", onLives)}>
                  {busy === "lives" ? tx("Reclamando…", "Claiming…") : tx(`Reclamar +${lives.claimable.amount}`, `Claim +${lives.claimable.amount}`)}
                </Button>
                <p className="block text-[12px]">
                  {lives.claimable.lives === 1 ? "1 live" : `${lives.claimable.lives} lives`}
                  {lives.claimable.until
                    ? tx(
                        ` · se pierde${lives.claimable.lives === 1 ? "" : "n"} el ${claimDeadline(lives.claimable.until)}`,
                        ` · expire${lives.claimable.lives === 1 ? "s" : ""} ${claimDeadline(lives.claimable.until, locale)}`,
                      )
                    : ""}
                </p>
              </>
            ) : null}
            {errorOf("lives")}
          </>
        ) : (
          <p className="block">{tx("Escribe en el chat de cada live y suma racha.", "Chat in every live and build your streak.")}</p>
        )}
      </EarnTile>

      <EarnTile
        icon={MapPin}
        title={tx("Tu dirección de envío", "Your shipping address")}
        reward={tx(`+${ADDRESS_BONUS} una vez`, `+${ADDRESS_BONUS} one time`)}
        done={address === "claimed"}
        locked={!linked}
        claimable={linked && address === "ready"}
        index={2}
      >
        {address === "claimed" ? (
          <p className="block">{tx("Ya los reclamaste. ¡Gracias!", "Already claimed. Thank you!")}</p>
        ) : address === "ready" && linked ? (
          <>
            <p className="block">{tx("Ya tenemos tu dirección.", "We have your address.")}</p>
            <Button disabled={busy === "address"} onClick={claim("address", onAddress)}>
              {busy === "address" ? tx("Reclamando…", "Claiming…") : tx(`Reclamar +${ADDRESS_BONUS}`, `Claim +${ADDRESS_BONUS}`)}
            </Button>
            {errorOf("address")}
          </>
        ) : (
          <>
            <p className="block">
              {profile.tasks.addressMissing.length
                ? tx(
                    `Ya casi: falta ${listMissing(profile.tasks.addressMissing)}. Complétala y reclama.`,
                    `Almost there: we still need ${listMissing(profile.tasks.addressMissing, lang)}. Complete it and claim.`,
                  )
                : tx("Déjala para mandarte lo que compras por J&T.", "Add it so we can ship your purchases with J&T.")}
            </p>
            <Link
              href="/envio"
              className="oh-press inline-flex h-11 items-center justify-center gap-2 rounded-oh-control border border-oh-border-strong bg-oh-surface px-4 text-[15px] font-semibold text-oh-heading outline-none hover:bg-oh-muted focus-visible:ring-2 focus-visible:ring-oh-primary"
            >
              {profile.tasks.addressMissing.length ? tx("Completar mi dirección", "Complete my address") : tx("Dejar mi dirección", "Add my address")}
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </>
        )}
      </EarnTile>

      <EarnTile
        icon={Link2}
        title={tx("Vincula Palmstreet", "Link Palmstreet")}
        reward={tx(`+${LINK_BONUS} una vez`, `+${LINK_BONUS} one time`)}
        done={linked && linkBonus !== "ready"}
        claimable={linked && linkBonus === "ready"}
        index={3}
      >
        {linked && linkBonus === "ready" ? (
          <>
            <p className="block">{tx(`Vinculada con @${profile.linked!.username}.`, `Linked to @${profile.linked!.username}.`)}</p>
            <Button disabled={busy === "link"} onClick={claim("link", onLink)}>
              {busy === "link" ? tx("Reclamando…", "Claiming…") : tx(`Reclamar +${LINK_BONUS}`, `Claim +${LINK_BONUS}`)}
            </Button>
            {errorOf("link")}
          </>
        ) : linked ? (
          <p className="block">{tx(`Vinculada con @${profile.linked!.username}.`, `Linked to @${profile.linked!.username}.`)}</p>
        ) : (
          <a
            href="#vincular"
            className="oh-press inline-flex h-11 items-center justify-center gap-2 rounded-oh-control border border-oh-border-strong bg-oh-surface px-4 text-[15px] font-semibold text-oh-heading outline-none hover:bg-oh-muted focus-visible:ring-2 focus-visible:ring-oh-primary"
          >
            {tx("Vincular ahora", "Link now")}
            <ArrowRight className="h-4 w-4" aria-hidden />
          </a>
        )}
      </EarnTile>
    </div>
  );
}

// ─── Números, cartas, compras, movimientos ────────────────────────────────

/** Dinero tapado: «$ ••••» (mismo ancho siempre, no deja adivinar la cifra). */

// Sin «Gastado» (dueño 2026-12-21: «en el perfil elimina cuánto ha gastado la persona»).
function Numbers({ profile }: { profile: MyProfile }) {
  const s = profile.stats;
  const { tx, locale } = useI18n();
  const [ref, shown] = useReveal<HTMLDivElement>();
  const count = (n: number) => n.toLocaleString(locale);
  const items = [
    { label: tx("Compras", "Purchases"), n: s.orders, format: count },
    { label: tx("Cartas", "Cards"), n: s.cards, format: count, sub: tx("Mystery y carpetas", "Mystery and folders") },
    { label: "Mystery", n: s.mysteryPacks, format: count, sub: s.hits ? `${s.hits} ${s.hits === 1 ? "hit" : "hits"}` : tx("sobres", "packs") },
    { label: "Lives", n: s.lives, format: count },
    { label: tx("Mensajes", "Messages"), n: s.messages, format: count, sub: tx("en el chat", "in the chat") },
  ];
  // UNA barra con divisores de 1 px (el fondo de la línea se asoma entre las celdas: gap-px).
  return (
    <div ref={ref} className="oh-rise grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-oh-line bg-oh-line md:grid-cols-5">
      {items.map((item) => (
        <div key={item.label} className="pf-stat flex min-w-0 flex-col gap-0.5 bg-oh-surface px-5 py-4 last:col-span-2 md:last:col-span-1">
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-oh-subtle">{item.label}</span>
          <span className="truncate text-2xl font-bold tabular-nums text-oh-heading">
            <CountUpValue value={item.n} active={shown} format={item.format} />
          </span>
          {item.sub ? <span className="text-xs text-oh-subtle">{item.sub}</span> : null}
        </div>
      ))}
    </div>
  );
}

function CardImage({ card }: { card: MyProfile["best"][number] }) {
  const [broken, setBroken] = useState(false);
  if (!card.imageUrl || broken) {
    return <div className="flex h-full w-full items-center justify-center p-2 text-center text-[12px] font-semibold text-oh-subtle">{card.name}</div>;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={getOptimizedImageUrl(card.imageUrl, "small")}
      alt={`${card.name}${card.code ? ` ${card.code}` : ""}`}
      loading="lazy"
      decoding="async"
      onError={() => setBroken(true)}
      className="h-full w-full object-contain"
    />
  );
}

/** Carta que se inclina hacia el mouse con brillo holográfico que la cruza. */
function TiltCard({ children }: { children: ReactNode }) {
  const tilt = useTilt<HTMLDivElement>(8);
  return (
    <div ref={tilt} className="pf-tilt">
      <div className="pf-holo oh-lift relative aspect-[63/88] overflow-hidden rounded-[8px] bg-oh-muted shadow-oh-card">{children}</div>
    </div>
  );
}

/**
 * Invitación al final de «Tus mejores cartas» (dueño 2026-12-21: los lugares vacíos parecían «te falta»): UNA tarjeta
 * «¿Tu próximo hit?» → Mystery, solo si la última fila tiene espacio en ese tamaño (3 · 4 · 6 columnas).
 */
function nextHitSlot(n: number) {
  const room = (cols: number) => n % cols !== 0;
  return { base: room(3), sm: room(4), lg: room(6) };
}

function BestCards({ cards }: { cards: MyProfile["best"] }) {
  const { tx } = useI18n();
  return (
    <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:gap-4 lg:grid-cols-6">
      {cards.map((card, i) => (
        <li key={`${card.code}-${i}`} className="oh-rise group flex min-w-0 flex-col gap-2" style={rise(i)}>
          <TiltCard>
            <CardImage card={card} />
            {i === 0 ? (
              <span className="absolute left-1.5 top-1.5 inline-flex h-6 items-center gap-1 rounded-oh-badge bg-oh-gold px-1.5 text-[11px] font-bold text-oh-navy">
                <Crown className="h-3 w-3" aria-hidden />
                Top
              </span>
            ) : null}
          </TiltCard>
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-[13px] font-semibold text-oh-heading" title={card.name}>
              {card.name}
            </span>
          </div>
        </li>
      ))}
      {(() => {
        const slot = nextHitSlot(cards.length);
        if (!slot.base && !slot.sm && !slot.lg) return null;
        return (
          <li
            className={cn(
              "min-w-0 flex-col",
              slot.base ? "flex" : "hidden",
              slot.sm ? "sm:flex" : "sm:hidden",
              slot.lg ? "lg:flex" : "lg:hidden",
            )}
          >
            <Link
              href="/mystery"
              className="oh-press group flex aspect-[63/88] flex-col items-center justify-center gap-2.5 rounded-xl border-2 border-dashed border-oh-gold/50 bg-oh-surface p-3 text-center outline-none transition-colors hover:border-oh-gold hover:bg-oh-gold-soft/40 focus-visible:ring-2 focus-visible:ring-oh-gold"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-oh-gold-soft text-oh-gold-ink transition-transform duration-500 group-hover:rotate-[20deg] group-hover:scale-110" aria-hidden>
                <Sparkles className="h-5 w-5" />
              </span>
              <span className="text-[13px] font-bold leading-snug text-oh-heading">{tx("¿Tu próximo hit?", "Your next hit?")}</span>
              <span className="inline-flex items-center gap-1 whitespace-nowrap text-[12px] font-semibold text-oh-gold-ink">
                {tx("Ver Mystery", "See Mystery")}
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
              </span>
            </Link>
          </li>
        );
      })()}
    </ul>
  );
}

function Moves({ moves }: { moves: MyProfile["berries"]["moves"] }) {
  const { tx, lang, locale } = useI18n();
  return (
    <ul className="divide-y divide-oh-line/70 overflow-hidden rounded-2xl border border-oh-line bg-oh-surface">
      {moves.map((move) => (
        <li key={move.id} className="pf-row flex items-center gap-3.5 px-4 py-3">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="truncate text-[15px] font-semibold text-oh-heading">{berryMoveLabel(lang, move.label)}</span>
            <span className="flex flex-wrap items-center gap-2 text-[13px] text-oh-subtle">
              {shortDate(move.at, locale)}
              {move.pending ? (
                <Badge tone="warn" className="h-5 px-1.5 text-[11px]">
                  {tx(`Disponible el ${shortDate(move.availableAt)}`, `Available ${shortDate(move.availableAt, locale)}`)}
                </Badge>
              ) : null}
            </span>
          </div>
          <span className={cn("shrink-0 text-[15px] font-bold tabular-nums", move.amount >= 0 ? "text-oh-ok" : "text-oh-live")}>
            {move.amount >= 0 ? "+" : "−"}
            {formatBerries(Math.abs(move.amount))}
          </span>
        </li>
      ))}
    </ul>
  );
}

// ─── Foto ─────────────────────────────────────────────────────────────────

function AvatarPicker({
  open,
  onOpenChange,
  profile,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profile: MyProfile;
  onSaved: (url: string) => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { tx } = useI18n();
  const LABEL = {
    google: tx("Tu foto de Google", "Your Google photo"),
    palmstreet: tx("Tu foto de Palmstreet", "Your Palmstreet photo"),
    upload: tx("La que subiste", "The one you uploaded"),
  } as const;
  const fileRef = useRef<HTMLInputElement>(null);
  // La subida se ve al momento (el perfil no se vuelve a pedir).
  const options = [
    ...profile.avatarOptions.filter((o) => o.source !== "upload"),
    ...(profile.avatarUrl && profile.avatarUrl.includes("/avatars/") ? [{ source: "upload" as const, url: profile.avatarUrl }] : []),
  ];
  const hasPalmstreet = options.some((o) => o.source === "palmstreet");
  const upload = async (file: File | undefined) => {
    if (!file) return;
    setBusy("upload-new");
    setError(null);
    try {
      const form = new FormData();
      form.append("file", await shrinkPhoto(file), "foto.jpg");
      const res = await fetch("/api/perfil/foto", { method: "POST", body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? tx("No pudimos subir tu foto.", "We couldn’t upload your photo."));
      onSaved(data.avatarUrl);
      onOpenChange(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : tx("No pudimos subir tu foto.", "We couldn’t upload your photo."));
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  };
  return (
    <ResponsiveModal
      open={open}
      onOpenChange={onOpenChange}
      title={tx("Tu foto", "Your photo")}
      description={tx("Elige cuál quieres en tu perfil.", "Choose which one to show on your profile.")}
    >
      <div className="flex flex-col gap-3 pb-2">
        {options.map((option) => {
          const current = profile.avatarUrl === option.url;
          return (
            <button
              key={option.source}
              type="button"
              disabled={Boolean(busy)}
              onClick={async () => {
                setBusy(option.source);
                setError(null);
                try {
                  const res = await post<{ avatarUrl: string }>({ op: "avatar", source: option.source });
                  onSaved(res.avatarUrl);
                  onOpenChange(false);
                } catch (e) {
                  setError(e instanceof Error ? e.message : tx("No se pudo", "Something went wrong"));
                } finally {
                  setBusy(null);
                }
              }}
              className={cn(
                "oh-press flex items-center gap-4 rounded-oh-card border bg-oh-surface p-3.5 text-left outline-none transition-colors hover:bg-oh-muted focus-visible:ring-2 focus-visible:ring-oh-primary",
                current ? "border-oh-primary ring-2 ring-oh-primary/15" : "border-oh-border",
              )}
            >
              <Avatar url={option.url} name={profile.name} size={56} className="bg-oh-muted text-oh-heading" />
              <span className="flex-1 text-[15px] font-semibold text-oh-heading">{LABEL[option.source]}</span>
              {current ? (
                <Badge tone="solid">{tx("En uso", "In use")}</Badge>
              ) : busy === option.source ? (
                <span className="text-[13px] text-oh-subtle">{tx("Guardando…", "Saving…")}</span>
              ) : null}
            </button>
          );
        })}
        <button
          type="button"
          disabled={Boolean(busy)}
          onClick={() => fileRef.current?.click()}
          className="oh-press flex items-center gap-4 rounded-oh-card border border-dashed border-oh-border-strong bg-oh-surface p-3.5 text-left outline-none transition-colors hover:bg-oh-muted focus-visible:ring-2 focus-visible:ring-oh-primary"
        >
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-oh-muted text-oh-heading" aria-hidden>
            {busy === "upload-new" ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-[15px] font-semibold text-oh-heading">{busy === "upload-new" ? tx("Subiendo…", "Uploading…") : tx("Subir mi foto", "Upload my photo")}</span>
            <span className="text-[13px] text-oh-subtle">{tx("JPG o PNG. La recortamos cuadrada.", "JPG or PNG. We crop it square.")}</span>
          </span>
        </button>
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
        {!hasPalmstreet ? (
          <p className="block text-[13px] leading-relaxed text-oh-subtle">
            {profile.linked
              ? tx(
                  "Palmstreet no nos manda tu foto (¿tienes una puesta allá?). Si la pones, aparece aquí la próxima vez que escribas en el live.",
                  "Palmstreet isn’t sending us your photo (do you have one set there?). If you add one, it shows up here the next time you write in the live.",
                )
              : tx("Vincula tu Palmstreet para usar también tu foto de allá.", "Link your Palmstreet to use your photo from there too.")}
          </p>
        ) : null}
        {error ? <p className="block text-[13px] text-oh-live">{error}</p> : null}
      </div>
    </ResponsiveModal>
  );
}

// ─── Piezas ───────────────────────────────────────────────────────────────

type ProfileBlock = { key: string; label: string; lead?: ReactNode; node: ReactNode };

/**
 * Debajo de la portada, la hoja gris suave del estándar (`PageSheet`, dueño 2026-12-21) con las secciones encima: sin
 * franjas ni separadores, cada una con su título y el mismo espacio entre ellas. `hang` = la tarjeta «Recompensa» cuelga.
 */
function ProfileBands({ blocks }: { blocks: (ProfileBlock | null)[] }) {
  const shown = blocks.filter((block): block is ProfileBlock => Boolean(block));
  return (
    <PageSheet hang>
      {shown.map((block, i) => (
        <RevealBand key={block.key} block={block} first={i === 0} last={i === shown.length - 1} />
      ))}
    </PageSheet>
  );
}

/** Una sección: aparece suave al llegar a ella. Lo que separa una de otra es el ritmo (mismo espacio) y su título. */
function RevealBand({ block, first, last }: { block: ProfileBlock; first: boolean; last: boolean }) {
  const [ref, shown] = useReveal<HTMLElement>();
  return (
    <section ref={ref} data-in={shown ? "true" : "false"} aria-label={block.label} className="pf-band">
      <div
        className={cn(
          "pf-band-in mx-auto flex max-w-7xl flex-col gap-6 px-4 md:px-8",
          first ? "pt-2 md:pt-4" : "pt-12 md:pt-14",
          last ? "pb-20 md:pb-24" : "",
        )}
      >
        {block.lead}
        {block.node}
      </div>
    </section>
  );
}

function SectionHead({ id, title, subtitle, help }: { id: string; title: string; subtitle?: string; help?: ReactNode }) {
  return (
    <div className="mb-5 flex items-start justify-between gap-4 md:mb-6">
      <div className="flex min-w-0 flex-col gap-1">
        <DisplayTitle as="h2" id={id} className="text-[24px] md:text-[30px]">
          {title}
        </DisplayTitle>
        {subtitle ? <p className="block text-[15px] leading-relaxed text-oh-subtle">{subtitle}</p> : null}
      </div>
      {help ? <div className="shrink-0 pt-0.5 md:pt-1">{help}</div> : null}
    </div>
  );
}

const PF_CSS = `
.pf-poster::before {
  content: "";
  position: absolute;
  inset: 6px;
  border: 1px solid rgb(var(--oh-border));
  border-radius: 9px;
  pointer-events: none;
}
.pf-flame svg { transform-origin: 50% 90%; animation: pf-flicker 1.8s ease-in-out infinite; }
.pf-digit { animation: pf-digit .5s var(--oh-ease) both; animation-delay: calc(var(--i, 0) * 70ms); }
.pf-pop { animation: pf-pop .35s var(--oh-ease) both; }
.pf-dot { animation: pf-pop .35s var(--oh-ease) both; animation-delay: calc(var(--i, 0) * 50ms + 200ms); }
@keyframes pf-flicker { 0%,100% { transform: scale(1) rotate(0); } 30% { transform: scale(1.08) rotate(-4deg); } 60% { transform: scale(.96) rotate(3deg); } }
@keyframes pf-digit { from { opacity: 0; transform: translateY(10px) scale(.9); } to { opacity: 1; transform: none; } }
@keyframes pf-pop { from { opacity: 0; transform: scale(.96); } to { opacity: 1; transform: none; } }

/* ─── Movimiento «premium» (dueño 2026-12-21): pocas cosas, suaves, y nada con «reducir movimiento». ─── */

/* Bandas: lo de adentro sube y aparece; la línea del separador se dibuja desde el centro; los .oh-rise esperan. */
.pf-band-in > * { transition: opacity .7s var(--oh-ease), translate .8s var(--oh-ease); }
.pf-band-in > :nth-child(2) { transition-delay: 70ms; }
.pf-band-in > :nth-child(3) { transition-delay: 140ms; }
.pf-band[data-in="false"] .pf-band-in > * { opacity: 0; translate: 0 18px; }
.pf-band[data-in="false"] .oh-rise { animation-play-state: paused; }

/* Inclinación 3D (useTilt) + luz dorada que sigue al mouse. */
.pf-tilt { transform: perspective(1000px) rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg)); transition: transform .7s var(--oh-ease); }
.pf-tilt[data-moving] { transition: transform .12s linear; }
.pf-spot::after {
  content: ""; position: absolute; inset: 0; border-radius: inherit; pointer-events: none; opacity: 0;
  background: radial-gradient(420px circle at var(--mx, 50%) var(--my, 0%), rgb(var(--oh-gold) / .13), transparent 48%);
  transition: opacity .5s var(--oh-ease);
}
.pf-coin { display: inline-block; }

@media (hover: hover) {
  .pf-spot:hover::after { opacity: 1; }
  .pf-poster { transition: transform .7s var(--oh-ease), box-shadow .5s var(--oh-ease); }
  .pf-poster:hover { box-shadow: 0 30px 60px -28px rgb(var(--oh-shadow) / .45), 0 0 0 1px rgb(var(--oh-gold) / .18); }
  .pf-poster:hover .pf-coin { animation: pf-coin 1.1s var(--oh-ease); }

  /* Foto: halo dorado. */
  .pf-avatar > :first-child { transition: scale .5s var(--oh-ease), box-shadow .5s var(--oh-ease); }
  .pf-avatar:hover > :first-child { scale: 1.04; box-shadow: 0 0 0 7px rgb(var(--oh-gold) / .14), 0 12px 40px -6px rgb(var(--oh-gold) / .5); }

  /* Gana Berries: la tarjeta sube y el ícono se ladea. */
  .pf-tile { transition: translate .45s var(--oh-ease), box-shadow .45s var(--oh-ease), border-color .3s; }
  .pf-tile:hover { translate: 0 -4px; box-shadow: 0 18px 36px -22px rgb(var(--oh-shadow) / .4); }
  .pf-tile-icon { transition: rotate .45s var(--oh-ease), scale .45s var(--oh-ease); }
  .pf-tile:hover .pf-tile-icon { rotate: -8deg; scale: 1.08; }

  /* Números y filas: se iluminan. */
  .pf-stat, .pf-row { transition: background-color .25s var(--oh-ease); }
  .pf-stat:hover, .pf-row:hover { background-color: rgb(var(--oh-bg)); }

  /* Cartas: brillo holográfico (blanco → dorado) que cruza al pasar el mouse. */
  .pf-holo::after {
    content: ""; position: absolute; inset: 0; pointer-events: none; mix-blend-mode: soft-light;
    background: linear-gradient(105deg, transparent 28%, rgb(255 255 255 / .55) 44%, rgb(var(--oh-gold) / .45) 52%, rgb(120 200 255 / .3) 58%, transparent 72%);
    translate: -120% 0;
  }
  .group:hover .pf-holo::after { transition: translate 1s var(--oh-ease); translate: 120% 0; }
}
@keyframes pf-coin { 0% { transform: rotateY(0); } 60% { transform: rotateY(380deg); } 100% { transform: rotateY(360deg); } }

@media (prefers-reduced-motion: reduce) {
  .pf-flame svg, .pf-digit, .pf-pop, .pf-dot { animation: none !important; }
  .pf-band-in > * { transition: none !important; opacity: 1 !important; translate: none !important; scale: none !important; }
  .pf-tilt { transform: none !important; }
}
`;

/** Achica la foto en el navegador antes de subirla (máx. 1024 px, JPG): sube rápido aunque sea de 12 MP. */
async function shrinkPhoto(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
    return blob ?? file;
  } catch {
    return file;
  }
}

const MISSING_LABEL: Record<string, string> = {
  recipientName: "quién recibe",
  street: "el número de tu casa",
  phone: "tu teléfono",
  colonia: "tu colonia",
  email: "tu correo",
};
const MISSING_LABEL_EN: Record<string, string> = {
  recipientName: "who receives it",
  street: "your house number",
  phone: "your phone",
  colonia: "your neighborhood (colonia)",
  email: "your email",
};

/** «tu correo y tu colonia» */
function listMissing(fields: string[], lang: Lang = "es") {
  const labels = lang === "en" ? MISSING_LABEL_EN : MISSING_LABEL;
  const words = fields.map((f) => labels[f] ?? f);
  const and = lang === "en" ? "and" : "y";
  return words.length > 1 ? `${words.slice(0, -1).join(", ")} ${and} ${words[words.length - 1]}` : words[0];
}
