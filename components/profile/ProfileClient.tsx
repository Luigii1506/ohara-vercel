"use client";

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
  Eye,
  EyeOff,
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
import { Party, post, useCountUp, type Celebration } from "@/components/profile/kit";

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
const TZ = "America/Mexico_City";

const shortDate = (iso: string) =>
  new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", timeZone: TZ }).format(new Date(iso)).replace(".", "");
const monthYear = (iso: string) =>
  new Intl.DateTimeFormat("es-MX", { month: "short", year: "numeric", timeZone: TZ }).format(new Date(iso)).replace(".", "");
const mxn = (n: number) => `$${Math.round(n).toLocaleString("es-MX")}`;
const pct = (rate: number) => `${(rate * 100).toLocaleString("es-MX", { maximumFractionDigits: 1 })} %`;
/** «23 dic, 3:50 a. m.» (cuándo se pierde lo de un live). */
const claimDeadline = (iso: string) =>
  new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: TZ })
    .format(new Date(iso))
    .replace(".", "");
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

const HELP: HelpContent = {
  title: "¿Cómo funcionan los Berries?",
  intro: `Los Berries son los puntos de Ohara. Pronto los podrás canjear en la tienda.`,
  steps: [
    `Compra en el live, en el Mystery o en las carpetas: ganas ${pct(PURCHASE_RATE.normal)} de lo que pagas (los VIP ${pct(PURCHASE_RATE.vip)}).`,
    `Vincula tu cuenta de Palmstreet (+${LINK_BONUS}) y deja tu dirección de envío (+${ADDRESS_BONUS}). Una sola vez.`,
    `Nada llega solo (menos lo de tus compras): entra a tu perfil y toca «Reclamar». El de cada día se pierde si no lo reclamas ese día y el de cada live, ${LIVE_CLAIM_HOURS / 24} días después del live.`,
    `Entra cada día y toca «Reclamar» (+${DAILY_BERRIES}). A los ${Object.keys(DAILY_STREAK_BONUS).join(", ")} días seguidos te damos un bono (cada bono, una vez al mes).`,
    `Platica en el chat de cada live: con ${MIN_MY_LIVE_MESSAGES} mensajes cuenta (+${LIVE_BERRIES}). Si vienes a ${Object.keys(LIVE_STREAK_BONUS).join(", ")} lives seguidos, bono extra (cada bono, una vez al mes).`,
  ],
  terms: [
    { label: "Disponibles", text: "Los que ya puedes usar.", tone: "ok" },
    { label: "En camino", text: `Los de compras recientes: se pueden usar ${PURCHASE_HOLD_DAYS} días después de la compra.`, tone: "warn" },
  ],
  notes: ["Si Palmstreet cancela o reembolsa una compra, se quitan sus Berries.", "Para reclamar cada día y ganar por los lives necesitas tu Palmstreet vinculado."],
};


