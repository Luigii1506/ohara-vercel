"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Copy, Loader2, MapPin, PackageCheck, ShieldCheck } from "lucide-react";
import type { AddressFieldErrors } from "@/lib/shipping/address";
import { AddressFields, AddressSummary, EMPTY_ADDRESS, toDraft, type AddressDraft } from "./AddressFields";

/**
 * Formulario de envío para compradores del stream.
 *  - /envio/<token>: link personal que manda Ohara (ya sabemos quién es).
 *  - /envio: formulario abierto; al final da un código para escribir en el
 *    chat del live ("!envio 1234") y así confirmar que es su cuenta.
 */

type LinkInfo =
  | { kind: "personal"; username: string | null; address: Partial<AddressDraft> | null; savedAt: string | null }
  | { kind: "open"; username: string | null; address: Partial<AddressDraft> | null; code: string | null; confirmed: boolean; savedAt: string | null };

const OPEN_TOKEN_KEY = "ohara-envio-token";

export default function EnvioClient({ token: personalToken }: { token?: string }) {
  const [token, setToken] = useState<string | null>(personalToken ?? null);
  const [info, setInfo] = useState<LinkInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [fatal, setFatal] = useState<string | null>(null);
  const [username, setUsername] = useState("");
  const [address, setAddress] = useState<AddressDraft>(EMPTY_ADDRESS);
  const [errors, setErrors] = useState<AddressFieldErrors>({});
  const [step, setStep] = useState<"form" | "review" | "done">("form");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const isOpen = !personalToken;

  const load = useCallback(async (t: string) => {
    const res = await fetch(`/api/envio/${t}`, { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as LinkInfo;
  }, []);

  // Carga: link personal, o lo que este navegador ya mandó en el formulario abierto.
  useEffect(() => {
    const t = personalToken ?? localStorage.getItem(OPEN_TOKEN_KEY);
    if (!t) return setLoading(false);
    load(t)
      .then((data) => {
        if (!data) {
          if (personalToken) setFatal("Este link ya venció o no existe. Pídele a Ohara uno nuevo.");
          else localStorage.removeItem(OPEN_TOKEN_KEY);
          return;
        }
        setToken(t);
        setInfo(data);
        if (data.address) setAddress(toDraft(data.address));
        if (data.kind === "open") {
          setUsername(data.username ?? "");
          setCode(data.code);
          setConfirmed(data.confirmed);
          if (data.savedAt) setStep("done");
        }
      })
      .finally(() => setLoading(false));
  }, [personalToken, load]);

  // Formulario abierto: esperar a que escriba el código en el chat.
  useEffect(() => {
    if (!isOpen || step !== "done" || confirmed || !token) return;
    const t = window.setInterval(async () => {
      const data = await load(token);
      if (data?.kind === "open" && data.confirmed) {
        setConfirmed(true);
        setCode(null);
      }
    }, 5000);
    return () => window.clearInterval(t);
  }, [isOpen, step, confirmed, token, load]);

  // Revisar solo valida aquí; se guarda hasta "Guardar" (el servidor vuelve a validar).
  const review = () => {
    setError(null);
    const local = quickCheck(address, isOpen ? username : "ok");
    setErrors(local.errors);
    if (local.usernameError) return setError(local.usernameError);
    if (Object.keys(local.errors).length) return setError("Revisa los campos marcados.");
    setStep("review");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(personalToken ? `/api/envio/${personalToken}` : "/api/envio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...address, username, token: isOpen ? token : undefined }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrors(data.errors ?? {});
        setError(data.error ?? "No se pudo guardar.");
        setStep("form");
        return;
      }
      if (data.kind === "open") {
        localStorage.setItem(OPEN_TOKEN_KEY, data.token);
        setToken(data.token);
        setCode(data.confirmed ? null : data.code);
        setConfirmed(Boolean(data.confirmed));
      }
      setStep("done");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setError("Sin conexión. Inténtalo otra vez.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Shell>
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
        </div>
      </Shell>
    );
  }
  if (fatal) {
    return (
      <Shell>
        <p className="rounded-2xl bg-rose-50 p-4 text-sm font-semibold text-rose-700">{fatal}</p>
      </Shell>
    );
  }

  const who = info?.kind === "personal" ? info.username : null;

  return (
    <Shell>
      <header className="flex flex-col gap-1">
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-900 text-white">
          <MapPin className="h-6 w-6" />
        </span>
        <h1 className="mt-2 text-2xl font-black text-slate-900">{who ? `Hola @${who} 👋` : "Datos de envío"}</h1>
        <p className="text-sm text-slate-500">
          {step === "done"
            ? "Ya tenemos tus datos."
            : "Llena dónde te mandamos tus compras del live de Ohara TCG. Solo lo ve Ohara para hacer tu guía."}
        </p>
      </header>

      {step === "form" ? (
        <section className="flex flex-col gap-4">
          {isOpen ? (
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-bold text-slate-600">Tu usuario de Palmstreet</span>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value.replace(/\s/g, ""))}
                placeholder="@tu_usuario"
                autoCapitalize="off"
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-base outline-none focus:border-slate-900 sm:text-sm"
              />
            </label>
          ) : null}
          <AddressFields value={address} onChange={setAddress} errors={errors} />
          {error ? <p className="rounded-2xl bg-rose-50 p-3 text-sm font-semibold text-rose-700">{error}</p> : null}
          <button type="button" onClick={review} className="h-12 rounded-2xl bg-slate-900 text-base font-black text-white hover:bg-slate-700">
            Revisar
          </button>
        </section>
      ) : null}

      {step === "review" ? (
        <section className="flex flex-col gap-4">
          <div className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <span className="text-xs font-bold uppercase tracking-wide text-slate-400">Confirma que esté bien</span>
            {isOpen ? <span className="text-sm text-slate-600">Palmstreet: <b>@{username.replace(/^@+/, "")}</b></span> : null}
            <AddressSummary address={address} />
          </div>
          {error ? <p className="rounded-2xl bg-rose-50 p-3 text-sm font-semibold text-rose-700">{error}</p> : null}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setStep("form")} className="h-12 rounded-2xl border border-slate-200 bg-white text-sm font-bold text-slate-700">
              Corregir
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={save}
              className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-slate-900 text-sm font-black text-white disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Guardar
            </button>
          </div>
        </section>
      ) : null}

      {step === "done" ? (
        <section className="flex flex-col gap-4">
          {isOpen && !confirmed && code ? (
            <CodeCard code={code} />
          ) : (
            <div className="flex items-start gap-3 rounded-2xl bg-emerald-50 p-4 text-emerald-900">
              <PackageCheck className="mt-0.5 h-5 w-5 shrink-0" />
              <div className="flex flex-col gap-0.5">
                <span className="font-black">¡Listo! Tus datos quedaron guardados.</span>
                <span className="text-sm">Ohara los usará para tu guía. Si te cambias de casa, vuelve a este link.</span>
              </div>
            </div>
          )}
          <div className="flex flex-col gap-2 rounded-2xl border border-slate-200 p-4">
            <AddressSummary address={address} />
            <button type="button" onClick={() => setStep("form")} className="self-start text-sm font-bold text-sky-700 hover:underline">
              Cambiar mis datos
            </button>
          </div>
        </section>
      ) : null}

      <p className="flex items-start gap-2 text-xs text-slate-400">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
        Tus datos solo los usa Ohara TCG para enviarte tus compras. No se publican ni se comparten fuera de la paquetería.
      </p>
    </Shell>
  );
}

function CodeCard({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const text = `!envio ${code}`;
  return (
    <div className="flex flex-col gap-3 rounded-2xl border-2 border-sky-300 bg-sky-50 p-4 text-sky-950">
      <span className="font-black">Último paso: confirma que eres tú</span>
      <span className="text-sm">Escribe esto en el chat del live de Ohara en Palmstreet:</span>
      <button
        type="button"
        onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true))}
        className="flex items-center justify-center gap-2 rounded-xl bg-white py-3 font-mono text-2xl font-black tracking-wider text-slate-900 ring-1 ring-sky-200"
      >
        {text}
        {copied ? <Check className="h-5 w-5 text-emerald-600" /> : <Copy className="h-5 w-5 text-slate-400" />}
      </button>
      <span className="flex items-center gap-2 text-xs">
        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Esta página se actualiza sola cuando lo escribas. El código vence en 3 días.
      </span>
      <span className="text-xs text-sky-800">¿No estás en el live? Mándale este código a Ohara por mensaje y él lo confirma.</span>
    </div>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-[70vh] w-full max-w-xl flex-col gap-5 px-4 py-8 sm:py-12">
      <div className="flex flex-col gap-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">{children}</div>
    </main>
  );
}

/** Revisión rápida en el navegador (el servidor vuelve a validar al guardar). */
function quickCheck(a: AddressDraft, username: string) {
  const errors: AddressFieldErrors = {};
  const phone = a.phone.replace(/\D/g, "").replace(/^52(1)?(?=\d{10}$)/, "");
  if (a.recipientName.trim().length < 3) errors.recipientName = "Escribe el nombre completo de quien recibe.";
  if (phone.length !== 10) errors.phone = "El teléfono debe tener 10 dígitos.";
  if (a.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a.email.trim())) errors.email = "Revisa el correo.";
  if (a.postalCode.length !== 5) errors.postalCode = "El código postal tiene 5 dígitos.";
  if (!a.state.trim()) errors.state = "Falta el estado.";
  if (!a.city.trim()) errors.city = "Falta la ciudad o municipio.";
  if (!a.colonia.trim()) errors.colonia = "Falta la colonia.";
  if (a.street.trim().length < 4) errors.street = "Escribe la calle y el número.";
  return { errors, usernameError: username.replace(/^@+/, "").trim().length < 2 ? "Escribe tu usuario de Palmstreet." : null };
}
