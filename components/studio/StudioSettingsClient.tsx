"use client";

import Link from "next/link";
import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import { Bot, Check, Copy, Keyboard, Mic, MonitorPlay, Puzzle, Sparkles, Truck } from "lucide-react";
import { STUDIO_VOICE_PATH } from "@/lib/studio/nav";

/**
 * Ohara Studio → Ajustes: lo que se configura una vez (OBS, extensión, voz,
 * teclado). Las llaves nunca se muestran: solo si están puestas.
 */

function Card({ icon: Icon, title, children }: { icon: ComponentType<{ className?: string }>; title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <h2 className="flex items-center gap-2 text-sm font-black uppercase tracking-wide text-slate-500">
        <Icon className="h-4 w-4 text-rose-500" /> {title}
      </h2>
      {children}
    </section>
  );
}

function Flag({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <span className={`flex items-center gap-2 text-sm ${ok ? "text-emerald-700" : "text-amber-700"}`}>
      <span className={`h-2 w-2 shrink-0 rounded-full ${ok ? "bg-emerald-500" : "bg-amber-500"}`} />
      {children}
    </span>
  );
}

export default function StudioSettingsClient({
  overlayToken,
  sandbox,
  extLatest,
  deviceKey,
  ingestKey,
}: {
  overlayToken: string | null;
  sandbox: boolean;
  extLatest: string;
  deviceKey: boolean;
  ingestKey: boolean;
}) {
  const [origin, setOrigin] = useState("");
  const [copied, setCopied] = useState(false);
  useEffect(() => setOrigin(window.location.origin), []);
  const overlayUrl = overlayToken && origin ? `${origin}/overlay/${overlayToken}` : null;

  const copy = async () => {
    if (!overlayUrl) return;
    await navigator.clipboard.writeText(overlayUrl).catch(() => null);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 self-start px-3 pb-24 pt-4 sm:px-6 sm:pt-6">
      {sandbox ? (
        <p className="rounded-2xl bg-amber-100 px-4 py-3 text-sm font-semibold text-amber-900">
          Sandbox local prendido (LIVE_SANDBOX=1): el overlay y la fila son de prueba, el stream real no se toca.
        </p>
      ) : null}

      <Card icon={MonitorPlay} title="Overlay en OBS">
        <p className="text-sm text-slate-600">
          En OBS agrega una <b>Fuente de navegador</b> de 1080×1920 con este link. Es secreto: quien lo tenga ve tu overlay.
        </p>
        {overlayUrl ? (
          <div className="flex min-w-0 items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-xl bg-slate-100 px-3 py-2 text-xs text-slate-700">{overlayUrl}</code>
            <button
              type="button"
              onClick={copy}
              className="flex shrink-0 items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-700"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "Copiado" : "Copiar"}
            </button>
          </div>
        ) : (
          <Flag ok={false}>Falta LIVE_OVERLAY_TOKEN en las variables del servidor.</Flag>
        )}
        <Link href="/studio/en-vivo" className="w-fit text-sm font-semibold text-slate-900 underline">
          Abrir la mesa del overlay
        </Link>
      </Card>

      <Card icon={Puzzle} title="Extensión de Chrome (Palmstreet)">
        <p className="text-sm text-slate-600">
          Lee el chat, las compras, el stock y las direcciones de Palmstreet. Déjala con la pestaña del live (o del Seller Hub) abierta. La
          versión más nueva es <b>{extLatest}</b>; el encabezado te avisa si la tuya es vieja o si dejó de leer.
        </p>
        <Flag ok={ingestKey}>{ingestKey ? "Llave de la extensión configurada en el servidor" : "Falta LIVE_STREAM_INGEST_KEY (o LIVE_DEVICE_KEY)"}</Flag>
      </Card>

      <Card icon={Mic} title="Voz del live">
        <p className="text-sm text-slate-600">
          Transcribe lo que dices para que Ohara chan sepa a qué le responde el chat. Una vez prendida sigue escuchando aunque cambies de
          sección en Studio (no cierres la pestaña).
        </p>
        <Link href={STUDIO_VOICE_PATH} className="w-fit rounded-xl bg-slate-900 px-3 py-2 text-sm font-bold text-white hover:bg-slate-700">
          Abrir la voz del live
        </Link>
      </Card>

      <Card icon={Keyboard} title="Teclado Logitech">
        <p className="text-sm text-slate-600">
          El MX Creative Keypad manda acciones (fila, break, duelo) a <code className="text-xs">/api/live/device</code>. Instrucciones en{" "}
          <code className="text-xs">integrations/logitech/README.md</code>.
        </p>
        <Flag ok={deviceKey}>{deviceKey ? "Llave del teclado configurada en el servidor" : "Falta LIVE_DEVICE_KEY"}</Flag>
      </Card>

      <Card icon={Sparkles} title="Más ajustes por sección">
        <ul className="flex flex-col gap-2 text-sm">
          <li>
            <Link href="/studio/mystery" className="font-semibold text-slate-900 underline">
              Mystery 24/7
            </Link>{" "}
            <span className="text-slate-500">→ ⚙️ Ajustes: videos de Ohara chan, carrusel, «quedan N».</span>
          </li>
          <li>
            <Link href="/studio/pedidos/envios" className="font-semibold text-slate-900 underline">
              <Truck className="mr-1 inline h-3.5 w-3.5" />
              Envíos
            </Link>{" "}
            <span className="text-slate-500">→ valores de J&T y paquetes.</span>
          </li>
          <li>
            <Link href="/studio/muse?tab=muse" className="font-semibold text-slate-900 underline">
              <Bot className="mr-1 inline h-3.5 w-3.5" />
              Muse
            </Link>{" "}
            <span className="text-slate-500">→ llave del conector y cómo es tu stream.</span>
          </li>
        </ul>
      </Card>
    </div>
  );
}