export default function ProfileClient() {
  const { status } = useSession();
  const [profile, setProfile] = useState<MyProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [help, setHelp] = useState(false);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [party, setParty] = useState<Celebration | null>(null);
  // Modo incógnito (dueño 2026-12-21): el dinero (gastado y cada compra) sale tapado hasta tocar el ojo. Cada vez que
  // se abre la página vuelve a estar tapado (no se guarda), por si alguien ve la pantalla.
  const [showMoney, setShowMoney] = useState(false);
  const wasPending = useRef(false);

  const celebrate = useCallback((title: string, amount: number | null) => {
    setParty({ id: Date.now(), title, amount });
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/perfil", { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "No pudimos cargar tu perfil");
      const next = json.profile as MyProfile;
      if (wasPending.current && next.linked) celebrate(`¡Listo, @${next.linked.username}! Reclama tus Berries`, null);
      wasPending.current = Boolean(next.pending);
      setProfile(next);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No pudimos cargar tu perfil");
    }
  }, [celebrate]);

  useEffect(() => {
    if (status === "authenticated") void load();
  }, [status, load]);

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
            <span className="oh-rise text-[12px] font-semibold uppercase tracking-[0.16em] text-oh-gold">Mi perfil</span>
            <DisplayTitle className="oh-rise mt-3 text-[30px] text-oh-on-bar md:text-[40px]" style={rise(1)}>
              Tus Berries te esperan
            </DisplayTitle>
            <p className="oh-rise mt-3 max-w-xl text-[15px] leading-relaxed text-oh-bar-subtle md:text-[17px]" style={rise(2)}>
              Gana puntos con cada compra, cada live y cada día que entras.
            </p>
          </div>
        </section>
        <main className="mx-auto max-w-7xl px-4 py-10 md:px-8 md:py-16">
          <LoginGate
            callbackUrl="/perfil"
            title="Entra para ver tu perfil"
            text="Tu foto, tus compras, tus números y tus Berries, en un solo lugar."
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
              celebrate(res.bonus ? `¡Racha de ${res.streak} días!` : "¡Berries de hoy!", res.amount);
              await load();
            }}
          />
          <ProfileBands
            blocks={[
              {
                key: "ganar",
                label: "Recompensas",
                lead: !profile.linked ? (
                  <section id="vincular" className="scroll-mt-24" aria-labelledby="vincular-title">
                    <LinkPalmstreet profile={profile} onChanged={load} />
                  </section>
                ) : null,
                node: (
                  <section id="ganar" className="scroll-mt-24" aria-labelledby="ganar-title">
                    <SectionHead
                      id="ganar-title"
                      title="Gana Berries"
                      subtitle="Todo lo que ya haces en Ohara te da puntos."
                      help={<HelpButton onClick={() => setHelp(true)} label="¿Cómo funcionan los Berries?" />}
                    />
                    <EarnGrid
                      profile={profile}
                      onAddress={async () => {
                        const res = await post<{ amount: number }>({ op: "address" });
                        celebrate("¡Gracias por tu dirección!", res.amount);
                        await load();
                      }}
                      onLink={async () => {
                        const res = await post<{ amount: number }>({ op: "link_bonus" });
                        celebrate("¡Gracias por vincular tu Palmstreet!", res.amount);
                        await load();
                      }}
                      onLives={async () => {
                        const res = await post<{ amount: number; streak: number; bonus: number }>({ op: "lives" });
                        celebrate(res.bonus ? `¡Racha de ${res.streak} lives!` : "¡Gracias por venir al live!", res.amount);
                        await load();
                      }}
                    />
                  </section>
                ),
              },
              profile.stats.orders || profile.stats.messages
                ? {
                    key: "numeros",
                    label: "Estadísticas",
                    node: (
                      <section aria-labelledby="numeros-title">
                        <SectionHead id="numeros-title" title="Tus números" subtitle="Desde que llegaste a Ohara. Solo tú los ves." />
                        <Numbers profile={profile} showMoney={showMoney} onToggleMoney={() => setShowMoney((v) => !v)} />
                      </section>
                    ),
                  }
                : null,
              profile.best.length
                ? {
                    key: "cartas",
                    label: "Colección",
                    node: (
                      <section aria-labelledby="cartas-title">
                        <SectionHead id="cartas-title" title="Tus mejores cartas" subtitle="Lo que más vale de lo que te llevaste en Mystery y carpetas." />
                        <BestCards cards={profile.best} />
                      </section>
                    ),
                  }
                : null,
              profile.recent.length || profile.berries.moves.length
                ? {
                    key: "historial",
                    label: "Historial",
                    node: (
                      <div className="grid grid-cols-1 gap-12 lg:grid-cols-2 lg:gap-6">
                        {profile.recent.length ? (
                          <section aria-labelledby="compras-title">
                            <SectionHead id="compras-title" title="Tus compras" subtitle="Live, Mystery y carpetas." />
                            <Recent items={profile.recent} showMoney={showMoney} onShowMoney={() => setShowMoney(true)} />
                          </section>
                        ) : null}
                        {profile.berries.moves.length ? (
                          <section aria-labelledby="movimientos-title">
                            <SectionHead id="movimientos-title" title="Movimientos" subtitle="Cada Berry que ganas, como tu estado de cuenta." />
                            <Moves moves={profile.berries.moves} />
                          </section>
                        ) : null}
                      </div>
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
            <Button onClick={() => void load()}>Intentar otra vez</Button>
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
      {help ? <HelpSheet content={HELP} onClose={() => setHelp(false)} /> : null}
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
  const chips: { key: string; icon: LucideIcon; text: string; gold?: boolean }[] = [];
  if (profile.rank?.title === "king") chips.push({ key: "king", icon: Crown, text: "Rey de los Piratas", gold: true });
  if (profile.rank?.title === "yonko") chips.push({ key: "yonko", icon: Swords, text: `Yonko · ${profile.rank.place}.º lugar` });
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
  const facts: { icon: LucideIcon; text: string }[] = [];
  if (profile.since) facts.push({ icon: Sparkles, text: `En Ohara desde ${monthYear(profile.since)}` });
  if (profile.stats.lives) facts.push({ icon: MessageCircle, text: `${profile.stats.lives} ${profile.stats.lives === 1 ? "live" : "lives"}` });
  if (profile.birthday) facts.push({ icon: Cake, text: `Cumple ${profile.birthday.day} ${MONTHS[profile.birthday.month - 1]}` });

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
          <span className="oh-rise text-[12px] font-semibold uppercase tracking-[0.16em] text-oh-gold">Mi perfil</span>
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
                aria-label="Cambiar foto"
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
                <span className="text-[15px] font-semibold">Vincula tu Palmstreet · +{LINK_BONUS} Berries</span>
                <span className="text-[13px] text-oh-bar-subtle">Así juntamos tus compras del live y ganas puntos cada día.</span>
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

const weekday = (day: string) =>
  new Intl.DateTimeFormat("es-MX", { weekday: "narrow", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`)).toUpperCase();

/** El «cartel de recompensa»: saldo, lo que viene en camino y el reclamo de hoy. */
function BountyCard({ profile, onHelp, onDaily }: { profile: MyProfile; onHelp: () => void; onDaily: () => Promise<void> }) {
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
        <span className="text-[12px] font-semibold uppercase tracking-[0.16em] text-oh-subtle">Recompensa</span>
        <HelpButton onClick={onHelp} label="¿Cómo funcionan los Berries?" text="" className="-my-1" />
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
            <Clock className="h-3 w-3" aria-hidden />+{formatBerries(profile.berries.pending)} en camino
          </Badge>
        ) : null}
      </p>

      <Link
        href="/canje"
        className="oh-sheen group mt-4 inline-flex h-11 w-full items-center justify-center gap-2 overflow-hidden rounded-oh-control bg-oh-gold px-[18px] text-[15px] font-semibold text-oh-on-gold shadow-[0_6px_18px_-8px_rgb(var(--oh-gold)/0.7)] transition hover:brightness-105 hover:shadow-[0_10px_26px_-8px_rgb(var(--oh-gold)/0.8)]"
      >
        Canjear mis Berries
        <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" aria-hidden />
      </Link>
      {profile.redemptions.some((r) => r.stage === "packing" || r.stage === "packed") ? (
        <p className="mt-2 block text-center text-[13px] text-oh-subtle">
          {(() => {
            const n = profile.redemptions.filter((r) => r.stage === "packing" || r.stage === "packed").length;
            return n === 1 ? "Tienes 1 premio en camino" : `Tienes ${n} premios en camino`;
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
                  {daily.streak ? (daily.streak === 1 ? "Racha: 1 día" : `${daily.streak} días seguidos`) : "Empieza tu racha"}
                </span>
                <span className="text-[13px] text-oh-subtle">
                  {daily.next ? `A los ${daily.next.at} días: +${daily.next.berries} extra` : "¡Racha máxima!"}
                </span>
              </div>
            </div>
          </div>
          <ol className="grid grid-cols-7 gap-1.5" aria-label="Tu semana">
            {daily.week.map((d, i) => (
              <li key={d.day} className="flex flex-col items-center gap-1">
                <span
                  className={cn(
                    "pf-dot flex h-8 w-full items-center justify-center rounded-oh-badge text-[12px] font-semibold",
                    d.done ? "bg-oh-primary text-oh-on-primary" : "bg-oh-muted text-oh-faint",
                  )}
                  style={rise(i)}
                >
                  {d.done ? <Check className="h-3.5 w-3.5" aria-label="Reclamado" /> : null}
                </span>
                <span className="text-[11px] font-medium text-oh-subtle">{weekday(d.day)}</span>
              </li>
            ))}
          </ol>
          <Button
            size="lg"
            block
            disabled={daily.claimedToday || busy}
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                await onDaily();
              } catch (e) {
                setError(e instanceof Error ? e.message : "No se pudo");
              } finally {
                setBusy(false);
              }
            }}
          >
            {daily.claimedToday ? (
              <>
                <Check className="h-4 w-4" aria-hidden />
                Ya reclamaste hoy · vuelve mañana
              </>
            ) : busy ? (
              "Reclamando…"
            ) : (
              `Reclamar +${DAILY_BERRIES} de hoy`
            )}
          </Button>
          {error ? <p className="block text-[13px] text-oh-live">{error}</p> : null}
          {toClaim ? (
            <a
              href="#ganar"
              className="oh-press flex items-center justify-between gap-3 rounded-oh-control border border-oh-gold/40 bg-oh-gold-soft px-3.5 py-2.5 text-[14px] font-semibold text-oh-heading outline-none focus-visible:ring-2 focus-visible:ring-oh-primary"
            >
              <span>Tienes +{toClaim} ฿ más por reclamar</span>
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
            Vincula tu Palmstreet para reclamar <strong className="text-oh-heading">+{DAILY_BERRIES} cada día</strong> y ganar por cada live.
          </p>
        </div>
      )}
    </div>
  );
}

// ─── Vincular Palmstreet ──────────────────────────────────────────────────

type Match = { viewerKey: string; username: string; avatarUrl: string | null; taken: boolean };

function LinkPalmstreet({ profile, onChanged }: { profile: MyProfile; onChanged: () => Promise<void> }) {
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
      setError(e instanceof Error ? e.message : "Algo falló");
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
          Vincula tu Palmstreet
        </DisplayTitle>
        <ol className="flex flex-col gap-3.5">
          {[
            "Escribe tu usuario de Palmstreet exacto.",
            "Te damos un código de un solo uso.",
            "Escríbelo en el chat del live desde tu cuenta.",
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
          Solo funciona escrito desde TU cuenta: aunque otros vean el código en el chat, a ellos no les sirve.
        </p>
      </div>

      <div className="flex flex-col justify-center gap-5 p-5 md:p-8">
        {profile.taken && !pending ? (
          <p className="block rounded-oh-control bg-oh-live-soft px-3.5 py-3 text-[14px] text-oh-live">
            @{profile.taken.username} ya la vinculó otra cuenta de Ohara antes que tú, así que tu código ya no sirve. Si esa cuenta de
            Palmstreet es tuya, escríbenos.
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
            <p className="block text-[15px] font-semibold text-oh-heading">¿Eres tú?</p>
            <div className="flex items-center gap-4 rounded-oh-card border border-oh-border bg-oh-bg p-4">
              <Avatar url={match.avatarUrl} name={match.username} size={56} className="bg-oh-muted text-oh-heading" />
              <div className="flex min-w-0 flex-col">
                <span className="truncate text-[18px] font-bold text-oh-heading">@{match.username}</span>
                <span className="text-[13px] text-oh-subtle">Cuenta de Palmstreet</span>
              </div>
            </div>
            {match.taken ? (
              <p className="block rounded-oh-control bg-oh-live-soft px-3.5 py-3 text-[14px] text-oh-live">
                Esa cuenta ya está vinculada a otra cuenta de Ohara. Si es tuya, escríbenos.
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
                Sí, soy yo: dame mi código
              </Button>
              <Button size="lg" variant="ghost" disabled={busy} onClick={() => setMatch(null)}>
                No soy yo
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
                    "No encontramos ese usuario. Escríbelo exacto como sale en Palmstreet; si nunca has escrito en el chat de nuestro live, escribe algo primero."
                  );
                }
                setMatch(res.match);
              });
            }}
          >
            <label htmlFor="ps-user" className="text-[15px] font-semibold text-oh-heading">
              Tu usuario de Palmstreet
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
                  placeholder="tu_usuario"
                  className="h-12 w-full rounded-oh-control border border-oh-border-strong bg-oh-surface pl-9 pr-4 text-base text-oh-ink outline-none transition-[border-color,box-shadow] placeholder:text-oh-faint focus:border-oh-primary focus:ring-2 focus:ring-oh-primary/20"
                />
              </div>
              <Button type="submit" size="lg" disabled={busy || !username.trim()}>
                {busy ? "Buscando…" : "Buscar"}
              </Button>
            </div>
            <p className="block text-[13px] text-oh-subtle">Tal cual sale en tu perfil de Palmstreet, sin espacios.</p>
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
  const left = useRemaining(pending.expiresAt);
  const [copied, setCopied] = useState(false);
  const command = `!cuenta ${pending.code}`;
  const expired = left <= 0;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3">
        <Avatar url={pending.avatarUrl} name={pending.username} size={40} className="bg-oh-muted text-oh-heading" />
        <p className="block text-[15px] leading-snug text-oh-subtle">
          Escribe esto en el chat de nuestro live <strong className="text-oh-heading">desde @{pending.username}</strong>:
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
          aria-label="Copiar"
          className="oh-press flex w-14 shrink-0 flex-col items-center justify-center gap-1 rounded-oh-card border border-oh-border-strong bg-oh-surface text-[11px] font-semibold text-oh-heading outline-none hover:bg-oh-muted focus-visible:ring-2 focus-visible:ring-oh-primary"
        >
          {copied ? <Check className="h-5 w-5 text-oh-ok" aria-hidden /> : <Copy className="h-5 w-5" aria-hidden />}
          {copied ? "Listo" : "Copiar"}
        </button>
      </div>

      {expired ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="block text-[14px] text-oh-live">Este código ya venció.</p>
          <Button disabled={busy} onClick={onRenew}>
            Darme otro código
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-1.5 text-[13px]">
          <span className="flex items-center gap-2 font-medium text-oh-heading">
            <span className="oh-live-dot h-2 w-2 rounded-full bg-oh-ok" aria-hidden />
            Esperando tu mensaje…
          </span>
          <span className="text-oh-subtle">
            Tu código sirve hasta que lo escribas en el live (7 días). Si otra persona vincula @{pending.username} primero, se te quita.
          </span>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="block text-[13px] text-oh-subtle">En cuanto lo escribas, esta página se actualiza sola.</p>
        <Button variant="ghost" size="sm" disabled={busy} onClick={onCancel}>
          Cancelar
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
  index,
}: {
  icon: LucideIcon;
  title: string;
  reward: string;
  children: ReactNode;
  done?: boolean;
  locked?: boolean;
  index: number;
}) {
  return (
    <div className="oh-rise flex" style={rise(index)}>
      {/* Celular: renglón (ícono a la izquierda) para que las 4 no ocupen media pantalla cada una. Desde sm: tarjeta. */}
      <div
        className={cn(
          "pf-tile flex w-full gap-3.5 rounded-2xl border p-4 sm:flex-col sm:gap-4 sm:p-5",
          done
            ? "border-oh-ok/25 bg-oh-ok-soft/60"
            : "border-oh-line bg-oh-surface shadow-oh-xs hover:border-oh-border-strong hover:shadow-oh-card",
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
              {done ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-oh-ok sm:hidden" aria-label="Completado" /> : null}
            </div>
            <p className="block font-oh-display text-[19px] font-bold tabular-nums text-oh-gold-ink sm:text-[22px]">{reward}</p>
          </div>
          {locked ? <LockedBadge className="self-start sm:hidden" /> : null}
          <div className="mt-auto flex flex-col gap-3 text-[14px] leading-relaxed text-oh-subtle">{children}</div>
          {done ? (
            <Badge tone="ok" className="hidden self-start border border-oh-ok/25 bg-oh-surface sm:inline-flex">
              <Check className="h-3 w-3" aria-hidden />
              Completado
            </Badge>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function LockedBadge({ className }: { className?: string }) {
  return (
    <Badge className={className}>
      <Lock className="h-3 w-3" aria-hidden />
      Vincula Palmstreet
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
      setError({ on, text: e instanceof Error ? e.message : "No se pudo" });
    } finally {
      setBusy(null);
    }
  };
  const errorOf = (on: "address" | "link" | "lives") =>
    error?.on === on ? <p className="block text-[13px] text-oh-live">{error.text}</p> : null;

  return (
    <div className="grid gap-3 sm:grid-cols-2 md:gap-4 lg:grid-cols-4">
      <EarnTile icon={ShoppingBag} title="Cada compra" reward={`${pct(profile.berries.rate)} de vuelta`} index={0}>
        <p className="block">
          {vip ? "Eres VIP: ganas el doble." : `Los VIP ganan ${pct(PURCHASE_RATE.vip)}.`} En el live, el Mystery y las carpetas. Llegan en{" "}
          {PURCHASE_HOLD_DAYS} días.
        </p>
      </EarnTile>

      <EarnTile icon={MessageCircle} title="Ven a los lives" reward={`+${LIVE_BERRIES} por live`} locked={!linked} index={1}>
        {linked ? (
          <>
            <p className="block">Escribe {MIN_MY_LIVE_MESSAGES} mensajes en el chat y ya cuenta.</p>
            <div className="flex items-center gap-2 rounded-oh-control bg-oh-muted px-3 py-2">
              <Flame className={cn("h-4 w-4", lives.streak ? "text-oh-gold-ink" : "text-oh-faint")} aria-hidden />
              <span className="text-[13px] font-semibold text-oh-heading">
                {lives.streak ? (lives.streak === 1 ? "Racha: 1 live" : `${lives.streak} lives seguidos`) : "Sin racha aún"}
              </span>
              {lives.next ? <span className="ml-auto text-[12px]">a los {lives.next.at}: +{lives.next.berries}</span> : null}
            </div>
            {lives.onAirNow && !(lives.attendedNow && lives.claimable) ? (
              <p className="block text-[13px] font-medium text-oh-ok">
                {lives.attendedNow ? "Ya contamos el live de hoy." : `¡Estamos en vivo! Escribe ${MIN_MY_LIVE_MESSAGES} mensajes en el chat.`}
              </p>
            ) : null}
            {lives.claimable ? (
              <>
                <Button disabled={busy === "lives"} onClick={claim("lives", onLives)}>
                  {busy === "lives" ? "Reclamando…" : `Reclamar +${lives.claimable.amount}`}
                </Button>
                <p className="block text-[12px]">
                  {lives.claimable.lives === 1 ? "1 live" : `${lives.claimable.lives} lives`}
                  {lives.claimable.until ? ` · se pierde${lives.claimable.lives === 1 ? "" : "n"} el ${claimDeadline(lives.claimable.until)}` : ""}
                </p>
              </>
            ) : null}
            {errorOf("lives")}
          </>
        ) : (
          <p className="block">Escribe en el chat de cada live y suma racha.</p>
        )}
      </EarnTile>

      <EarnTile
        icon={MapPin}
        title="Tu dirección de envío"
        reward={`+${ADDRESS_BONUS} una vez`}
        done={address === "claimed"}
        locked={!linked}
        index={2}
      >
        {address === "claimed" ? (
          <p className="block">Ya los reclamaste. ¡Gracias!</p>
        ) : address === "ready" && linked ? (
          <>
            <p className="block">Ya tenemos tu dirección.</p>
            <Button disabled={busy === "address"} onClick={claim("address", onAddress)}>
              {busy === "address" ? "Reclamando…" : `Reclamar +${ADDRESS_BONUS}`}
            </Button>
            {errorOf("address")}
          </>
        ) : (
          <>
            <p className="block">
              {profile.tasks.addressMissing.length
                ? `Ya casi: falta ${listMissing(profile.tasks.addressMissing)}. Complétala y reclama.`
                : "Déjala para mandarte lo que compras por J&T."}
            </p>
            <Link
              href="/envio"
              className="oh-press inline-flex h-11 items-center justify-center gap-2 rounded-oh-control border border-oh-border-strong bg-oh-surface px-4 text-[15px] font-semibold text-oh-heading outline-none hover:bg-oh-muted focus-visible:ring-2 focus-visible:ring-oh-primary"
            >
              {profile.tasks.addressMissing.length ? "Completar mi dirección" : "Dejar mi dirección"}
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </>
        )}
      </EarnTile>

      <EarnTile icon={Link2} title="Vincula Palmstreet" reward={`+${LINK_BONUS} una vez`} done={linked && linkBonus !== "ready"} index={3}>
        {linked && linkBonus === "ready" ? (
          <>
            <p className="block">Vinculada con @{profile.linked!.username}.</p>
            <Button disabled={busy === "link"} onClick={claim("link", onLink)}>
              {busy === "link" ? "Reclamando…" : `Reclamar +${LINK_BONUS}`}
            </Button>
            {errorOf("link")}
          </>
        ) : linked ? (
          <p className="block">Vinculada con @{profile.linked!.username}.</p>
        ) : (
          <a
            href="#vincular"
            className="oh-press inline-flex h-11 items-center justify-center gap-2 rounded-oh-control border border-oh-border-strong bg-oh-surface px-4 text-[15px] font-semibold text-oh-heading outline-none hover:bg-oh-muted focus-visible:ring-2 focus-visible:ring-oh-primary"
          >
            Vincular ahora
            <ArrowRight className="h-4 w-4" aria-hidden />
          </a>
        )}
      </EarnTile>
    </div>
  );
}

// ─── Números, cartas, compras, movimientos ────────────────────────────────

/** Dinero tapado: «$ ••••» (mismo ancho siempre, no deja adivinar la cifra). */
const HIDDEN_MONEY = "$ ••••";

function MoneyToggle({ shown, onToggle, className }: { shown: boolean; onToggle: () => void; className?: string }) {
  const Icon = shown ? EyeOff : Eye;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={shown}
      aria-label={shown ? "Ocultar el dinero" : "Ver el dinero"}
      title={shown ? "Ocultar el dinero" : "Ver el dinero"}
      className={cn(
        "oh-press inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-oh-control border border-oh-border-strong bg-oh-surface text-oh-heading outline-none hover:bg-oh-muted focus-visible:ring-2 focus-visible:ring-oh-gold",
        className,
      )}
    >
      <Icon className="h-[18px] w-[18px]" aria-hidden />
    </button>
  );
}

function Numbers({ profile, showMoney, onToggleMoney }: { profile: MyProfile; showMoney: boolean; onToggleMoney: () => void }) {
  const s = profile.stats;
  const [ref, shown] = useReveal<HTMLDivElement>();
  const count = (n: number) => n.toLocaleString("es-MX");
  const items = [
    { label: "Gastado", n: s.spentMxn, format: mxn, sub: "MXN en total", tone: "gold" as const, money: true },
    { label: "Compras", n: s.orders, format: count },
    { label: "Cartas", n: s.cards, format: count, sub: "Mystery y carpetas" },
    { label: "Mystery", n: s.mysteryPacks, format: count, sub: s.hits ? `${s.hits} ${s.hits === 1 ? "hit" : "hits"}` : "sobres" },
    { label: "Lives", n: s.lives, format: count },
    { label: "Mensajes", n: s.messages, format: count, sub: "en el chat" },
  ];
  // UNA barra con divisores de 1 px (el fondo de la línea se asoma entre las celdas: gap-px).
  return (
    <div ref={ref} className="oh-rise grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-oh-line bg-oh-line md:grid-cols-3 lg:grid-cols-6">
      {items.map((item) => (
        <div key={item.label} className="pf-stat flex min-w-0 flex-col gap-0.5 bg-oh-surface px-5 py-4">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-oh-subtle">
            {item.tone === "gold" ? <span className="h-1.5 w-1.5 rounded-full bg-oh-gold" aria-hidden /> : null}
            {item.label}
          </span>
          {"money" in item ? (
            <span className="flex min-w-0 items-center justify-between gap-2">
              <span className="truncate text-2xl font-bold tabular-nums text-oh-heading">
                {showMoney ? <CountUpValue value={item.n} active={shown} format={item.format} /> : HIDDEN_MONEY}
              </span>
              <MoneyToggle shown={showMoney} onToggle={onToggleMoney} />
            </span>
          ) : (
            <span className="truncate text-2xl font-bold tabular-nums text-oh-heading">
              <CountUpValue value={item.n} active={shown} format={item.format} />
            </span>
          )}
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
            {card.valueMxn ? <span className="text-[13px] font-bold tabular-nums text-oh-gold-ink">≈ {mxn(card.valueMxn)}</span> : null}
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
              <span className="text-[13px] font-bold leading-snug text-oh-heading">¿Tu próximo hit?</span>
              <span className="inline-flex items-center gap-1 whitespace-nowrap text-[12px] font-semibold text-oh-gold-ink">
                Ver Mystery
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
              </span>
            </Link>
          </li>
        );
      })()}
    </ul>
  );
}

const CHANNEL: Record<MyProfile["recent"][number]["channel"], string> = { stream: "Live", mystery: "Mystery", folder: "Carpeta", reward: "Canje" };

function Recent({ items, showMoney, onShowMoney }: { items: MyProfile["recent"]; showMoney: boolean; onShowMoney: () => void }) {
  return (
    <div className="flex flex-col gap-3">
      <ul className="divide-y divide-oh-line/70 overflow-hidden rounded-2xl border border-oh-line bg-oh-surface">
        {items.map((item) => (
          <li key={item.key} className="pf-row group flex items-center gap-3.5 px-4 py-3">
            <div className="flex h-14 w-10 shrink-0 items-center justify-center overflow-hidden rounded-[6px] bg-oh-muted transition-transform duration-300 group-hover:scale-105">
              {item.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={getOptimizedImageUrl(item.imageUrl, "thumb")} alt="" loading="lazy" className="h-full w-full object-cover" />
              ) : (
                <ShoppingBag className="h-4 w-4 text-oh-faint" aria-hidden />
              )}
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate text-[15px] font-semibold text-oh-heading">{item.title}</span>
              <span className="truncate text-[13px] text-oh-subtle">
                {CHANNEL[item.channel]} · {shortDate(item.at)}
                {item.cards > 1 ? ` · ${item.cards} cartas` : ""}
              </span>
            </div>
            {item.amountMxn !== null ? (
              showMoney ? (
                <span className="shrink-0 text-[15px] font-bold tabular-nums text-oh-heading">{mxn(item.amountMxn)}</span>
              ) : (
                // Tapado: tocarlo destapa todo el dinero de la página.
                <button
                  type="button"
                  onClick={onShowMoney}
                  aria-label="Ver el dinero"
                  title="Ver el dinero"
                  className="oh-press shrink-0 rounded-oh-badge px-1.5 py-0.5 text-[15px] font-bold tabular-nums text-oh-subtle outline-none hover:bg-oh-muted focus-visible:ring-2 focus-visible:ring-oh-gold"
                >
                  {HIDDEN_MONEY}
                </button>
              )
            ) : null}
          </li>
        ))}
      </ul>
      <Link href="/compras" className="inline-flex items-center gap-1.5 self-start text-[14px] font-semibold text-oh-heading underline-offset-4 hover:underline">
        Ver mis cartas de carpetas
        <ArrowRight className="h-4 w-4" aria-hidden />
      </Link>
    </div>
  );
}

function Moves({ moves }: { moves: MyProfile["berries"]["moves"] }) {
  return (
    <ul className="divide-y divide-oh-line/70 overflow-hidden rounded-2xl border border-oh-line bg-oh-surface">
      {moves.map((move) => (
        <li key={move.id} className="pf-row flex items-center gap-3.5 px-4 py-3">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="truncate text-[15px] font-semibold text-oh-heading">{move.label}</span>
            <span className="flex flex-wrap items-center gap-2 text-[13px] text-oh-subtle">
              {shortDate(move.at)}
              {move.pending ? (
                <Badge tone="warn" className="h-5 px-1.5 text-[11px]">
                  Disponible el {shortDate(move.availableAt)}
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
  const LABEL = { google: "Tu foto de Google", palmstreet: "Tu foto de Palmstreet", upload: "La que subiste" } as const;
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
      if (!res.ok) throw new Error(data.error ?? "No pudimos subir tu foto.");
      onSaved(data.avatarUrl);
      onOpenChange(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No pudimos subir tu foto.");
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  };
  return (
    <ResponsiveModal open={open} onOpenChange={onOpenChange} title="Tu foto" description="Elige cuál quieres en tu perfil.">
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
                  setError(e instanceof Error ? e.message : "No se pudo");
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
              {current ? <Badge tone="solid">En uso</Badge> : busy === option.source ? <span className="text-[13px] text-oh-subtle">Guardando…</span> : null}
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
            <span className="text-[15px] font-semibold text-oh-heading">{busy === "upload-new" ? "Subiendo…" : "Subir mi foto"}</span>
            <span className="text-[13px] text-oh-subtle">JPG o PNG. La recortamos cuadrada.</span>
          </span>
        </button>
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
        {!hasPalmstreet ? (
          <p className="block text-[13px] leading-relaxed text-oh-subtle">
            {profile.linked
              ? "Palmstreet no nos manda tu foto (¿tienes una puesta allá?). Si la pones, aparece aquí la próxima vez que escribas en el live."
              : "Vincula tu Palmstreet para usar también tu foto de allá."}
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

/** «tu correo y tu colonia» */
function listMissing(fields: string[]) {
  const words = fields.map((f) => MISSING_LABEL[f] ?? f);
  return words.length > 1 ? `${words.slice(0, -1).join(", ")} y ${words[words.length - 1]}` : words[0];
}
