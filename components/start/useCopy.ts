"use client";

import { useEffect, useRef, useState } from "react";

/** Copiar y decir «¡Copiado!» un momento. */
export function useCopy(ms = 1800) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);
  useEffect(() => () => void (timer.current && window.clearTimeout(timer.current)), []);
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), ms);
    } catch {
      setCopied(false);
    }
  };
  return { copied, copy };
}
