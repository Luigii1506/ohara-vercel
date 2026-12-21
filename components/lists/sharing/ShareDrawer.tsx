"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Clock, Eye, HandCoins, Loader2, Mail, Pencil, ShieldCheck, Trash2, UserPlus, Users } from "lucide-react";
import { Badge, Button, Eyebrow, IconButton, ResponsiveModal, Skeleton } from "@/components/oh";
import { cn } from "@/lib/utils";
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
    <ResponsiveModal
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      size="sm"
      title={
        <span className="flex min-w-0 flex-col gap-1.5">
          <Eyebrow className="font-oh-sans">Compartir</Eyebrow>
          <span className="block truncate">{listName}</span>
        </span>
      }
    >
      <div className="flex flex-col">
        {/* Invitar */}
        <div className="flex flex-col gap-3 pb-5">
          <label className="flex flex-col gap-2">
            <span className="text-sm font-semibold text-oh-ink">Invitar por correo</span>
            <div className="flex gap-2">
              <div className="flex h-12 min-w-0 flex-1 items-center gap-2.5 rounded-full border border-oh-border bg-oh-surface pl-4 pr-3 text-oh-subtle transition-colors focus-within:border-oh-gold focus-within:ring-2 focus-within:ring-oh-gold/30">
                <Mail className="h-[18px] w-[18px] shrink-0" aria-hidden />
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
                  className="h-full min-w-0 flex-1 bg-transparent text-base text-oh-ink outline-none placeholder:text-oh-faint"
                />
              </div>
              {!found ? (
                <Button onClick={lookup} disabled={!emailOk || busy !== null} className="h-12 shrink-0">
                  {busy === "lookup" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
                  Buscar
                </Button>
              ) : null}
            </div>
            <span className="text-[13px] leading-relaxed text-oh-subtle">
              Su correo completo, el de su cuenta de Ohara. Nadie ve la lista de usuarios.
            </span>
          </label>

          {found ? (
            <div className="oh-fade flex flex-col gap-3 rounded-oh-card border border-oh-border bg-oh-muted/60 p-3">
              <div className="flex items-center gap-3">
                <Avatar name={found.name} image={found.image} size={40} />
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[15px] font-semibold text-oh-ink">{found.name}</span>
                  <span className="truncate text-[13px] text-oh-subtle">{email.trim()}</span>
                </div>
                <Button variant="ghost" size="sm" onClick={() => setFound(null)}>
                  Cambiar
                </Button>
              </div>

              <div role="radiogroup" aria-label="Permiso" className="grid gap-1.5">
                {roles.map((r) => {
                  const Icon = ROLE_ICON[r];
                  const active = role === r;
                  return (
                    <button
                      key={r}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setRole(r)}
                      className={cn(
                        "oh-press flex min-h-14 items-center gap-3 rounded-xl border px-3 py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-oh-gold",
                        active ? "border-oh-gold bg-oh-gold-soft" : "border-transparent bg-oh-surface hover:border-oh-border",
                      )}
                    >
                      <span
                        className={cn(
                          "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                          active ? "bg-oh-gold text-oh-on-gold" : "bg-oh-muted text-oh-subtle",
                        )}
                      >
                        <Icon className="h-4 w-4" aria-hidden />
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className={cn("text-sm font-semibold", active ? "text-oh-gold-ink" : "text-oh-ink")}>
                          {ROLE_LABEL[r]}
                        </span>
                        <span className="text-[13px] text-oh-subtle">{ROLE_HINT[r]}</span>
                      </span>
                      {active ? <Check className="h-4 w-4 shrink-0 text-oh-gold-ink" aria-hidden /> : null}
                    </button>
                  );
                })}
              </div>

              <Button onClick={invite} disabled={busy !== null} block>
                {busy === "invite" ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                ) : (
                  <UserPlus className="h-4 w-4" aria-hidden />
                )}
                Invitar como {ROLE_LABEL[role]}
              </Button>
            </div>
          ) : null}

          {error ? <p className="rounded-xl bg-oh-live-soft px-3 py-2.5 text-sm text-oh-live">{error}</p> : null}
          {notice ? <p className="rounded-xl bg-oh-ok-soft px-3 py-2.5 text-sm text-oh-ok">{notice}</p> : null}
        </div>

        {/* Con acceso */}
        <div className="flex flex-col gap-1 border-t border-oh-border pt-4">
          <span className="flex items-center gap-2 pb-1 text-sm font-semibold text-oh-ink">
            <Users className="h-4 w-4 text-oh-subtle" aria-hidden /> Con acceso
          </span>
          <div className="flex min-h-12 items-center gap-3 py-1.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-oh-primary text-xs font-bold text-oh-on-primary">
              Tú
            </span>
            <span className="flex-1 text-sm font-medium text-oh-ink">Tú</span>
            <Badge tone="gold">Dueño</Badge>
          </div>
          {members === null ? (
            <div className="flex flex-col gap-2 py-1.5" aria-label="Cargando…">
              <Skeleton className="h-11 w-full" />
              <Skeleton className="h-11 w-4/5" />
            </div>
          ) : members.length === 0 ? (
            <p className="py-2 text-sm text-oh-subtle">Nadie más todavía.</p>
          ) : (
            members.map((m) => (
              <div key={m.userId} className="flex min-h-12 items-center gap-3 py-1.5">
                <Avatar name={m.name} image={m.image} size={36} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-semibold text-oh-ink">{m.name}</span>
                  <span className="flex min-w-0 items-center gap-1.5 text-xs text-oh-subtle">
                    {m.status === "PENDING" ? (
                      <Badge tone="warn" className="h-5 shrink-0 px-2 text-[11px]">
                        <Clock className="h-3 w-3" aria-hidden /> Pendiente
                      </Badge>
                    ) : null}
                    <span className="truncate">{m.email}</span>
                  </span>
                </span>
                <select
                  value={m.role}
                  disabled={busy !== null}
                  onChange={(e) => changeRole(m.userId, e.target.value as ListMemberRole)}
                  className="h-10 shrink-0 rounded-oh-control border border-oh-border bg-oh-surface px-3 text-base font-semibold text-oh-ink outline-none transition-colors hover:border-oh-ink/30 focus-visible:ring-2 focus-visible:ring-oh-gold disabled:opacity-45 md:text-sm"
                  aria-label={`Permiso de ${m.name}`}
                >
                  {LIST_MEMBER_ROLES.filter((r) => isSale || r !== "SALES" || m.role === "SALES").map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABEL[r]}
                    </option>
                  ))}
                </select>
                <IconButton
                  tone="ghost"
                  onClick={() => remove(m)}
                  disabled={busy !== null}
                  aria-label={`Quitar a ${m.name}`}
                  title={m.status === "PENDING" ? "Cancelar invitación" : "Quitar acceso"}
                  className="hover:bg-oh-live-soft hover:text-oh-live"
                >
                  {busy === `remove-${m.userId}` ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                  ) : (
                    <Trash2 className="h-4 w-4" aria-hidden />
                  )}
                </IconButton>
              </div>
            ))
          )}
        </div>

        <p className="mt-4 border-t border-oh-border pt-4 text-[13px] leading-relaxed text-oh-subtle">
          Solo tú puedes borrar la carpeta, compartirla y elegir la cuenta de Mercado Pago: el dinero de las ventas
          siempre llega a ti.
        </p>
      </div>
    </ResponsiveModal>
  );
}

export function Avatar({ name, image, size }: { name: string; image: string | null; size: number }) {
  return image ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={image} alt="" style={{ width: size, height: size }} className="shrink-0 rounded-full object-cover ring-1 ring-oh-border" />
  ) : (
    <span
      style={{ width: size, height: size }}
      className="flex shrink-0 items-center justify-center rounded-full bg-oh-muted text-xs font-bold uppercase text-oh-subtle"
    >
      {name.trim().slice(0, 1) || "?"}
    </span>
  );
}
