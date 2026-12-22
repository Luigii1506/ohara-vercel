"use client";

import type React from "react";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Trash } from "lucide-react";
import { useI18n } from "@/components/i18n/I18nProvider";

interface ConfirmationModalProps {
  title?: string;
  description?: string;
  onConfirm: () => void;
  trigger?: React.ReactNode;
}

export default function ConfirmationModal({
  title,
  description,
  onConfirm,
  trigger,
}: ConfirmationModalProps) {
  const { tx } = useI18n();
  const [open, setOpen] = useState(false);

  const handleConfirm = () => {
    onConfirm();
    setOpen(false);
  };

  return (
    <>
      {trigger ? (
        <div onClick={() => setOpen(true)}>{trigger}</div>
      ) : (
        <Button
          variant="destructive"
          size="sm"
          onClick={() => setOpen(true)}
          className="flex items-center gap-1"
        >
          <Trash className="h-4 w-4" />
          <span>{tx("Eliminar", "Delete")}</span>
        </Button>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{title ?? tx("¿Estás seguro?", "Are you sure?")}</DialogTitle>
            <DialogDescription>
              {description ??
                tx(
                  "Esta acción no se puede deshacer. Esto eliminará permanentemente este elemento.",
                  "This can’t be undone. This will permanently delete this item."
                )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              className="mt-2 sm:mt-0"
            >
              {tx("Cancelar", "Cancel")}
            </Button>
            <Button type="button" variant="destructive" onClick={handleConfirm}>
              {tx("Eliminar", "Delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
