import React from "react";
import { FolderOpen } from "lucide-react";

interface FolderTabProps {
  label: string;
  className?: string;
}

export const FolderTab: React.FC<FolderTabProps> = ({
  label,
  className = "",
}) => {
  return (
    <div className={`absolute -top-6 left-6 z-20 hidden md:block ${className}`}>
      {/* Tab Base */}
      <div
        className="relative border border-b-0 border-oh-border bg-oh-gold-soft shadow-oh-card"
        style={{
          clipPath: "polygon(8px 0%, calc(100% - 8px) 0%, 100% 100%, 0% 100%)",
          paddingLeft: "16px",
          paddingRight: "16px",
          paddingTop: "8px",
          paddingBottom: "12px",
          minWidth: "80px",
        }}
      >
        {/* Tab Content */}
        <div className="flex items-center gap-2">
          {/* Small folder icon */}
          <FolderOpen className="h-3.5 w-3.5 text-oh-gold-ink" aria-hidden />

          {/* Label */}
          <span className="font-oh-mono text-xs font-medium uppercase tracking-wide text-oh-gold-ink">
            {label}
          </span>
        </div>

        {/* Cinta adhesiva */}
        <div className="absolute -top-1 left-1/2 h-2 w-8 -translate-x-1/2 rounded-sm bg-oh-gold/50" />
      </div>

      {/* Drop shadow */}
      <div
        className="absolute top-0 left-0 bg-black/10 -z-10"
        style={{
          clipPath: "polygon(8px 0%, calc(100% - 8px) 0%, 100% 100%, 0% 100%)",
          width: "100%",
          height: "100%",
          transform: "translate(2px, 2px)",
        }}
      />
    </div>
  );
};
