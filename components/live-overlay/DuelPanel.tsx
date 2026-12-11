"use client";

import { useEffect, useState } from "react";
import { ArrowLeftRight, Crown, Loader2, Repeat, RefreshCw, RotateCcw, SkipForward, Swords, Undo2, UserX, X } from "lucide-react";
import {
  DUEL_SIDE_META,
  createEmptyDuel,
  duelStatus,
  type DuelFighter,
  type DuelSide,
  type LiveOverlayDuel,
} from "@/lib/live-overlay/duel";
import type { LiveOverlayOrderQueue } from "@/lib/live-overlay/types";
import type { CounterActionResult } from "@/components/live-overlay/LiveCountersManager";

/**
 * Duelo 1vs1 en el Live Desk (pestaña Contadores).
 *   Lobby → los dos primeros de la fila; cada uno escribe su número en el chat
 *           (o lo pones aquí). Puedes cambiar a cualquiera por otra orden de la fila.
 *   Batalla → un botón por carta (poder en miles) a cada lado; "Pasar turno"
 *           cuando termina su sobre.
 *   Resultado → "Siguiente duelo" carga a los dos siguientes, o "Revancha" repite con los mismos.
 * Lo mismo está en el teclado (página "Ohara · Duelo").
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
      ? "Sin duelo"
      : duel.phase === "lobby"
        ? status.ready
          ? `Duelo #${duel.number} · listos para pelear`
          : `Duelo #${duel.number} · esperando números`
        : duel.phase === "fight"
          ? `Duelo #${duel.number} · ¡peleando!${status.turn ? ` Turno de ${DUEL_SIDE_META[status.turn].label}` : " · todos los sobres abiertos"}`
          : `Duelo #${duel.number} · terminado`;

  const missing = [duel.a, duel.b].filter((f): f is DuelFighter => Boolean(f) && f!.target === null);

  return (
    <section className="flex flex-col gap-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
      {/* Encabezado */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto flex flex-col">
          <h2 className="flex items-center gap-2 text-base font-black text-slate-900">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[linear-gradient(135deg,#FF3B3B_50%,#2F7BFF_50%)] text-sm">
              ⚔️
            </span>
            Duelo 1vs1
          </h2>
          <span className="text-xs font-semibold text-slate-500">{phaseLabel}</span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={duel.active}
          disabled={busy("duel-active")}
          onClick={() => act({ action: "duel_active", active: !duel.active }, "duel-active")}
          className={`flex items-center gap-3 rounded-2xl border px-3 py-2 text-left transition disabled:opacity-60 ${
            duel.active ? "border-rose-300 bg-rose-50" : "border-slate-200 bg-slate-50"
          }`}
        >
          <span className="flex flex-col">
            <span className="text-sm font-bold text-slate-900">{duel.active ? "En el stream" : "Oculto"}</span>
            <span className="text-[11px] text-slate-500">
              {duel.active ? "Barra compacta, no tapa nada" : "Al prenderlo carga a los 2 primeros"}
            </span>
          </span>
          <span aria-hidden className={`relative h-7 w-12 shrink-0 rounded-full transition ${duel.active ? "bg-rose-500" : "bg-slate-300"}`}>
            <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${duel.active ? "left-[22px]" : "left-0.5"}`} />
          </span>
        </button>
      </div>

      {duel.phase === "idle" ? (
        <button
          type="button"
          disabled={busy("duel-next")}
          onClick={() => act({ action: "duel_next" }, "duel-next")}
          className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-slate-900 text-sm font-black text-white disabled:opacity-60"
        >
          {busy("duel-next") ? <Loader2 className="h-4 w-4 animate-spin" /> : <Swords className="h-4 w-4" />}
          Cargar duelo con los 2 primeros de la fila
        </button>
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
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!status.ready || busy("duel-start")}
                onClick={() => act({ action: "duel_start" }, "duel-start")}
                className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-rose-500 to-blue-600 px-4 text-base font-black text-white shadow disabled:opacity-40"
              >
                {busy("duel-start") ? <Loader2 className="h-5 w-5 animate-spin" /> : <Swords className="h-5 w-5" />}
                ¡Iniciar batalla!
              </button>
              <SmallButton icon={<ArrowLeftRight className="h-4 w-4" />} label="Voltear" loading={busy("duel-swap")} onClick={() => act({ action: "duel_swap" }, "duel-swap")} />
              <SmallButton icon={<RefreshCw className="h-4 w-4" />} label="Recargar fila" loading={busy("duel-reload")} onClick={() => act({ action: "duel_reload" }, "duel-reload")} />
              {!status.ready ? (
                <p className="w-full text-xs font-semibold text-amber-600">
                  {!duel.a || !duel.b
                    ? "Falta un peleador: entra solo con la siguiente compra, o elígelo de la fila."
                    : `Falta el número de ${missing.map((f) => `@${f.username}`).join(" y ")} (que lo escriba en el chat, solo el número).`}
                </p>
              ) : null}
            </div>
          ) : duel.phase === "fight" ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!status.turn || busy("duel-pack")}
                onClick={() => act({ action: "duel_pack" }, "duel-pack")}
                className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-slate-900 px-4 text-sm font-black text-white disabled:opacity-40"
              >
                {busy("duel-pack") ? <Loader2 className="h-4 w-4 animate-spin" /> : <SkipForward className="h-4 w-4" />}
                {status.turn ? `Pasar turno (terminó ${DUEL_SIDE_META[status.turn].label})` : "Sobres abiertos"}
              </button>
              <SmallButton icon={<Undo2 className="h-4 w-4" />} label="Deshacer" loading={busy("duel-undo")} disabled={!duel.log.length} onClick={() => act({ action: "duel_undo" }, "duel-undo")} />
              <button
                type="button"
                disabled={busy("duel-finish")}
                onClick={() => act({ action: "duel_finish" }, "duel-finish")}
                className={`flex h-12 items-center justify-center gap-2 rounded-2xl px-4 text-sm font-black transition disabled:opacity-60 ${
                  status.allOpened ? "animate-pulse bg-amber-400 text-slate-900" : "bg-amber-100 text-amber-900"
                }`}
              >
                {busy("duel-finish") ? <Loader2 className="h-4 w-4 animate-spin" /> : <Crown className="h-4 w-4" />}
                Finalizar batalla
              </button>
              {confirm === "cancel" ? (
                <ConfirmRow
                  text="¿Reiniciar la batalla? Se borran los puntos y vuelven al lobby los mismos dos con sus números (no se despacha nada)."
                  onYes={() => act({ action: "duel_cancel" }, "duel-cancel")}
                  onNo={() => setConfirm(null)}
                />
              ) : (
                <button type="button" onClick={() => setConfirm("cancel")} className="text-xs font-semibold text-slate-400 underline">
                  Reiniciar batalla
                </button>
              )}
              <p className="w-full text-xs text-slate-500">
                &quot;Finalizar&quot; anuncia al ganador y despacha las órdenes de los dos.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <ResultRow duel={duel} />
              <button
                type="button"
                disabled={busy("duel-rematch")}
                onClick={() => act({ action: "duel_rematch" }, "duel-rematch")}
                className="flex h-11 items-center justify-center gap-2 rounded-2xl bg-amber-400 px-4 text-sm font-black text-slate-900 transition disabled:opacity-60"
              >
                {busy("duel-rematch") ? <Loader2 className="h-4 w-4 animate-spin" /> : <Repeat className="h-4 w-4" />}
                Revancha (mismos peleadores)
              </button>
              <p className="text-xs text-slate-500">
                Vuelven al lobby con sus números (los pueden cambiar en el chat) y los puntos en cero. Sus órdenes ya salieron de la fila.
              </p>
            </div>
          )}

          {/* Siguiente duelo / reiniciar */}
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
            {duel.phase === "fight" && confirm === "next" ? (
              <ConfirmRow
                text="Hay una batalla en curso. ¿Saltar al siguiente duelo sin despachar a estos dos?"
                onYes={() => act({ action: "duel_next", force: true }, "duel-next")}
                onNo={() => setConfirm(null)}
              />
            ) : (
              <button
                type="button"
                disabled={busy("duel-next")}
                onClick={() => (duel.phase === "fight" ? setConfirm("next") : act({ action: "duel_next" }, "duel-next"))}
                className={`flex h-11 flex-1 items-center justify-center gap-2 rounded-2xl px-4 text-sm font-black transition disabled:opacity-60 ${
                  duel.phase === "result" ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-700"
                }`}
              >
                {busy("duel-next") ? <Loader2 className="h-4 w-4 animate-spin" /> : <SkipForward className="h-4 w-4" />}
                Siguiente duelo
              </button>
            )}
            {confirm === "reset" ? (
              <ConfirmRow text="¿Quitar el duelo? (no toca la fila)" onYes={() => act({ action: "duel_reset" }, "duel-reset")} onNo={() => setConfirm(null)} />
            ) : (
              <SmallButton icon={<RotateCcw className="h-4 w-4" />} label="Quitar" loading={busy("duel-reset")} onClick={() => setConfirm("reset")} />
            )}
          </div>
        </>
      )}

      {error ? (
        <p className="flex items-center gap-2 rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">
          <X className="h-4 w-4 shrink-0" />
          {error}
        </p>
      ) : null}
    </section>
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
  const [target, setTarget] = useState(fighter?.target?.toString() ?? "");
  useEffect(() => setTarget(fighter?.target?.toString() ?? ""), [fighter?.target, fighter?.orderId]);
  const won = duel.phase === "result" && duel.result?.winner === side;

  return (
    <div
      className={`flex flex-col gap-3 rounded-2xl border-2 p-3 transition ${myTurn ? "shadow-lg" : ""}`}
      style={{ borderColor: myTurn || won ? meta.hex : `${meta.hex}55`, background: `${meta.hex}0D` }}
    >
      <div className="flex items-center gap-3">
        {fighter?.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={fighter.avatarUrl} alt="" className="h-11 w-11 shrink-0 rounded-full object-cover" style={{ boxShadow: `0 0 0 3px ${meta.hex}` }} />
        ) : (
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-lg font-black text-white" style={{ background: meta.hex }}>
            {fighter ? fighter.username.slice(0, 1).toUpperCase() : "?"}
          </span>
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-[11px] font-black uppercase tracking-wide" style={{ color: meta.hex }}>
            {meta.label}
            {myTurn ? " · su turno" : ""}
            {won ? " · ¡ganó!" : ""}
          </span>
          <span className="truncate text-sm font-black text-slate-900">{fighter ? `@${fighter.username}` : "Lugar vacío"}</span>
          {fighter ? <span className="truncate text-[11px] text-slate-500">{fighter.detail}</span> : null}
        </div>
        {!lobby && fighter ? (
          <div className="flex flex-col items-end">
            <span className="text-3xl font-black tabular-nums leading-none text-slate-900">{status.score[side]}</span>
            <span className="text-[11px] font-semibold text-slate-500">
              🎯 {fighter.target ?? "?"}
              {status.dist[side] !== null ? ` · a ${status.dist[side]}` : ""}
            </span>
          </div>
        ) : null}
      </div>

      {lobby ? (
        <>
          {fighter ? (
            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const n = target.trim() === "" ? null : Number(target);
                act({ action: "duel_target", side, target: n }, `duel-target-${side}`);
              }}
            >
              <span className="text-lg">🎯</span>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={999}
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                placeholder="Número"
                className="h-10 w-24 rounded-xl border border-slate-200 px-3 text-base font-black tabular-nums"
              />
              <button
                type="submit"
                disabled={busy(`duel-target-${side}`)}
                className="h-10 rounded-xl px-3 text-sm font-bold text-white disabled:opacity-60"
                style={{ background: meta.hex }}
              >
                {busy(`duel-target-${side}`) ? <Loader2 className="h-4 w-4 animate-spin" /> : "Guardar"}
              </button>
              <span className="text-[11px] text-slate-500">
                {fighter.target === null ? "o que lo escriba en el chat" : fighter.targetFrom === "chat" ? "💬 del chat" : "✋ a mano"}
              </span>
            </form>
          ) : null}
          <div className="flex items-center gap-2">
            <select
              value=""
              onChange={(e) => e.target.value && act({ action: "duel_seat", side, orderId: Number(e.target.value) }, `duel-seat-${side}`)}
              className="h-9 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-2 text-sm"
            >
              <option value="">{fighter ? "Cambiar por otra orden de la fila…" : "Elegir de la fila…"}</option>
              {candidates.map((c) => (
                <option key={c.orderId} value={c.orderId}>
                  {c.vip ? "👑 " : ""}@{c.username} · {c.quantity > 1 ? `${c.quantity}× ` : ""}
                  {c.productName}
                </option>
              ))}
            </select>
            {fighter ? (
              <button
                type="button"
                title="Vaciar lugar"
                disabled={busy(`duel-seat-${side}`)}
                onClick={() => act({ action: "duel_seat", side, orderId: null }, `duel-seat-${side}`)}
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-500"
              >
                <UserX className="h-4 w-4" />
              </button>
            ) : null}
          </div>
        </>
      ) : null}

      {fight && fighter ? (
        <div className="grid grid-cols-6 gap-1.5">
          {POINTS.map((p) => (
            <button
              key={p}
              type="button"
              disabled={busy(`duel-pts-${side}-${p}`)}
              onClick={() => act({ action: "duel_points", side, points: p }, `duel-pts-${side}-${p}`)}
              className="h-11 rounded-xl text-base font-black tabular-nums text-white transition active:scale-95 disabled:opacity-60"
              style={{ background: myTurn ? meta.hex : `${meta.hex}88` }}
            >
              +{p}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function ResultRow({ duel }: { duel: LiveOverlayDuel }) {
  const r = duel.result;
  if (!r) return null;
  const winner = r.winner ? duel[r.winner] : null;
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-amber-50 px-4 py-3">
      <Crown className="h-6 w-6 text-amber-500" />
      <div className="flex flex-col">
        <span className="text-base font-black text-slate-900">
          {r.winner && winner ? `Ganó @${winner.username} (${DUEL_SIDE_META[r.winner].label})` : "¡Empate!"}
        </span>
        <span className="text-xs text-slate-600">
          Rojo {r.score.a} (a {r.distance.a}) · Azul {r.score.b} (a {r.distance.b}) · órdenes despachadas
        </span>
      </div>
    </div>
  );
}

function SmallButton({
  icon,
  label,
  onClick,
  loading,
  disabled,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  loading?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={loading || disabled}
      onClick={onClick}
      className="flex h-12 items-center gap-1.5 rounded-2xl bg-slate-100 px-3 text-sm font-bold text-slate-700 disabled:opacity-40"
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : icon}
      {label}
    </button>
  );
}

function ConfirmRow({ text, onYes, onNo }: { text: string; onYes: () => void; onNo: () => void }) {
  return (
    <div className="flex w-full flex-wrap items-center gap-2 rounded-xl bg-rose-50 px-3 py-2">
      <span className="mr-auto text-xs font-semibold text-rose-800">{text}</span>
      <button type="button" onClick={onYes} className="h-8 rounded-lg bg-rose-600 px-3 text-xs font-bold text-white">
        Sí
      </button>
      <button type="button" onClick={onNo} className="h-8 rounded-lg bg-white px-3 text-xs font-bold text-slate-700">
        No
      </button>
    </div>
  );
}
