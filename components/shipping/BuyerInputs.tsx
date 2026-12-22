"use client";

import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { emailProblem, emailTypoFix, formatPhone, normalizePhone, phoneProblem } from "@/lib/shipping/address";
export { checkBuyerAddress, joinStreet, splitStreet, streetProblem } from "@/lib/shipping/buyerChecks";
import { joinStreet, SIN_NUMERO, splitStreet, streetProblem } from "@/lib/shipping/buyerChecks";
import { fieldCls } from "@/components/shop/kit";
import { cn } from "@/lib/utils";
import { EnvioField, fieldErrorCls } from "./EnvioShell";
import { useI18n } from "@/components/i18n/I18nProvider";

/**
 * Campos del comprador (/envio, link personal, «Mis direcciones»; dueño 2026-12-21):
 *  - Teléfono: solo números, se acomoda solo («664 123 4567»), quita el +52 pegado y avisa cuántos faltan.
 *  - Correo: se revisa al salir del campo y sugiere el arreglo de un error de dedo («gmial.com» → «gmail.com»).
 *  - Calle y número exterior en DOS campos (+ «Sin número»): se guardan juntos como siempre («Av. Juárez #25»).
 * `onError` avisa el error de ese campo (undefined = ya está bien) para que el formulario lo pinte.
 */

type FieldError = (message: string | undefined) => void;

export function PhoneInput({
  value,
  onChange,
  error,
  onError,
  disabled,
}: {
  value: string;
  onChange: (value: string) => void;
  error?: string;
  onError?: FieldError;
  disabled?: boolean;
}) {
  const { tx, lang } = useI18n();
  // Mientras escribe se aceptan hasta 13 dígitos (+52 1…); al salir del campo se quita el prefijo (normalizePhone).
  const digits = value.replace(/\D/g, "").slice(0, 13);
  const ok = digits.length === 10 && !phoneProblem(digits);
  return (
    <div className="relative">
      <input
        value={digits.length > 10 ? `+${digits}` : formatPhone(digits)}
        disabled={disabled}
        onChange={(e) => {
          const raw = e.target.value;
          const typed = raw.replace(/\D/g, "").slice(0, 13);
          // Pegado de golpe (+52 1 664…, 044…): se limpia ya. Tecleado: se deja crecer y se limpia al salir.
          const pasted = typed.length - digits.length > 1 && typed.length > 10;
          const next = pasted ? normalizePhone(raw).slice(0, 13) : typed;
          onChange(next);
          if (error && !phoneProblem(next, lang)) onError?.(undefined);
        }}
        onBlur={() => {
          const clean = digits.length > 10 ? normalizePhone(digits) : digits;
          if (clean !== digits) onChange(clean);
          onError?.(clean ? phoneProblem(clean, lang) ?? undefined : undefined);
        }}
        inputMode="numeric"
        autoComplete="tel-national"
        placeholder="664 123 4567"
        aria-invalid={Boolean(error)}
        className={cn(fieldCls, "pr-11 font-oh-mono tabular-nums", error && fieldErrorCls)}
      />
      {ok ? <Check className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-oh-ok" aria-label={tx("Teléfono completo", "Phone number complete")} /> : null}
    </div>
  );
}

export function EmailInput({
  value,
  onChange,
  error,
  onError,
  required = true,
}: {
  value: string;
  onChange: (value: string) => void;
  error?: string;
  onError?: FieldError;
  required?: boolean;
}) {
  const { tx, lang } = useI18n();
  const [touched, setTouched] = useState(false);
  const fix = touched ? emailTypoFix(value) : null;
  const ok = touched && !emailProblem(value, required) && !fix && Boolean(value.trim());
  return (
    <div className="flex flex-col gap-2">
      <div className="relative">
        <input
          value={value}
          onChange={(e) => {
            const next = e.target.value.replace(/\s/g, "");
            onChange(next);
            if (error && !emailProblem(next, required, lang)) onError?.(undefined);
          }}
          onBlur={() => {
            setTouched(true);
            const clean = value.trim().toLowerCase();
            if (clean !== value) onChange(clean);
            onError?.(clean ? emailProblem(clean, required, lang) ?? undefined : undefined);
          }}
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder="tucorreo@gmail.com"
          aria-invalid={Boolean(error)}
          className={cn(fieldCls, "pr-11", error && fieldErrorCls)}
        />
        {ok ? <Check className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-oh-ok" aria-label={tx("Correo válido", "Valid email")} /> : null}
      </div>
      {fix ? (
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            onChange(fix);
            onError?.(undefined);
          }}
          className="oh-press self-start rounded-oh-control bg-oh-gold-soft px-3 py-2 text-left text-[13px] text-oh-ink"
        >
          {tx("¿Quisiste decir ", "Did you mean ")}
          <b className="font-semibold">{fix}</b>
          {tx("? Toca para corregir.", "? Tap to fix it.")}
        </button>
      ) : null}
    </div>
  );
}

