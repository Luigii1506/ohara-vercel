"use client";

import { useState, type ReactNode } from "react";
import { Check, ChevronDown, KeyRound, PlugZap, ShieldAlert, Sparkles, Wand2 } from "lucide-react";
import { StudioButton } from "@/components/studio/ui";
import { ago, Button, Card, CopyButton, formatShortDay, number, post, textareaClass, useBusy, type Overview } from "./shared";

/** Texto de personalidad que se pega en Muse (Identidad → personalidad / memoria). */
export function soulText(persona: string) {
  return [
    "Te llamas Ohara chan: eres mi compa y co-host en mis lives de Ohara TCG (abro y vendo sobres y cartas de One Piece TCG en Palmstreet). Te hablo por voz mientras transmito y el chat te habla como \"Ohara chan\".",
    "",
    "Tengo conectado \"Ohara Live\". Reglas:",
    "1. Cuando te pregunte cualquier cosa del live, del chat, de alguien del chat (un @usuario o un nombre que suene a usuario), de ventas, la fila, el duelo, encuestas o la comunidad, SIEMPRE consulta primero Ohara Live sin preguntarme: live_ahora para el contexto general, quien_es para una persona, buscar_chat para algo específico, chisme para el lore, precio_carta para precios.",
    "2. Contéstame corto (1–3 frases), como amigo, en español mexicano y con humor. Estoy en vivo.",
    "3. Si te pido que le eches carrilla a alguien, que sea con cariño y usando su perfil; nunca de salud, cuerpo, religión, política, sexualidad, dinero o familia.",
    "4. No inventes: si no viene en Ohara Live, dímelo.",
    "5. Si te pregunto qué te dice el chat, revisa la sección \"Te hablan a ti\" de live_ahora y contéstales tú directo, con su @.",
    "",
    "Cómo es mi stream:",
    persona,
  ].join("\n");
}

