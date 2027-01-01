"use client";

import { QRCodeSVG } from "qrcode.react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { ResponsiveModal } from "@/components/oh/overlays";
import { PALMSTREET_APP_URL, PALMSTREET_SHOP_URL } from "@/lib/start/palmstreet";
import { InviteCode, LinkButton } from "@/components/start/parts";

/** «Descargar» desde una computadora: la app es de celular, así que se escanea y abre su tienda (App Store o Play Store). */
export default function DownloadQr({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { tx } = useI18n();
  return (
    <ResponsiveModal
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      title={tx("Baja Palmstreet", "Get Palmstreet")}
      description={tx("Apunta la cámara de tu celular: abre la App Store o Play Store.", "Point your phone’s camera here: it opens the App Store or Play Store.")}
    >
      <div className="flex flex-col items-center gap-5 pt-1">
        <div className="rounded-oh-card border border-oh-border bg-white p-4">
          <QRCodeSVG value={PALMSTREET_APP_URL} size={232} level="L" fgColor="#102642" bgColor="#ffffff" title={tx("QR para bajar Palmstreet", "QR code to get Palmstreet")} />
        </div>
        <div className="flex w-full items-center justify-between gap-3 rounded-oh-card bg-oh-muted p-3.5">
          <p className="block text-[14px] leading-snug text-oh-subtle">
            {tx("Si te pide un código de invitación, usa el nuestro.", "If it asks for an invite code, use ours.")}
          </p>
          <InviteCode />
        </div>
        <LinkButton href={PALMSTREET_SHOP_URL} external className="w-full">
          {tx("Ver nuestra tienda en Palmstreet", "See our Palmstreet shop")}
        </LinkButton>
      </div>
    </ResponsiveModal>
  );
}
