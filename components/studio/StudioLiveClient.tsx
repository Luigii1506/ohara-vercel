"use client";

import { useState } from "react";
import { Layers, MessageSquare, Package, Vote } from "lucide-react";
import LiveDeskClient from "@/components/live-overlay/LiveDeskClient";
import SandboxPanel from "@/components/live-overlay/SandboxPanel";
import { LiveStreamRail, type RailTab } from "@/components/live-stream/LiveStreamClient";

/**
 * Ohara Studio → En vivo: todo el live en una pantalla.
 *  - Escritorio (xl): la mesa del overlay al centro y, al lado, la fila de
 *    compras, el chat y las encuestas (dos columnas desde 1760 px).
 *  - Celular / tablet: un selector arriba (Compras · Chat · Encuestas · Overlay).
 *    Las dos partes quedan montadas: cambiar no pierde lo que estabas haciendo.
 */

type View = RailTab | "overlay";

const VIEWS: { key: View; label: string; icon: typeof Package }[] = [
  { key: "orders", label: "Compras", icon: Package },
  { key: "chat", label: "Chat", icon: MessageSquare },
  { key: "polls", label: "Encuestas", icon: Vote },
  { key: "overlay", label: "Overlay", icon: Layers },
];

export default function StudioLiveClient({
  overlayToken,
  tokenEnvKey,
  sandbox,
}: {
  overlayToken: string | null;
  tokenEnvKey: string;
  sandbox: boolean;
}) {
  const [view, setView] = useState<View>("orders");
  const [railTab, setRailTab] = useState<RailTab>("orders");
  const pickRail = (tab: RailTab) => {
    setRailTab(tab);
    setView(tab);
  };

  return (
    <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden xl:flex-row">
      {/* Selector (celular y tablet) */}
      <nav className="grid shrink-0 grid-cols-4 gap-1 border-b border-slate-200 bg-white p-1.5 xl:hidden" aria-label="Qué ver">
        {VIEWS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => (key === "overlay" ? setView("overlay") : pickRail(key))}
            aria-pressed={view === key}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition sm:text-sm ${
              view === key ? "bg-slate-900 text-white" : "text-slate-500 hover:bg-slate-100"
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            {label}
          </button>
        ))}
      </nav>

      {/* Mesa del overlay */}
      <div className={`${view === "overlay" ? "flex" : "hidden"} min-h-0 min-w-0 flex-1 xl:flex`}>
        <LiveDeskClient overlayToken={overlayToken} tokenEnvKey={tokenEnvKey} sandbox={sandbox} embedded />
      </div>

      {/* Compras · Chat · Encuestas */}
      <aside
        className={`${view === "overlay" ? "hidden" : "flex"} min-h-0 w-full min-w-0 flex-1 flex-col bg-[#f0ecdc] xl:flex xl:w-[460px] xl:flex-none xl:border-l xl:border-slate-200 min-[1760px]:w-[760px]`}
      >
        <LiveStreamRail
          tab={railTab}
          onTabChange={pickRail}
          fullHref="/studio/en-vivo/stream"
          ordersExtra={sandbox ? <SandboxPanel overlayToken={overlayToken} onChanged={() => {}} /> : null}
        />
      </aside>
    </div>
  );
}