// ─── Calle + número exterior ───────────────────────────────────────────────

/**
 * Dos campos (calle · número) que se guardan como UNA calle. Va dentro de una cuadrícula de 2 columnas:
 * la calle ocupa una y el número la otra. `error` es el de la calle completa (del servidor o del formulario).
 */
export function StreetInputs({
  value,
  onChange,
  error,
  onError,
  hint,
}: {
  value: string;
  onChange: (street: string) => void;
  error?: string;
  onError?: FieldError;
  hint?: string;
}) {
  const { tx, lang } = useI18n();
  const [parts, setParts] = useState(() => splitStreet(value));
  const last = useRef(value);
  // Si la calle cambia desde fuera (prellenar «Editar»), se vuelve a partir.
  useEffect(() => {
    if (value !== last.current) {
      setParts(splitStreet(value));
      last.current = value;
    }
  }, [value]);

  const update = (next: { name: string; number: string }) => {
    setParts(next);
    const street = joinStreet(next.name, next.number);
    last.current = street;
    onChange(street);
    if (error && !streetProblem(street, lang)) onError?.(undefined);
  };
  const problem = error ? streetProblem(joinStreet(parts.name, parts.number), lang) : null;
  const nameError = error ? problem?.name ?? (problem ? undefined : error) : undefined;
  const numberError = error ? problem?.number : undefined;
  const sinNumero = parts.number === SIN_NUMERO;

  return (
    <>
      <EnvioField
        label={tx("Calle", "Street")}
        hint={hint ?? tx("Solo el nombre: «Av. Revolución».", "Just the name: “Av. Revolución”.")}
        error={nameError}
      >
        <input
          value={parts.name}
          onChange={(e) => update({ ...parts, name: e.target.value })}
          autoComplete="address-line1"
          placeholder="Av. Revolución"
          className={cn(fieldCls, nameError && fieldErrorCls)}
        />
      </EnvioField>
      <EnvioField
        label={tx("Número exterior", "Street number")}
        hint={tx("El de la fachada de tu casa.", "The one on the front of your home.")}
        error={numberError}
      >
        <div className="flex gap-2">
          <input
            value={sinNumero ? "" : parts.number}
            disabled={sinNumero}
            onChange={(e) => update({ ...parts, number: e.target.value.replace(/[^\dA-Za-z\s-]/g, "").slice(0, 10) })}
            onBlur={() => {
              const street = joinStreet(parts.name, parts.number);
              const p = streetProblem(street, lang);
              if (parts.name.trim()) onError?.(p ? p.number ?? p.name : undefined);
            }}
            inputMode="text"
            placeholder={sinNumero ? tx("Sin número", "No number") : "1234"}
            className={cn(fieldCls, "min-w-0 flex-1 font-oh-mono tabular-nums", numberError && fieldErrorCls)}
          />
          <button
            type="button"
            aria-pressed={sinNumero}
            onClick={(e) => {
              e.preventDefault();
              update({ ...parts, number: sinNumero ? "" : SIN_NUMERO });
            }}
            className={cn(
              "oh-press inline-flex h-12 shrink-0 items-center gap-1.5 rounded-oh-control border px-3 text-[13px] font-semibold transition-colors",
              sinNumero ? "border-oh-primary bg-oh-primary text-oh-on-primary" : "border-oh-border-strong bg-oh-surface text-oh-heading hover:bg-oh-muted",
            )}
          >
            {sinNumero ? <Check className="h-4 w-4" aria-hidden /> : null}
            {tx("Sin número", "No number")}
          </button>
        </div>
      </EnvioField>
    </>
  );
}
