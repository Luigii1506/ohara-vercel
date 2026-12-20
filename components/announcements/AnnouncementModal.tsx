"use client";

import React from "react";
import { ArrowRight, Sparkles } from "lucide-react";
import { ResponsiveModal } from "@/components/oh/overlays";
import { Button } from "@/components/oh/primitives";
import { useI18n } from "@/components/i18n/I18nProvider";

/**
 * Aviso que sale a la gente en la web pública (Noir & Oro): hoja que sube desde abajo en celular y diálogo
 * centrado en escritorio (`ResponsiveModal`). Misma lógica de antes: cerrar = `onClose`, botón = `onCta`.
 */

type AnnouncementPayload = {
  id: number;
  title: string;
  body: string;
  ctaLabel?: string | null;
  ctaUrl?: string | null;
  version: number;
};

interface AnnouncementModalProps {
  isOpen: boolean;
  announcement: AnnouncementPayload | null;
  onClose: () => void;
  onCta: () => void;
}

const AnnouncementModal: React.FC<AnnouncementModalProps> = ({
  isOpen,
  announcement,
  onClose,
  onCta,
}) => {
  const { t } = useI18n();

  if (!announcement) return null;

  const ctaLabel = announcement.ctaLabel || t("announcement.ctaDefault");

  return (
    <ResponsiveModal
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      size="sm"
      title={
        <>
          <span className="mb-3 flex w-fit items-center gap-1.5 rounded-full bg-oh-gold-soft px-2.5 py-1 font-oh-sans text-[11px] font-semibold uppercase tracking-[0.14em] text-oh-gold-ink">
            <Sparkles className="h-3.5 w-3.5" aria-hidden />
            {t("announcement.badge")}
          </span>
          {announcement.title}
        </>
      }
      footer={
        <div className="flex flex-col-reverse gap-2 md:flex-row md:items-center md:justify-end">
          <Button variant="ghost" onClick={onClose} block className="md:w-auto">
            {t("announcement.dismiss")}
          </Button>
          <Button variant="primary" onClick={onCta} block className="md:w-auto">
            {ctaLabel}
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Button>
        </div>
      }
    >
      <p className="whitespace-pre-line text-[15px] leading-relaxed text-oh-subtle md:text-base">
        {announcement.body}
      </p>
    </ResponsiveModal>
  );
};

export default AnnouncementModal;
