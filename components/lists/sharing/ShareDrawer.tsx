"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Clock, Eye, HandCoins, Loader2, Mail, Pencil, ShieldCheck, Trash2, UserPlus, Users, X } from "lucide-react";
import BaseDrawer from "@/components/ui/BaseDrawer";
import { LIST_MEMBER_ROLES, ROLE_HINT, ROLE_LABEL, type ListMemberRole } from "@/lib/lists/roles";
import type { ListMemberView } from "@/lib/lists/sharing";

/**
 * «Compartir» de una carpeta (solo el dueño), como Google Drive (dueño 2026-12-20): correo EXACTO → se ve quién es →
 * permiso → «Invitar». La persona acepta en /lists. Abajo, quién tiene acceso: cambiar permiso o quitarlo.
 */

const ROLE_ICON: Record<ListMemberRole, typeof Eye> = { VIEW: Eye, SALES: HandCoins, EDIT: Pencil, ADMIN: ShieldCheck };

type Found = { name: string; image: string | null };

async function call(listId: number, init: RequestInit & { query?: string } = {}) {
  const res = await fetch(`/api/lists/${listId}/members${init.query ?? ""}`, {
    ...init,
    cache: "no-store",
    headers: init.body ? { "Content-Type": "application/json" } : undefined,
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(json?.error || `Error ${res.status}`);
  return json;
}

export function ShareDrawer({
  isOpen,
  onClose,
  listId,
  listName,
  isSale,
}: {
  isOpen: boolean;
  onClose: () => void;
  listId: number;
  listName: string;
  /** Carpeta de venta: se puede dar el permiso «Ventas». */
  isSale: boolean;
}) {
  const [members, setMembers] = useState<ListMemberView[] | null>(null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<ListMemberRole>("VIEW");
  const [found, setFound] = useState<Found | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const roles = LIST_MEMBER_ROLES.filter((r) => isSale || r !== "SALES");

  const load = useCallback(async () => {
    try {
      const json = await call(listId);
      setMembers(json.members ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cargar");
      setMembers([]);
    }
  }, [listId]);

  useEffect(() => {
    if (!isOpen) return;
    setEmail("");
    setFound(null);
    setError(null);
    setNotice(null);
    void load();
  }, [isOpen, load]);

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Algo salió mal");
    } finally {
      setBusy(null);
    }
  };

  const lookup = () =>
    run("lookup", async () => {
      const json = await call(listId, { method: "POST", body: JSON.stringify({ email, preview: true }) });
      setFound(json.user);
    });

  const invite = () =>
    run("invite", async () => {
      const json = await call(listId, { method: "POST", body: JSON.stringify({ email, role }) });
      setMembers(json.members ?? []);
      setNotice(
        json.already
          ? `${json.name} ahora es ${ROLE_LABEL[role]}.`
          : `Listo: ${json.name} verá la invitación en sus carpetas.`
      );
      setEmail("");
      setFound(null);
    });

  const changeRole = (userId: number, next: ListMemberRole) =>
    run(`role-${userId}`, async () => {
      const json = await call(listId, { method: "PATCH", body: JSON.stringify({ userId, role: next }) });
      setMembers(json.members ?? []);
    });

  const remove = (member: ListMemberView) => {
    const verb = member.status === "PENDING" ? "cancelar la invitación de" : "quitarle el acceso a";
    if (!window.confirm(`¿${verb[0].toUpperCase()}${verb.slice(1)} ${member.name}?`)) return;
    void run(`remove-${member.userId}`, async () => {
      const json = await call(listId, { method: "DELETE", query: `?userId=${member.userId}` });
      setMembers(json.members ?? []);
    });
  };

  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  return (
    <BaseDrawer isOpen={isOpen} onClose={onClose} desktopModal desktopMaxWidth="max-w-lg" maxHeight="90vh">
      <div className="flex max-h-[calc(90dvh-2.25rem)] flex-col overflow-y-auto md:max-h-[calc(85vh-1rem)]">
        {/* Encabezado */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 pb-4 pt-2 md:pt-5">
          <div className="flex min-w-0 flex-col">
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">Compartir</span>
            <h2 className="truncate text-lg font-bold text-slate-900">{listName}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Invitar */}
        <div className="flex flex-col gap-3 px-5 py-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold text-slate-800">Invitar por correo</span>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  inputMode="email"
                  autoComplete="off"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setFound(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && emailOk && !found) void lookup();
                  }}
                  placeholder="correo@ejemplo.com"
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-slate-400 focus:ring-4 focus:ring-slate-900/5"
                />
              </div>
              {!found ? (
                <button
                  type="button"
                  onClick={lookup}
                  disabled={!emailOk || busy !== null}
                  className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-40"
                >
                  {busy === "lookup" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Buscar
                </button>
              ) : null}
            </div>
            <span className="text-xs text-slate-500">Su correo completo, el de su cuenta de Ohara. Nadie ve la lista de usuarios.</span>
          </label>

          {found ? (
            <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3">
              <div className="flex items-center gap-3">
                <Avatar name={found.name} image={found.image} size={40} />
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-bold text-slate-900">{found.name}</span>
                  <span className="truncate text-xs text-slate-500">{email.trim()}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setFound(null)}
                  className="rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-white hover:text-slate-800"
                >
                  Cambiar
                </button>
              </div>

              <div className="grid gap-1.5">
                {roles.map((r) => {
                  const Icon = ROLE_ICON[r];
                  const active = role === r;
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRole(r)}
                      className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition ${
                        active ? "border-slate-900 bg-white shadow-sm" : "border-transparent hover:bg-white"
                      }`}
                    >
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                          active ? "bg-slate-900 text-white" : "bg-white text-slate-500 ring-1 ring-slate-200"
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="text-sm font-semibold text-slate-900">{ROLE_LABEL[r]}</span>
                        <span className="text-xs text-slate-500">{ROLE_HINT[r]}</span>
                      </span>
                      {active ? <Check className="h-4 w-4 shrink-0 text-slate-900" /> : null}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={invite}
                disabled={busy !== null}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-slate-900 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
              >
                {busy === "invite" ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
                Invitar como {ROLE_LABEL[role]}
              </button>
            </div>
          ) : null}

          {error ? <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p> : null}
          {notice ? <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{notice}</p> : null}
        </div>

        {/* Con acceso */}
        <div className="flex flex-col gap-2 border-t border-slate-100 px-5 py-4">
          <span className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <Users className="h-4 w-4 text-slate-400" /> Con acceso
          </span>
          <div className="flex items-center gap-3 rounded-xl px-1 py-1.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">Tú</span>
            <span className="flex-1 text-sm font-medium text-slate-700">Tú</span>
            <span className="text-xs font-semibold text-slate-400">Dueño</span>
          </div>
          {members === null ? (
            <p className="flex items-center gap-2 px-1 py-2 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
            </p>
          ) : members.length === 0 ? (
            <p className="px-1 py-2 text-sm text-slate-500">Nadie más todavía.</p>
          ) : (
            members.map((m) => (
              <div key={m.userId} className="flex items-center gap-3 rounded-xl px-1 py-1.5">
                <Avatar name={m.name} image={m.image} size={36} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-semibold text-slate-900">{m.name}</span>
                  <span className="flex items-center gap-1.5 truncate text-xs text-slate-500">
                    {m.status === "PENDING" ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-1.5 py-px font-semibold text-amber-700 ring-1 ring-amber-200">
                        <Clock className="h-3 w-3" /> Pendiente
                      </span>
                    ) : null}
                    <span className="truncate">{m.email}</span>
                  </span>
                </span>
                <select
                  value={m.role}
                  disabled={busy !== null}
                  onChange={(e) => changeRole(m.userId, e.target.value as ListMemberRole)}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-700 outline-none transition hover:border-slate-300 focus:border-slate-400"
                  aria-label={`Permiso de ${m.name}`}
                >
                  {LIST_MEMBER_ROLES.filter((r) => isSale || r !== "SALES" || m.role === "SALES").map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABEL[r]}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => remove(m)}
                  disabled={busy !== null}
                  className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                  aria-label={`Quitar a ${m.name}`}
                  title={m.status === "PENDING" ? "Cancelar invitación" : "Quitar acceso"}
                >
                  {busy === `remove-${m.userId}` ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                </button>
              </div>
            ))
          )}
        </div>

        <p className="border-t border-slate-100 px-5 py-3 text-xs leading-relaxed text-slate-500">
          Solo tú puedes borrar la carpeta, compartirla y elegir la cuenta de Mercado Pago: el dinero de las ventas
          siempre llega a ti.
        </p>
      </div>
    </BaseDrawer>
  );
}

export function Avatar({ name, image, size }: { name: string; image: string | null; size: number }) {
  return image ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={image} alt="" style={{ width: size, height: size }} className="shrink-0 rounded-full object-cover ring-1 ring-slate-200" />
  ) : (
    <span
      style={{ width: size, height: size }}
      className="flex shrink-0 items-center justify-center rounded-full bg-slate-200 text-xs font-bold uppercase text-slate-600"
    >
      {name.trim().slice(0, 1) || "?"}
    </span>
  );
}
