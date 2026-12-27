"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Copy, Crown, Link2, X } from "lucide-react";
import { chestApi, errorText, score } from "@/components/juegos/studio/shared";
import {
  STUDIO_TD,
  STUDIO_TH,
  STUDIO_TR,
  StudioBadge,
  StudioBanner,
  StudioButton,
  StudioCard,
  StudioCardHeader,
  StudioEmpty,
  StudioField,
  StudioIconButton,
  StudioInput,
  StudioPage,
  StudioSegmented,
  StudioTable,
} from "@/components/studio/ui";
import type { GameLink } from "@/lib/chests";
import { GAMES, GAME_KEYS, isTableGame, playHref, type GameKey } from "@/lib/chests/rules";
import { SHOP_TZ } from "@/lib/time/shopZone";

/** Solo los juegos de una persona: las mesas se prueban con la mesa de prueba. */
const SOLO = GAME_KEYS.filter((game) => !isTableGame(game));
const hrefOf = (link: GameLink) => `${window.location.origin}${playHref(link)}`;
const when = (iso: string) => new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: SHOP_TZ }).format(new Date(iso));

/**
 * Studio → Juegos → Links (dueño 2026-12-26: «generar juegos sin necesidad de tener un usuario»): cada link es UNA partida que juega quien
 * lo tenga, a cualquier hora y sin importar qué juego está abierto. No da Berries ni cartas físicas. lib/chests `createGameLinks`.
 */
