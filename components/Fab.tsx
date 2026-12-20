"use client";

import type * as React from "react";
import { Button } from "@/components/ui/button";
import { ArrowUp } from "lucide-react";
import clsx from "clsx";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface FABProps {
  onClick?: () => void;
  size?: "small" | "medium" | "large";
}

const sizeClasses = {
  small: "w-8 h-8",
  medium: "w-12 h-12",
  large: "w-16 h-16",
};

const FAB: React.FC<FABProps> = ({ onClick, size = "medium" }) => {
  const handleClick = () => {
    if (onClick) {
      onClick();
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="default"
            size="icon"
            className={clsx(
              // Celular: arriba de las pestañas de abajo (+ área segura). Escritorio: esquina.
              "oh-press oh-rise fixed bottom-[calc(var(--oh-tabbar-h)+12px+env(safe-area-inset-bottom))] right-4 z-[50] flex items-center justify-center rounded-full bg-oh-primary text-oh-on-primary shadow-oh-pop hover:bg-oh-primary hover:opacity-90 md:bottom-8 md:right-8 [&_svg]:size-5",
              sizeClasses[size]
            )}
            onClick={handleClick}
            aria-label="Volver arriba"
          >
            <ArrowUp size={20} aria-hidden />
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          <p>Volver arriba</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
};

export default FAB;
