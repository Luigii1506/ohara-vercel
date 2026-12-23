"use client";

import { timeZoneHeaders } from "@/lib/time/localZone";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { formatBerries } from "@/lib/berries/rules";

/** Piezas del perfil y de /canje: pedir a /api/perfil, cifra que sube y el festejo (confeti + «+N Berries»). */

export async function post<T = Record<string, unknown>>(body: Record<string, unknown>): Promise<T> {
  const res = await fetch("/api/perfil", { method: "POST", headers: { "Content-Type": "application/json", ...timeZoneHeaders() }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    // El idioma de la página (lo pone I18nProvider en <html lang>): esta función no es un componente.
    const en = typeof document !== "undefined" && document.documentElement.lang === "en";
    throw new Error((json as { error?: string }).error || (en ? "Something went wrong. Please try again." : "Algo falló. Intenta otra vez."));
  }
  return json as T;
}

/** Cifra que sube desde la anterior (sin animación si la persona la pidió así). */
export function useCountUp(target: number, ms = 900) {
  const [value, setValue] = useState(target);
  const from = useRef(0);
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = from.current;
    if (reduce || start === target) {
      setValue(target);
      from.current = target;
      return;
    }
    const t0 = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / ms);
      const eased = 1 - Math.pow(1 - p, 3);
      setValue(Math.round(start + (target - start) * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
      else from.current = target;
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      from.current = target;
    };
  }, [target, ms]);
  return value;
}

export type Celebration = { id: number; title: string; amount: number | null };

// ─── Festejo ──────────────────────────────────────────────────────────────

const CONFETTI = ["rgb(var(--oh-gold))", "rgb(var(--oh-navy))", "#ffffff", "rgb(var(--oh-live))", "rgb(var(--oh-ok))"];

export function Party({ party, onDone }: { party: Celebration; onDone: () => void }) {
  useEffect(() => {
    const timer = window.setTimeout(onDone, 2600);
    return () => window.clearTimeout(timer);
  }, [onDone]);
  const pieces = useRef(
    Array.from({ length: 42 }, (_, i) => ({
      left: Math.random() * 100,
      delay: Math.random() * 0.35,
      dur: 1.6 + Math.random() * 0.9,
      rot: Math.random() * 360,
      drift: (Math.random() - 0.5) * 160,
      color: CONFETTI[i % CONFETTI.length],
      w: 6 + Math.random() * 6,
    })),
  ).current;
  return (
    <div className="pointer-events-none fixed inset-0 z-[60] flex items-center justify-center" role="status" aria-live="polite">
      <style dangerouslySetInnerHTML={{ __html: PARTY_CSS }} />
      <div className="pf-confetti absolute inset-0 overflow-hidden" aria-hidden>
        {pieces.map((p, i) => (
          <span
            key={i}
            className="absolute top-[-16px] block rounded-[2px]"
            style={
              {
                left: `${p.left}%`,
                width: p.w,
                height: p.w * 0.45,
                background: p.color,
                animationDelay: `${p.delay}s`,
                animationDuration: `${p.dur}s`,
                "--rot": `${p.rot}deg`,
                "--drift": `${p.drift}px`,
              } as CSSProperties
            }
          />
        ))}
      </div>
      <div className="pf-toast flex flex-col items-center gap-1 rounded-oh-modal bg-oh-bar px-8 py-6 text-center text-oh-on-bar shadow-oh-card">
        {party.amount ? (
          <>
            <span className="font-oh-display text-[44px] font-bold leading-none tabular-nums text-oh-gold">+{formatBerries(party.amount)}</span>
            <span className="text-[13px] font-semibold uppercase tracking-[0.16em] text-oh-bar-subtle">Berries</span>
          </>
        ) : null}
        <span className="mt-1 text-[17px] font-semibold">{party.title}</span>
      </div>
    </div>
  );
}

const PARTY_CSS = `
.pf-confetti span { animation-name: pf-fall; animation-timing-function: cubic-bezier(.2,.6,.4,1); animation-fill-mode: both; }
.pf-toast { animation: pf-toast 2.6s var(--oh-ease) both; }
@keyframes pf-fall {
  0% { opacity: 1; transform: translate(0, 0) rotate(0); }
  100% { opacity: 0; transform: translate(var(--drift), 100vh) rotate(calc(var(--rot) + 540deg)); }
}
@keyframes pf-toast {
  0% { opacity: 0; transform: scale(.8) translateY(12px); }
  12% { opacity: 1; transform: scale(1.04); }
  20% { transform: scale(1); }
  82% { opacity: 1; transform: scale(1); }
  100% { opacity: 0; transform: scale(.96) translateY(-8px); }
}
@media (prefers-reduced-motion: reduce) { .pf-confetti { display: none; } }
`;
