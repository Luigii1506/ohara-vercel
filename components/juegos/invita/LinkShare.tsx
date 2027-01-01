"use client";

import { useState } from "react";
import QRCode from "react-qr-code";
import { Check, Copy, QrCode } from "lucide-react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { Button, IconButton } from "@/components/oh";
import { roomLinkHref } from "@/lib/chests/rules";

/** El link de la sala: UNO para todos. Cada quien lo abre y escribe su nombre (lib/chests/link.ts). */
export function LinkShare({ link }: { link: string }) {
  const { tx } = useI18n();
  const [copied, setCopied] = useState(false);
  const [qr, setQr] = useState(false);
  const url = `${window.location.origin}${roomLinkHref(link)}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt(tx("Copia el link", "Copy the link"), url);
    }
  };
  return (
    <div className="flex flex-col gap-3 rounded-oh-control border border-oh-gold/45 bg-oh-gold-soft p-3">
      <p className="text-sm text-oh-ink">{tx("Manda este link a todos: cada quien pone su nombre y entra. No necesitan cuenta.", "Send this link to everyone: each person types their name and joins. No account needed.")}</p>
      <div className="flex gap-2">
        <Button className="h-12 min-w-0 flex-1" onClick={() => void copy()}>
          {copied ? <Check className="h-5 w-5" aria-hidden /> : <Copy className="h-5 w-5" aria-hidden />}
          {copied ? tx("Link copiado", "Link copied") : tx("Copiar link", "Copy link")}
        </Button>
        <IconButton className="h-12 w-12" aria-pressed={qr} aria-label={qr ? tx("Ocultar el QR", "Hide the QR code") : tx("Ver el QR", "Show the QR code")} onClick={() => setQr((v) => !v)}>
          <QrCode className="h-5 w-5" aria-hidden />
        </IconButton>
      </div>
      {qr ? (
        <div className="self-center rounded-oh-control bg-white p-3">
          <QRCode value={url} size={200} fgColor="#102642" bgColor="#FFFFFF" />
        </div>
      ) : null}
    </div>
  );
}
