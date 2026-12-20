"use client";

import { Layers, Printer, RotateCcw } from "lucide-react";
import { useState } from "react";
import { DeckCard, CardWithCollectionData } from "@/types";
import { Button, EmptyState, Sheet } from "@/components/oh";
import ProxyCardPreviewDrawer from "./ProxyCardPreviewDrawer";
import { usePrintQueueStore } from "@/store/printQueueStore";
import {
  PrintLanguageSegmented,
  ProxySelectedRow,
  cardsLabel,
  sheetsLabel,
} from "./ProxySelectedList";

/**
 * Lista de proxies elegidas en CELULAR (Noir & Oro, F4): hoja de pantalla completa que se abre desde la barra
 * fija de abajo. En escritorio esto es el panel lateral (ProxySelectedPanel).
 */

interface ProxiesDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  proxies: DeckCard[];
  setProxies: React.Dispatch<React.SetStateAction<DeckCard[]>>;
  onGeneratePDF: () => void;
  allCards?: CardWithCollectionData[];
}

const ProxiesDrawer: React.FC<ProxiesDrawerProps> = ({
  isOpen,
  onClose,
  proxies,
  setProxies,
  onGeneratePDF,
  allCards = [],
}) => {
  const [selectedCard, setSelectedCard] = useState<DeckCard | null>(null);
  const [selectedFullCard, setSelectedFullCard] =
    useState<CardWithCollectionData | null>(null);
  const [selectedBaseCard, setSelectedBaseCard] =
    useState<CardWithCollectionData | null>(null);
  const [isCardPreviewOpen, setIsCardPreviewOpen] = useState(false);
  const printLanguage = usePrintQueueStore((state) => state.printLanguage);
  const setPrintLanguage = usePrintQueueStore(
    (state) => state.setPrintLanguage
  );

  const totalCards = proxies.reduce((total, card) => total + card.quantity, 0);

  const handleQuantityChange = (cardId: number, newQuantity: number) => {
    if (newQuantity <= 0) {
      setProxies((prev) => prev.filter((p) => p.cardId !== cardId));
      if (selectedCard && selectedCard.cardId === cardId) {
        setIsCardPreviewOpen(false);
      }
    } else {
      setProxies((prev) =>
        prev.map((p) =>
          p.cardId === cardId ? { ...p, quantity: newQuantity } : p
        )
      );
      if (selectedCard && selectedCard.cardId === cardId) {
        setSelectedCard((prev) =>
          prev ? { ...prev, quantity: newQuantity } : null
        );
      }
    }
  };

  const removeCard = (cardId: number) => {
    setProxies((prev) => prev.filter((card) => card.cardId !== cardId));
  };

  const openCardPreview = (card: DeckCard) => {
    setSelectedCard(card);
    // Find the full card data from allCards or alternates
    const foundCard = allCards.find(
      (c) =>
        Number(c.id) === card.cardId ||
        c.alternates?.some((alt) => Number(alt.id) === card.cardId)
    );
    if (foundCard) {
      // foundCard is always the base card (parent)
      setSelectedBaseCard(foundCard);

      if (Number(foundCard.id) === card.cardId) {
        // This is the base card itself
        setSelectedFullCard(foundCard);
      } else {
        // This is an alternate - use alt for image but base for info/rulings
        const altCard = foundCard.alternates?.find(
          (alt) => Number(alt.id) === card.cardId
        );
        setSelectedFullCard(altCard || foundCard);
      }
    } else {
      setSelectedFullCard(null);
      setSelectedBaseCard(null);
    }
    setIsCardPreviewOpen(true);
  };

  const empty = proxies.length === 0;

  return (
    <>
      <Sheet
        open={isOpen}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
        full
        title="Tus proxies"
        description={
          <span className="font-oh-mono tabular-nums">
            {cardsLabel(totalCards)} · {sheetsLabel(totalCards)}
          </span>
        }
        footer={
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="lg"
              onClick={() => setProxies([])}
              disabled={empty}
              className="flex-1"
            >
              <RotateCcw className="h-[18px] w-[18px]" aria-hidden />
              Vaciar
            </Button>
            <Button
              size="lg"
              onClick={() => {
                onClose();
                setTimeout(onGeneratePDF, 350);
              }}
              disabled={empty}
              className="flex-[1.6]"
            >
              <Printer className="h-[18px] w-[18px]" aria-hidden />
              Generar PDF
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <span className="text-sm font-semibold text-oh-subtle">Idioma de impresión</span>
            <PrintLanguageSegmented
              value={printLanguage}
              onChange={setPrintLanguage}
              size="md"
              full
            />
          </div>

          {empty ? (
            <EmptyState
              icon={<Layers className="h-6 w-6" aria-hidden />}
              title="Aún no eliges cartas"
              description="Toca cartas del catálogo para sumarlas a tu hoja de impresión."
            />
          ) : (
            <ul className="flex flex-col gap-2">
              {proxies.map((proxy, index) => (
                <ProxySelectedRow
                  key={proxy.cardId}
                  proxy={proxy}
                  index={index}
                  touch
                  onOpen={() => openCardPreview(proxy)}
                  onPreview={() => openCardPreview(proxy)}
                  onQuantityChange={handleQuantityChange}
                />
              ))}
            </ul>
          )}
        </div>
      </Sheet>

      {/* Card Preview Drawer */}
      <ProxyCardPreviewDrawer
        isOpen={isCardPreviewOpen}
        onClose={() => setIsCardPreviewOpen(false)}
        card={selectedCard}
        fullCard={selectedFullCard}
        baseCard={selectedBaseCard}
        onQuantityChange={handleQuantityChange}
        onRemove={removeCard}
      />
    </>
  );
};

export default ProxiesDrawer;
