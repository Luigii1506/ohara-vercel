import React, { useState } from "react";
import { Gem } from "lucide-react";

interface ProToggleButtonProps {
  isActive?: boolean;
  onToggle?: (isActive: boolean) => void;
  className?: string;
}

export const ProToggleButton: React.FC<ProToggleButtonProps> = ({
  isActive: controlledIsActive,
  onToggle,
  className = "",
}) => {
  const [internalIsActive, setInternalIsActive] = useState(false);

  // Use controlled state if provided, otherwise use internal state
  const isActive =
    controlledIsActive !== undefined ? controlledIsActive : internalIsActive;

  const handleToggle = () => {
    const newState = !isActive;
    if (controlledIsActive === undefined) {
      setInternalIsActive(newState);
    }
    onToggle?.(newState);
  };

  return (
    <button
      onClick={handleToggle}
      aria-pressed={isActive}
      className={`
        oh-press group relative inline-flex h-10 items-center overflow-hidden rounded-oh-control px-5 text-sm font-semibold
        outline-none transition-all duration-300 focus-visible:ring-2 focus-visible:ring-oh-gold
        ${
          isActive
            ? "bg-oh-gold text-oh-on-gold shadow-oh-card"
            : "border border-oh-border bg-oh-surface text-oh-ink shadow-oh-xs hover:border-oh-ink/30"
        }
        ${className}
      `}
      type="button"
    >
      {/* Brillo que cruza al pasar el mouse */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-oh-surface/30 to-transparent opacity-0 transition-all duration-700 ease-out group-hover:translate-x-full group-hover:opacity-100"
      />

      <span className="relative flex items-center gap-2">
        <Gem
          aria-hidden
          className={`h-[18px] w-[18px] transition-transform duration-300 group-hover:rotate-12 ${
            isActive ? "text-oh-on-gold" : "text-oh-gold-ink"
          }`}
        />
        <span className="hidden font-semibold tracking-wide sm:block">
          {isActive ? "PRO ACTIVADO" : "ACTIVAR PRO"}
        </span>
      </span>
    </button>
  );
};
