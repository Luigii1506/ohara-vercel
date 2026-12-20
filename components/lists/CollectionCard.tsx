"use client";

import React from "react";
import type { CollectionCardProps } from "@/components/lists/CollectionCard.shared";
import { CollectionCardMobile } from "@/components/lists/CollectionCard.mobile";
import { CollectionCardDesktop } from "@/components/lists/CollectionCard.desktop";

export type { CollectionCardProps };

/**
 * Tarjeta de una carpeta en /lists (docs/DESIGN_NOIR_ORO.md §1): fila de una columna en celular y tarjeta de la
 * cuadrícula en escritorio. Se pintan las dos y CSS esconde una (sin saltos ni errores de hidratación).
 * `display: contents` deja que cada versión sea hija directa de la lista / cuadrícula de quien la usa.
 */
export const CollectionCard: React.FC<CollectionCardProps> = (props) => (
  <>
    <div className="contents md:hidden">
      <CollectionCardMobile {...props} />
    </div>
    <div className="hidden md:contents">
      <CollectionCardDesktop {...props} />
    </div>
  </>
);

export default CollectionCard;
