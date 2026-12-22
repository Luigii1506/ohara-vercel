"use client";

import { ClipboardPaste, Layers, Printer, RotateCcw } from "lucide-react";
import { useState } from "react";
import { DeckCard, CardWithCollectionData } from "@/types";
import { Button, EmptyState, Sheet } from "@/components/oh";
import ProxyCardPreviewDrawer from "./ProxyCardPreviewDrawer";
import { usePrintQueueStore } from "@/store/printQueueStore";
import {
  PrintLanguageSegmented,
  ProxySelectedRow,
  cardsLabel,
  useSheetInfo,
} from "./ProxySelectedList";
import { useI18n } from "@/components/i18n/I18nProvider";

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
  /** Tocar una carta = «Elige el arte». */
  onOpenArt: (cardId: number) => void;
  onPasteList: () => void;
  allCards?: CardWithCollectionData[];
  /** «Elige el arte» va DENTRO de la hoja (diálogo anidado) para no pelear por el foco. */
  artPicker?: React.ReactNode;
}

const ProxiesDrawer: React.FC<ProxiesDrawerProps> = ({
  isOpen,
  onClose,
  proxies,
  setProxies,
  onGeneratePDF,
  onOpenArt,
  onPasteList,
  allCards = [],
  artPicker,
}) => {
  const { sheetsLabel } = useSheetInfo();
  const { tx, lang } = useI18n();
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
        title={tx("Tus proxies", "Your proxies")}
        description={
          <span className="font-oh-mono tabular-nums">
            {cardsLabel(totalCards, lang)} · {sheetsLabel(totalCards)}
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
              {tx("Vaciar", "Clear")}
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
              {tx("Imprimir / PDF", "Print / PDF")}
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <span className="text-sm font-semibold text-oh-subtle">{tx("Idioma de impresión", "Card language")}</span>
            <PrintLanguageSegmented
              value={printLanguage}
              onChange={setPrintLanguage}
              size="md"
              full
            />
          </div>

          <Button variant="secondary" size="md" block onClick={onPasteList}>
            <ClipboardPaste className="h-[18px] w-[18px]" aria-hidden />
            {tx("Pegar lista de mi mazo", "Paste my deck list")}
          </Button>

          {empty ? (
            <EmptyState
              icon={<Layers className="h-6 w-6" aria-hidden />}
              title={tx("Aún no eliges cartas", "No cards picked yet")}
              description={tx(
                "Toca cartas del catálogo para sumarlas a tu hoja de impresión.",
                "Tap cards in the catalog to add them to your print sheet.",
              )}
            />
          ) : (
            <ul className="flex flex-col gap-2">
              {proxies.map((proxy, index) => (
                <ProxySelectedRow
                  key={proxy.cardId}
                  proxy={proxy}
                  index={index}
                  touch
                  onOpen={() => onOpenArt(proxy.cardId)}
                  onPreview={() => openCardPreview(proxy)}
                  onQuantityChange={handleQuantityChange}
                />
              ))}
            </ul>
          )}
        </div>
        {artPicker}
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
