"use client";

import { useEffect, useState } from "react";
import { ArrowLeftRight, Crown, Loader2, Repeat, RefreshCw, RotateCcw, SkipForward, Swords, Undo2, UserX } from "lucide-react";
import {
  DUEL_POINTS_MAX,
  DUEL_SIDE_META,
  createEmptyDuel,
  duelStatus,
  type DuelFighter,
  type DuelSide,
  type LiveOverlayDuel,
} from "@/lib/live-overlay/duel";
import type { LiveOverlayOrderQueue } from "@/lib/live-overlay/types";
import type { CounterActionResult } from "@/components/live-overlay/LiveCountersManager";
import {
  StudioBadge,
  StudioBanner,
  StudioButton,
  StudioCard,
  StudioIconButton,
  StudioInput,
  StudioSelect,
} from "@/components/studio/ui";

/**
 * Duelo 1vs1 (Juegos → Duelo 1vs1):
 *   1. Cargar a los 2 primeros de la fila (o elegir a mano).
 *   2. Cada jugador pone su número objetivo (desde el chat o a mano).
 *   3. Iniciar batalla → sumar puntos (carta por carta con +1…+12, o escribir la
 *      suma que ya hiciste y Enter) → pasar turno → finalizar.
 */

type RunAction = (payload: Record<string, unknown>, loadingKey: string) => Promise<CounterActionResult>;

const POINTS = Array.from({ length: 12 }, (_, i) => i + 1);

