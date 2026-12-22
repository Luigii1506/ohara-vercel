"use client";

import dynamic from "next/dynamic";
import { useProxyPrintDialogStore } from "@/store/proxyPrintStore";

// El diálogo (y jsPDF) solo se baja la primera vez que alguien imprime.
const ProxyPrintDialog = dynamic(() => import("./ProxyPrintDialog"), { ssr: false });

/** Montado una vez en `ClientLayout`: lo abre `generateProxySheetPdf` desde /proxies o la cola de impresión. */
export default function ProxyPrintDialogHost() {
  const open = useProxyPrintDialogStore((state) => state.open);
  const cards = useProxyPrintDialogStore((state) => state.cards);
  const closeDialog = useProxyPrintDialogStore((state) => state.closeDialog);
  if (!open && !cards.length) return null;
  return (
    <ProxyPrintDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) closeDialog();
      }}
      cards={cards}
    />
  );
}