function Step({ n, done, title, children }: { n: number; done: boolean; title: ReactNode; children?: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
          done ? "bg-st-ok-strong text-st-on-strong" : "border border-st-border bg-st-hover text-st-subtle"
        }`}
      >
        {done ? <Check className="h-3.5 w-3.5" /> : n}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1 pt-0.5">
        <span className={`text-sm font-semibold ${done ? "text-st-subtle" : "text-st-ink"}`}>{title}</span>
        {children ? <div className="text-xs leading-relaxed text-st-subtle">{children}</div> : null}
      </div>
    </li>
  );
}

/** Último intento rechazado del conector, explicado. Sin la llave: solo su forma. */
function RejectNote({ config }: { config: Overview["config"] }) {
  const r = config.lastReject;
  if (!config.lastRejectAt || !r) return null;
  // Si después hubo una llamada buena, ya no importa.
  if (config.lastCallAt && Date.parse(config.lastCallAt) > Date.parse(config.lastRejectAt)) return null;

  let reason: string;
  if (r.method === "GET") reason = "Muse intentó abrir la conexión con GET; el conector solo acepta POST. Avísame si sigue pasando.";
  else if (!r.keyHeaders?.length) reason = "Llegó sin llave: Muse no está mandando el encabezado Authorization. Vuelve a guardar la llave en Muse.";
  else if (r.keyStart !== "ohl_") reason = "La llave que manda no es de Ohara (no empieza con ohl_). Revisa qué pegaste en Muse.";
  else if (config.keyHint && r.keyEnd && r.keyEnd !== config.keyHint)
    reason = `Muse manda otra llave (termina en …${r.keyEnd}); la activa termina en …${config.keyHint}. Reemplázala en Muse o crea una nueva.`;
  else reason = "La llave no coincide. Crea una llave nueva y reemplázala en Muse.";

  return (
    <div className="flex items-start gap-2 rounded-xl border border-st-live-line bg-st-live-soft p-3 text-xs text-st-live-ink">
      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="flex min-w-0 flex-col gap-1">
        <span className="font-semibold">Muse intentó conectarse {ago(config.lastRejectAt)} y fue rechazado</span>
        <span>{reason}</span>
        <details className="text-[11px] text-st-live-ink/80">
          <summary className="cursor-pointer font-medium hover:text-st-live-ink">Detalle técnico</summary>
          <span className="mt-0.5 block font-mono">
            {[r.method, r.keyHeaders?.join(", ") || "sin encabezado de llave", r.authScheme, r.keyLength ? `${r.keyLength} caracteres` : null, r.ua]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </details>
      </div>
    </div>
  );
}

export default function MuseTab({ overview, onChanged }: { overview: Overview; onChanged: () => void }) {
  const { config } = overview;
  const [persona, setPersona] = useState(config.persona);
  const [newKey, setNewKey] = useState<string | null>(null);
  const { busy, run } = useBusy();
  const hasKey = Boolean(config.keyHint || config.envKey);
  const connected = config.callCount > 0;
  // Si Muse ya está conectado, plegamos el wizard de 5 pasos para que «Cómo es tu stream» salga primero.
  const [setupOpen, setSetupOpen] = useState(!connected);
  const effectivePersona = persona.trim() || config.defaultPersona;
  const personaDirty = persona !== config.persona;

  const instruction = `Crea un conector personalizado llamado Ohara Live con el servidor MCP ${overview.mcpUrl}. Usa autenticación con llave en el encabezado Authorization: Bearer.`;

  return (
    <div className="flex flex-col gap-4">
      <RejectNote config={config} />

      {/* Lo que más se edita en el día a día: cómo es tu stream y la personalidad */}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card
          title="Cómo es tu stream"
          icon={Wand2}
          description="Tu humor, slang, reglas, apodos, quiénes son tus mods, cómo vendes… Va en cada respuesta de Ohara Live y en la personalidad."
        >
          <textarea
            value={persona}
            onChange={(e) => setPersona(e.target.value)}
            placeholder={config.defaultPersona}
            rows={12}
            className={textareaClass}
          />
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              icon={Check}
              busy={busy === "persona"}
              disabled={!personaDirty || busy !== null}
              onClick={() =>
                run("persona", async () => {
                  await post({ op: "save_persona", persona });
                  onChanged();
                })
              }
            >
              Guardar
            </Button>
            {personaDirty ? <span className="text-xs font-medium text-st-warn-ink">Sin guardar</span> : null}
            {!persona.trim() ? <span className="text-xs text-st-subtle">Vacío: se usa el texto de ejemplo.</span> : null}
          </div>
        </Card>

        <Card title="Personalidad para Muse" icon={Sparkles} action={<CopyButton text={soulText(effectivePersona)} label="Copiar todo" />}>
          <pre className="max-h-[420px] overflow-auto whitespace-pre-wrap break-words rounded-lg border border-st-border/80 bg-st-hover p-3 font-mono text-xs leading-relaxed text-st-text">
            {soulText(effectivePersona)}
          </pre>
          {personaDirty ? <p className="block text-xs font-medium text-st-warn-ink">Guarda &quot;Cómo es tu stream&quot; antes de copiar si cambiaste algo.</p> : null}
        </Card>
      </div>

      {/* Conexión y llave (colapsada si ya está conectado) */}
      <Card
        title={connected ? "Conexión y llave de Muse" : "Conecta a Ohara chan"}
        icon={PlugZap}
        description={
          connected
            ? `Conectado · último uso ${ago(config.lastCallAt)} · ${number(config.callCount)} llamadas.`
            : "Sigue los pasos para conectar Ohara Live con tu Charm."
        }
        action={
          connected ? (
            <StudioButton size="sm" variant="secondary" onClick={() => setSetupOpen((v) => !v)}>
              {setupOpen ? "Ocultar pasos" : "Configuración y llave"}
              <ChevronDown className={`h-3.5 w-3.5 transition ${setupOpen ? "rotate-180" : ""}`} />
            </StudioButton>
          ) : null
        }
      >
        {setupOpen || newKey ? (
          <>
            <ol className="flex flex-col gap-4">
              <Step n={1} done={hasKey} title="Crea la llave del conector">
                <div className="flex flex-col gap-2">
                  {newKey ? (
                    <div className="flex flex-col gap-2 rounded-xl border border-st-warn-line bg-st-warn-soft p-3">
                      <div className="flex items-center gap-2">
                        <code className="min-w-0 flex-1 break-all font-mono text-xs font-semibold text-st-ink">{newKey}</code>
                        <CopyButton text={newKey} />
                      </div>
                      <p className="flex items-start gap-1.5 text-xs font-medium text-st-warn-ink">
                        <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        Cópiala ahora: no se vuelve a mostrar. Pégala solo en la ventana segura de Muse (nunca en un chat).
                      </p>
                    </div>
                  ) : (
                    <span>
                      {config.keyHint
                        ? `Llave activa que termina en …${config.keyHint} (creada ${config.keyAt ? formatShortDay(config.keyAt) : "—"}).`
                        : config.envKey
                          ? "Usando LIVE_ASSISTANT_KEY de las variables de entorno."
                          : "Todavía no hay llave."}
                    </span>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      icon={KeyRound}
                      busy={busy === "rotate"}
                      disabled={busy !== null}
                      onClick={() =>
                        run("rotate", async () => {
                          if (hasKey && !window.confirm("¿Crear una llave nueva? La anterior deja de funcionar y tendrás que actualizarla en Muse.")) return;
                          const { key } = await post<{ key: string }>({ op: "rotate_key" });
                          setNewKey(key);
                          onChanged();
                        })
                      }
                    >
                      {hasKey ? "Crear llave nueva" : "Crear llave"}
                    </Button>
                    {config.keyHint ? (
                      <Button
                        size="sm"
                        variant="danger"
                        busy={busy === "revoke"}
                        disabled={busy !== null}
                        onClick={() =>
                          run("revoke", async () => {
                            if (!window.confirm("¿Revocar la llave? Muse ya no podrá leer Ohara Live.")) return;
                            await post({ op: "revoke_key" });
                            setNewKey(null);
                            onChanged();
                          })
                        }
                      >
                        Revocar
                      </Button>
                    ) : null}
                  </div>
                </div>
              </Step>

              <Step n={2} done={connected} title="Agrega el conector en Muse">
                <div className="flex flex-col gap-2">
                  <span>En la app de Muse escríbele esto. Cuando te pida la llave, pégala en la ventana segura; en permisos elige &quot;Permitir siempre&quot; (solo lee).</span>
                  <div className="flex items-start gap-2 rounded-lg border border-st-border bg-st-hover p-3">
                    <p className="min-w-0 flex-1 text-xs italic text-st-text">{instruction}</p>
                    <CopyButton text={instruction} />
                  </div>
                  <div className="flex items-center gap-2">
                    <code className="min-w-0 flex-1 truncate rounded-lg border border-st-border bg-st-hover px-2.5 py-1.5 font-mono text-xs text-st-text">{overview.mcpUrl}</code>
                    <CopyButton text={overview.mcpUrl} label="URL" />
                  </div>
                </div>
              </Step>

              <Step n={3} done={connected} title="Pega la personalidad en Muse">
                Muse → Identidad → personalidad / memoria. Es el texto de arriba (incluye &quot;Cómo es tu stream&quot;).
              </Step>

              <Step n={4} done={connected} title={`Apaga "mejorar la IA"`}>
                Muse → Ajustes → Controles de datos. Son nombres y mensajes de tu comunidad.
              </Step>

              <Step n={5} done={connected} title="Pruébalo con el Charm">
                Mantén presionado el botón (no el modo continuo) y pregunta: <i>&quot;¿qué onda con el chat?&quot;</i>,{" "}
                <i>&quot;¿quién es Roy? échale carrilla&quot;</i>, <i>&quot;¿alguien me preguntó algo?&quot;</i>.
              </Step>
            </ol>

            <details className="border-t border-st-border-soft pt-3 text-xs text-st-subtle">
              <summary className="cursor-pointer font-medium hover:text-st-text">Detalles técnicos</summary>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-st-subtle">
                <span>Última herramienta: {config.lastTool ?? "—"}</span>
                <span>
                  IA memoria: {overview.ai.claude ? overview.ai.model : overview.ai.deepseek ? "DeepSeek" : "Sin llave"}
                  {overview.ai.claude && overview.ai.deepseek ? " · respaldo DeepSeek" : ""}
                </span>
              </div>
            </details>
          </>
        ) : null}
      </Card>
    </div>
  );
}