export default function DuelPanel({
  duel: rawDuel,
  queue,
  runAction,
  actionLoading,
  variant,
}: {
  duel: LiveOverlayDuel | null;
  queue: LiveOverlayOrderQueue | null;
  runAction: RunAction;
  actionLoading: string | null;
  variant: "desktop" | "mobile";
}) {
  const duel = rawDuel ?? createEmptyDuel();
  const status = duelStatus(duel);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<"cancel" | "next" | "reset" | null>(null);

  const act = async (payload: Record<string, unknown>, key: string) => {
    setError(null);
    setConfirm(null);
    const result = await runAction(payload, key);
    if (!result.ok) setError(result.error ?? "No se pudo guardar el cambio");
    return result.ok;
  };

  const busy = (key: string) => actionLoading === key;
  const candidates = queue ? [queue.current, ...queue.next].filter((x): x is NonNullable<typeof x> => Boolean(x)) : [];
  const seatedIds = new Set([duel.a?.orderId, duel.b?.orderId]);

  const phaseLabel =
    duel.phase === "idle"
      ? "Listo para empezar"
      : duel.phase === "lobby"
        ? status.ready
          ? `Duelo #${duel.number} · listos para pelear`
          : `Duelo #${duel.number} · esperando números`
        : duel.phase === "fight"
          ? `Duelo #${duel.number} · en combate${status.turn ? ` · turno de ${DUEL_SIDE_META[status.turn].label}` : " · sobres abiertos"}`
          : `Duelo #${duel.number} · terminado`;

  const missing = [duel.a, duel.b].filter((f): f is DuelFighter => Boolean(f) && f!.target === null);

  return (
    <StudioCard className="w-full">
      {/* Encabezado estándar de juego */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-st-border-soft px-4 py-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[linear-gradient(135deg,#FF3B3B_50%,#2F7BFF_50%)] text-sm">
            ⚔️
          </span>
          <div className="flex min-w-0 flex-col">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-st-ink">Duelo 1vs1</h2>
              <StudioBadge tone={duel.active ? "success" : "neutral"} dot>
                {duel.active ? "En pantalla" : "Oculto"}
              </StudioBadge>
            </div>
            <span className="truncate text-xs text-st-subtle">{phaseLabel}</span>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={duel.active}
          disabled={busy("duel-active")}
          onClick={() => act({ action: "duel_active", active: !duel.active }, "duel-active")}
          className={`flex items-center gap-3 rounded-lg border px-3 py-1.5 text-left transition-colors disabled:opacity-50 ${
            duel.active ? "border-st-ok-line bg-st-ok-soft/70" : "border-st-border bg-st-hover hover:border-st-subtle/40"
          }`}
        >
          <span className="text-xs font-medium text-st-text">
            {duel.active ? "Visible en OBS" : "Mostrar en OBS"}
          </span>
          <span aria-hidden className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${duel.active ? "bg-st-ok-strong" : "bg-st-faint/50"}`}>
            <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-st-surface shadow-sm transition-all ${duel.active ? "left-[18px]" : "left-0.5"}`} />
          </span>
        </button>
      </div>

      {/* Guía rápida paso a paso */}
      <div className="border-b border-st-border-soft bg-st-hover/80 px-4 py-2 text-xs text-st-subtle">
        <b className="font-medium text-st-text">Cómo funciona:</b> 1) Carga a los 2 primeros de la fila · 2) Cada quien dice su número objetivo (lo detecta del chat o escríbelo) · 3) Inicia batalla, suma puntos por carta y finaliza para anunciar al ganador y despachar sus órdenes.
      </div>

      {/* Cuerpo */}
      <div className="flex flex-col gap-4 p-4">
        {duel.phase === "idle" ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-st-border bg-st-hover/50 px-4 py-8 text-center">
            <p className="max-w-md text-xs text-st-subtle">
              Al cargar el duelo se toman automáticamente los dos primeros compradores pendientes en tu fila (o puedes cambiarlos antes de iniciar).
            </p>
            <StudioButton
              variant="primary"
              size="lg"
              disabled={busy("duel-next")}
              onClick={() => act({ action: "duel_next" }, "duel-next")}
            >
              {busy("duel-next") ? <Loader2 className="h-4 w-4 animate-spin" /> : <Swords className="h-4 w-4" />}
              Cargar duelo con los 2 primeros de la fila
            </StudioButton>
          </div>
        ) : (
          <>
            {/* Peleadores */}
            <div className={`grid gap-3 ${variant === "desktop" ? "grid-cols-2" : "grid-cols-1"}`}>
              {(["a", "b"] as const).map((side) => (
                <FighterCard
                  key={side}
                  side={side}
                  duel={duel}
                  status={status}
                  candidates={candidates.filter((c) => !seatedIds.has(c.orderId) || duel[side]?.orderId === c.orderId)}
                  busy={busy}
                  act={act}
                />
              ))}
            </div>

            {/* Acciones por fase */}
            {duel.phase === "lobby" ? (
              <div className="flex flex-col gap-2.5">
                {!status.ready ? (
                  <StudioBanner tone="warning">
                    {!duel.a || !duel.b
                      ? "Falta un peleador: entra solo con la siguiente compra, o elígelo desde la lista de arriba."
                      : `Falta el número objetivo de ${missing.map((f) => `@${f.username}`).join(" y ")} (pídeles que escriban solo el número en el chat, o captúralo arriba).`}
                  </StudioBanner>
                ) : null}
                <div className="flex flex-wrap items-center gap-2">
                  <StudioButton
                    variant="primary"
                    size="lg"
                    disabled={!status.ready || busy("duel-start")}
                    onClick={() => act({ action: "duel_start" }, "duel-start")}
                    className="flex-1"
                  >
                    {busy("duel-start") ? <Loader2 className="h-4 w-4 animate-spin" /> : <Swords className="h-4 w-4" />}
                    Iniciar batalla
                  </StudioButton>
                  <StudioButton variant="secondary" size="lg" disabled={busy("duel-swap")} onClick={() => act({ action: "duel_swap" }, "duel-swap")}>
                    {busy("duel-swap") ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowLeftRight className="h-4 w-4" />}
                    Voltear lados
                  </StudioButton>
                  <StudioButton variant="secondary" size="lg" disabled={busy("duel-reload")} onClick={() => act({ action: "duel_reload" }, "duel-reload")}>
                    {busy("duel-reload") ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                    Recargar fila
                  </StudioButton>
                </div>
              </div>
            ) : duel.phase === "fight" ? (
              <div className="flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <StudioButton
                    variant="primary"
                    size="lg"
                    disabled={!status.turn || busy("duel-pack")}
                    onClick={() => act({ action: "duel_pack" }, "duel-pack")}
                    className="flex-1"
                  >
                    {busy("duel-pack") ? <Loader2 className="h-4 w-4 animate-spin" /> : <SkipForward className="h-4 w-4" />}
                    {status.turn ? `Pasar turno (terminó ${DUEL_SIDE_META[status.turn].label})` : "Todos los sobres abiertos"}
                  </StudioButton>
                  <StudioButton
                    variant="secondary"
                    size="lg"
                    disabled={!duel.log.length || busy("duel-undo")}
                    onClick={() => act({ action: "duel_undo" }, "duel-undo")}
                  >
                    {busy("duel-undo") ? <Loader2 className="h-4 w-4 animate-spin" /> : <Undo2 className="h-4 w-4" />}
                    Deshacer
                  </StudioButton>
                  <StudioButton
                    variant={status.allOpened ? "primary" : "secondary"}
                    size="lg"
                    disabled={busy("duel-finish")}
                    onClick={() => act({ action: "duel_finish" }, "duel-finish")}
                  >
                    {busy("duel-finish") ? <Loader2 className="h-4 w-4 animate-spin" /> : <Crown className="h-4 w-4" />}
                    Finalizar batalla
                  </StudioButton>
                </div>
                {confirm === "cancel" ? (
                  <ConfirmRow
                    text="¿Reiniciar la batalla? Se borran los puntos y vuelven al lobby los mismos dos con sus números (no se despacha nada)."
                    onYes={() => act({ action: "duel_cancel" }, "duel-cancel")}
                    onNo={() => setConfirm(null)}
                  />
                ) : (
                  <div className="flex items-center justify-between gap-2 text-xs text-st-subtle">
                    <span>“Finalizar batalla” anuncia al ganador en pantalla y despacha ambas órdenes.</span>
                    <button type="button" onClick={() => setConfirm("cancel")} className="shrink-0 font-medium text-st-subtle underline hover:text-st-ink">
                      Reiniciar batalla
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <ResultRow duel={duel} />
                <div className="flex flex-wrap items-center gap-2">
                  <StudioButton
                    variant="secondary"
                    size="lg"
                    disabled={busy("duel-rematch")}
                    onClick={() => act({ action: "duel_rematch" }, "duel-rematch")}
                    className="flex-1"
                  >
                    {busy("duel-rematch") ? <Loader2 className="h-4 w-4 animate-spin" /> : <Repeat className="h-4 w-4" />}
                    Revancha (mismos peleadores)
                  </StudioButton>
                </div>
              </div>
            )}

            {/* Pie de acciones */}
            <div className="flex flex-wrap items-center gap-2 border-t border-st-border-soft pt-3">
              {duel.phase === "fight" && confirm === "next" ? (
                <ConfirmRow
                  text="Hay una batalla en curso. ¿Saltar al siguiente duelo sin despachar a estos dos?"
                  onYes={() => act({ action: "duel_next", force: true }, "duel-next")}
                  onNo={() => setConfirm(null)}
                />
              ) : (
                <StudioButton
                  variant={duel.phase === "result" ? "primary" : "secondary"}
                  size="md"
                  disabled={busy("duel-next")}
                  onClick={() => (duel.phase === "fight" ? setConfirm("next") : act({ action: "duel_next" }, "duel-next"))}
                  className="flex-1"
                >
                  {busy("duel-next") ? <Loader2 className="h-4 w-4 animate-spin" /> : <SkipForward className="h-4 w-4" />}
                  Siguiente duelo
                </StudioButton>
              )}
              {confirm === "reset" ? (
                <ConfirmRow text="¿Quitar el duelo? (no toca la fila)" onYes={() => act({ action: "duel_reset" }, "duel-reset")} onNo={() => setConfirm(null)} />
              ) : (
                <StudioButton variant="ghost" size="md" disabled={busy("duel-reset")} onClick={() => setConfirm("reset")}>
                  <RotateCcw className="h-3.5 w-3.5" /> Quitar duelo
                </StudioButton>
              )}
            </div>
          </>
        )}

        {error ? (
          <StudioBanner tone="danger" onDismiss={() => setError(null)}>
            {error}
          </StudioBanner>
        ) : null}
      </div>
    </StudioCard>
  );
}

function FighterCard({
  side,
  duel,
  status,
  candidates,
  busy,
  act,
}: {
  side: DuelSide;
  duel: LiveOverlayDuel;
  status: ReturnType<typeof duelStatus>;
  candidates: NonNullable<LiveOverlayOrderQueue["current"]>[];
  busy: (key: string) => boolean;
  act: (payload: Record<string, unknown>, key: string) => Promise<boolean>;
}) {
  const fighter = duel[side];
  const meta = DUEL_SIDE_META[side];
  const lobby = duel.phase === "lobby";
  const fight = duel.phase === "fight";
  const myTurn = fight && status.turn === side;
  // Escribir la suma directo (más rápido que tocar carta por carta).
  const [typed, setTyped] = useState("");
  const typedPoints = Number(typed);
  const typedOk = Number.isInteger(typedPoints) && typedPoints >= 1 && typedPoints <= DUEL_POINTS_MAX;
  const addTyped = async () => {
    if (!typedOk) return;
    if (await act({ action: "duel_points", side, points: typedPoints }, `duel-pts-${side}-typed`)) setTyped("");
  };
  const [target, setTarget] = useState(fighter?.target?.toString() ?? "");
  useEffect(() => setTarget(fighter?.target?.toString() ?? ""), [fighter?.target, fighter?.orderId]);
  const won = duel.phase === "result" && duel.result?.winner === side;

  return (
    <div
      className="flex flex-col overflow-hidden rounded-xl border bg-st-surface transition-colors"
      style={{ borderColor: myTurn || won ? meta.hex : "rgb(var(--st-border))" }}
    >
      {/* Banda de equipo */}
      <div
        className="flex items-center justify-between px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide"
        style={{ background: `${meta.hex}14`, color: meta.hex }}
      >
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full" style={{ background: meta.hex }} />
          {meta.label}
          {myTurn ? " · su turno" : ""}
          {won ? " · ganador" : ""}
        </span>
        {!lobby && fighter ? (
          <span className="tabular-nums text-st-subtle">
            Meta: <b className="text-st-ink">{fighter.target ?? "?"}</b>
            {status.dist[side] !== null ? ` (a ${status.dist[side]})` : ""}
          </span>
        ) : null}
      </div>

      <div className="flex flex-col gap-3 p-3.5">
        <div className="flex items-center gap-3">
          {fighter?.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={fighter.avatarUrl} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover ring-2" style={{ ["--tw-ring-color" as string]: meta.hex }} />
          ) : (
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white" style={{ background: meta.hex }}>
              {fighter ? fighter.username.slice(0, 1).toUpperCase() : "?"}
            </span>
          )}
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-sm font-semibold text-st-ink">
              {fighter ? `@${fighter.username}` : "Lugar vacío"}
            </span>
            {fighter ? <span className="truncate text-xs text-st-subtle">{fighter.detail}</span> : null}
          </div>
          {!lobby && fighter ? (
            <span className="text-3xl font-semibold tabular-nums leading-none text-st-ink">{status.score[side]}</span>
          ) : null}
        </div>

        {lobby ? (
          <>
            {fighter ? (
              <form
                className="flex flex-wrap items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const n = target.trim() === "" ? null : Number(target);
                  act({ action: "duel_target", side, target: n }, `duel-target-${side}`);
                }}
              >
                <StudioInput
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={999}
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                  placeholder="Objetivo"
                  className="w-24 font-semibold tabular-nums"
                />
                <StudioButton type="submit" variant="primary" size="md" disabled={busy(`duel-target-${side}`)}>
                  {busy(`duel-target-${side}`) ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Guardar"}
                </StudioButton>
                <span className="text-[11px] text-st-subtle">
                  {fighter.target === null ? "o desde el chat" : fighter.targetFrom === "chat" ? "del chat" : "manual"}
                </span>
              </form>
            ) : null}
            <div className="flex items-center gap-1.5">
              <StudioSelect
                value=""
                onChange={(e) => e.target.value && act({ action: "duel_seat", side, orderId: Number(e.target.value) }, `duel-seat-${side}`)}
                className="min-w-0 flex-1 text-xs"
              >
                <option value="">{fighter ? "Cambiar por otra orden de la fila…" : "Elegir de la fila…"}</option>
                {candidates.map((c) => (
                  <option key={c.orderId} value={c.orderId}>
                    {c.vip ? "👑 " : ""}@{c.username} · {c.quantity > 1 ? `${c.quantity}× ` : ""}
                    {c.productName}
                  </option>
                ))}
              </StudioSelect>
              {fighter ? (
                <StudioIconButton
                  label="Vaciar lugar"
                  variant="secondary"
                  size="icon"
                  disabled={busy(`duel-seat-${side}`)}
                  onClick={() => act({ action: "duel_seat", side, orderId: null }, `duel-seat-${side}`)}
                >
                  <UserX className="h-4 w-4" />
                </StudioIconButton>
              ) : null}
            </div>
          </>
        ) : null}

        {fight && fighter ? (
          <form
            className="flex items-center gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              void addTyped();
            }}
          >
            <StudioInput
              type="number"
              inputMode="numeric"
              min={1}
              max={DUEL_POINTS_MAX}
              value={typed}
              onChange={(e) => setTyped(e.target.value.replace(/\D/g, "").slice(0, 3))}
              placeholder="Escribe la suma"
              aria-label={`Sumar puntos a ${meta.label}`}
              className="min-w-0 flex-1 font-semibold tabular-nums"
            />
            <button
              type="submit"
              disabled={!typedOk || busy(`duel-pts-${side}-typed`)}
              className="h-10 shrink-0 rounded-lg px-4 text-sm font-semibold tabular-nums text-white transition active:scale-95 disabled:opacity-40"
              style={{ background: meta.hex }}
            >
              {busy(`duel-pts-${side}-typed`) ? <Loader2 className="h-4 w-4 animate-spin" /> : typedOk ? `+${typedPoints}` : "Sumar"}
            </button>
          </form>
        ) : null}

        {fight && fighter ? (
          <div className="grid grid-cols-6 gap-1.5">
            {POINTS.map((p) => (
              <button
                key={p}
                type="button"
                disabled={busy(`duel-pts-${side}-${p}`)}
                onClick={() => act({ action: "duel_points", side, points: p }, `duel-pts-${side}-${p}`)}
                className="h-10 rounded-lg text-sm font-semibold tabular-nums text-white transition active:scale-95 disabled:opacity-50"
                style={{ background: myTurn ? meta.hex : `${meta.hex}85` }}
              >
                +{p}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function ResultRow({ duel }: { duel: LiveOverlayDuel }) {
  const r = duel.result;
  if (!r) return null;
  const winner = r.winner ? duel[r.winner] : null;
  return (
    <div className="flex items-center gap-3 rounded-xl border border-st-warn-line bg-st-warn-soft/80 px-4 py-3">
      <Crown className="h-5 w-5 shrink-0 text-st-warn-ink" />
      <div className="flex flex-col">
        <span className="text-sm font-semibold text-st-ink">
          {r.winner && winner ? `Ganó @${winner.username} (${DUEL_SIDE_META[r.winner].label})` : "Empate"}
        </span>
        <span className="text-xs tabular-nums text-st-subtle">
          Rojo {r.score.a} (a {r.distance.a}) · Azul {r.score.b} (a {r.distance.b}) · órdenes despachadas
        </span>
      </div>
    </div>
  );
}

function ConfirmRow({ text, onYes, onNo }: { text: string; onYes: () => void; onNo: () => void }) {
  return (
    <div className="flex w-full flex-wrap items-center gap-2 rounded-lg border border-st-live-line bg-st-live-soft px-3 py-2">
      <span className="mr-auto text-xs font-medium text-st-live-ink">{text}</span>
      <StudioButton variant="danger" size="xs" onClick={onYes}>
        Sí
      </StudioButton>
      <StudioButton variant="secondary" size="xs" onClick={onNo}>
        No
      </StudioButton>
    </div>
  );
}