export default function LinksClient() {
  const [links, setLinks] = useState<GameLink[] | null>(null);
  const [game, setGame] = useState<GameKey>(SOLO[0]);
  const [count, setCount] = useState(1);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fresh, setFresh] = useState<number[]>([]);
  const [copied, setCopied] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLinks((await chestApi<{ links: GameLink[] }>("?links=1")).links);
    } catch (e) {
      setError(errorText(e));
    }
  }, []);
  useEffect(() => {
    void load();
    const timer = window.setInterval(() => document.visibilityState === "visible" && void load(), 15_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const copy = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(key);
    window.setTimeout(() => setCopied((now) => (now === key ? null : now)), 1800);
  };

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const { made } = await chestApi<{ made: GameLink[] }>("", { op: "link_create", game, count, name });
      setFresh(made.map((m) => m.id));
      setLinks((prev) => [...made.reverse(), ...(prev ?? [])]);
      await copy("new", made.map(hrefOf).join("\n"));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const cancel = async (link: GameLink) => {
    setError(null);
    try {
      await chestApi("", { op: "remove", id: link.id });
      setLinks((prev) => prev?.map((l) => (l.id === link.id ? { ...l, voided: true } : l)) ?? null);
    } catch (e) {
      setError(errorText(e));
    }
  };

  const made = (links ?? []).filter((l) => fresh.includes(l.id));
  // Ranking de los links del juego elegido (dueño 2026-12-26: «quiero que los links generen ranking»). Empate = mismo lugar.
  const ranked = (links ?? []).filter((l) => l.game === game && !l.voided && l.status !== "READY").sort((a, b) => b.keys - a.keys || a.createdAt.localeCompare(b.createdAt));
  const placeOf = (i: number) => ranked.findIndex((l) => l.keys === ranked[i].keys) + 1;
  return (
    <StudioPage>
      {error ? <StudioBanner tone="danger">{error}</StudioBanner> : null}
      <StudioCard>
        <StudioCardHeader title="Generar links" description="Quien tenga el link juega una partida, a cualquier hora, aunque el juego abierto sea otro. No da Berries ni cartas." />
        <div className="flex flex-col gap-4 p-4">
          <StudioSegmented className="self-start" value={game} onChange={setGame} options={SOLO.map((value) => ({ value, label: GAMES[value].name.es }))} />
          <div className="grid gap-3 sm:grid-cols-[120px_minmax(0,1fr)_auto] sm:items-end">
            <StudioField label="Cuántos">
              <StudioInput type="number" inputMode="numeric" min={1} max={20} value={count} onChange={(e) => setCount(Math.min(20, Math.max(1, Math.floor(Number(e.target.value)) || 1)))} />
            </StudioField>
            <StudioField label="Nombre (opcional)" hint="Así sale en la tabla del live. Con varios se numeran.">
              <StudioInput value={name} maxLength={40} placeholder="Invitado" onChange={(e) => setName(e.target.value)} />
            </StudioField>
            <StudioButton variant="primary" className="h-10" disabled={busy} onClick={() => void create()}>
              <Link2 className="h-4 w-4" /> {count === 1 ? "Generar link" : `Generar ${count} links`}
            </StudioButton>
          </div>
          {made.length ? (
            <StudioBanner tone="success">
              {copied === "new" ? (made.length === 1 ? "Link copiado: pégalo donde quieras." : `${made.length} links copiados, uno por renglón.`) : "Listo."} Cada uno sirve una sola vez.
            </StudioBanner>
          ) : null}
        </div>
      </StudioCard>

      {ranked.length ? (
        <StudioCard>
          <StudioCardHeader title={`Ranking de los links · ${GAMES[game].name.es}`} description="Los que ya jugaron con un link. También cuentan en la tabla del live en «Jugar»." />
          <ol className="flex flex-col divide-y divide-st-border-soft">
            {ranked.slice(0, 20).map((link, i) => {
              const place = placeOf(i);
              return (
                <li key={link.id} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-st-muted font-st-mono text-[13px] font-semibold text-st-ink">
                    {place === 1 ? <Crown className="h-4 w-4 text-st-gold-ink" /> : place}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-st-ink">{link.name}</span>
                  {link.status === "PLAYING" ? <StudioBadge tone="warning">Jugando</StudioBadge> : null}
                  <span className="font-st-mono text-sm tabular-nums text-st-text">{score(link.game, link.keys)}</span>
                </li>
              );
            })}
          </ol>
        </StudioCard>
      ) : null}

      {links === null ? (
        <div className="h-40 animate-pulse rounded-st-lg bg-st-muted" />
      ) : links.length ? (
        <StudioTable minWidth={640}>
          <thead>
            <tr>
              <th className={STUDIO_TH}>Link</th>
              <th className={STUDIO_TH}>Juego</th>
              <th className={STUDIO_TH}>Cómo va</th>
              <th className={STUDIO_TH}>Hecho</th>
              <th className={STUDIO_TH} />
            </tr>
          </thead>
          <tbody>
            {links.map((link) => (
              <tr key={link.id} className={STUDIO_TR}>
                <td className={STUDIO_TD}>
                  <span className="font-medium text-st-ink">{link.name}</span>
                  {fresh.includes(link.id) ? <StudioBadge tone="success" className="ml-2">Nuevo</StudioBadge> : null}
                </td>
                <td className={STUDIO_TD}>{GAMES[link.game].name.es}</td>
                <td className={STUDIO_TD}>
                  {link.voided ? (
                    <StudioBadge>Cancelado</StudioBadge>
                  ) : link.status === "READY" ? (
                    <StudioBadge tone="info">Sin usar</StudioBadge>
                  ) : (
                    <span className="flex items-center gap-2">
                      <StudioBadge tone={link.status === "DONE" ? "neutral" : "warning"}>{link.status === "DONE" ? "Jugado" : "Jugando"}</StudioBadge>
                      <span className="font-st-mono tabular-nums text-st-text">{score(link.game, link.keys)}</span>
                    </span>
                  )}
                </td>
                <td className={`${STUDIO_TD} whitespace-nowrap text-st-subtle`}>{when(link.createdAt)}</td>
                <td className={`${STUDIO_TD} text-right`}>
                  {link.voided || link.status !== "READY" ? null : (
                    <span className="inline-flex gap-1">
                      <StudioIconButton label="Copiar link" onClick={() => void copy(String(link.id), hrefOf(link))}>
                        {copied === String(link.id) ? <Check className="h-4 w-4 text-st-ok-ink" /> : <Copy className="h-4 w-4" />}
                      </StudioIconButton>
                      <StudioIconButton label="Cancelar link" onClick={() => void cancel(link)}>
                        <X className="h-4 w-4" />
                      </StudioIconButton>
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </StudioTable>
      ) : (
        <StudioEmpty icon={Link2} title="Todavía no hay links" description="Genera uno y mándalo a quien quieras: no necesita cuenta." />
      )}
    </StudioPage>
  );
}
