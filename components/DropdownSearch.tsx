"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { SearchField } from "@/components/oh/primitives";
import { useI18n } from "@/components/i18n/I18nProvider";

type SearchSuggestion = {
  id: number | string;
  value: string;
  label?: string;
  /** Código del set (OP18, ST-01, EB05…): va primero y en grande para que se reconozca al instante. */
  code?: string | null;
  /** Tipo: «Booster», «Pre-release», «Mazo de inicio», «Promos»… */
  kind?: string;
};

interface DropdownSearchProps {
  search: string;
  setSearch: (value: string) => void;
  placeholder?: string;
  isInputClear?: boolean;
  setIsInputClear?: (value: boolean) => void;
  suggestionsEndpoint?: string;
  onSuggestionSelect?: (suggestion: SearchSuggestion) => void;
  onSearchInputChange?: (value: string) => void;
}

export type DropdownSearchHandle = {
  focus: () => void;
  clear: () => void;
  hasText: () => boolean;
  isFocused: () => boolean;
  isVisible: () => boolean;
};

const DropdownSearch = React.forwardRef<DropdownSearchHandle, DropdownSearchProps>(
  function DropdownSearch(
    {
      search,
      setSearch,
      placeholder: placeholderProp,
      isInputClear,
      setIsInputClear,
      suggestionsEndpoint,
      onSuggestionSelect,
      onSearchInputChange,
    }: DropdownSearchProps,
    ref
  ) {
  const { tx } = useI18n();
  const placeholder = placeholderProp ?? tx("Buscar en la lista de cartas", "Search from card list");
  const [inputValue, setInputValue] = React.useState(search);
  const [suggestions, setSuggestions] = React.useState<SearchSuggestion[]>([]);
  const [isSuggestionsOpen, setIsSuggestionsOpen] = React.useState(false);
  const [highlightedIndex, setHighlightedIndex] = React.useState(-1);
  const [isLoadingSuggestions, setIsLoadingSuggestions] = React.useState(false);
  const [portalReady, setPortalReady] = React.useState(false);
  const [floatingStyle, setFloatingStyle] = React.useState<React.CSSProperties>({
    top: 0,
    left: 0,
    minWidth: 0,
    maxWidth: 0,
  });
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const wrapperRef = React.useRef<HTMLDivElement | null>(null);
  const requestIdRef = React.useRef(0);
  // Selecting a suggestion sets inputValue to that suggestion's own text,
  // which still matches itself (and near-duplicates like "X Pre-Release") in
  // the suggestions endpoint — the normal fetch effect would reopen the
  // dropdown right after closing it. This flag suppresses auto-reopen until
  // the user actually types again (onChange clears it).
  const skipAutoOpenRef = React.useRef(false);

  const applySearch = React.useCallback(
    (value: string) => {
      setIsInputClear && setIsInputClear(false);
      setSearch(value);
    },
    [setSearch, setIsInputClear]
  );

  const handleSearch = React.useCallback(() => {
    skipAutoOpenRef.current = true;
    applySearch(inputValue);
    setIsSuggestionsOpen(false);
  }, [applySearch, inputValue]);

  // Busca solo al dejar de escribir (como el resto de la web), sin botón «Buscar».
  const searchRef = React.useRef(search);
  searchRef.current = search;
  React.useEffect(() => {
    if (inputValue === searchRef.current) return;
    const timer = window.setTimeout(() => applySearch(inputValue), 500);
    return () => window.clearTimeout(timer);
  }, [inputValue, applySearch]);

  const handleSuggestionSelect = React.useCallback(
    (suggestion: SearchSuggestion) => {
      skipAutoOpenRef.current = true;
      setInputValue(suggestion.value);
      applySearch(suggestion.value);
      onSuggestionSelect?.(suggestion);
      setSuggestions([]);
      setHighlightedIndex(-1);
      setIsSuggestionsOpen(false);
      inputRef.current?.focus();
    },
    [applySearch, onSuggestionSelect]
  );

  const handleClear = React.useCallback(() => {
    requestIdRef.current += 1;
    skipAutoOpenRef.current = true;
    setInputValue("");
    setSearch("");
    onSearchInputChange?.("");
    setSuggestions([]);
    setHighlightedIndex(-1);
    setIsSuggestionsOpen(false);
  }, [onSearchInputChange, setSearch]);

  React.useImperativeHandle(
    ref,
    () => ({
      focus: () => {
        inputRef.current?.focus();
      },
      clear: () => {
        handleClear();
      },
      hasText: () => inputValue.trim().length > 0,
      isFocused: () => document.activeElement === inputRef.current,
      isVisible: () => {
        const element = inputRef.current;
        if (!element) return false;
        return element.offsetParent !== null;
      },
    }),
    [handleClear, inputValue]
  );

  const handleKeyDown = React.useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "ArrowDown") {
        if (!suggestions.length) return;
        e.preventDefault();
        skipAutoOpenRef.current = false;
        setIsSuggestionsOpen(true);
        setHighlightedIndex((prev) =>
          prev < suggestions.length - 1 ? prev + 1 : 0
        );
        return;
      }

      if (e.key === "ArrowUp") {
        if (!suggestions.length) return;
        e.preventDefault();
        skipAutoOpenRef.current = false;
        setIsSuggestionsOpen(true);
        setHighlightedIndex((prev) =>
          prev > 0 ? prev - 1 : suggestions.length - 1
        );
        return;
      }

      if (e.key === "Enter") {
        e.preventDefault();
        if (isSuggestionsOpen && highlightedIndex >= 0 && suggestions[highlightedIndex]) {
          handleSuggestionSelect(suggestions[highlightedIndex]);
          return;
        }
        handleSearch();
        return;
      }

      if (e.key === "Escape") {
        skipAutoOpenRef.current = true;
        setIsSuggestionsOpen(false);
        setHighlightedIndex(-1);
      }
    },
    [
      handleSearch,
      handleSuggestionSelect,
      highlightedIndex,
      isSuggestionsOpen,
      suggestions,
    ]
  );

  React.useEffect(() => {
    if (isInputClear) {
      setInputValue("");
    }
  }, [isInputClear]);

  React.useEffect(() => {
    setInputValue(search);
  }, [search]);

  React.useEffect(() => {
    setPortalReady(true);
  }, []);

  React.useEffect(() => {
    if (!suggestionsEndpoint) return;

    const query = inputValue.trim();
    if (query.length < 2) {
      requestIdRef.current += 1;
      setSuggestions([]);
      setHighlightedIndex(-1);
      setIsSuggestionsOpen(false);
      setIsLoadingSuggestions(false);
      return;
    }

    const currentRequestId = ++requestIdRef.current;
    setIsLoadingSuggestions(true);

    const timeout = window.setTimeout(async () => {
      try {
        const response = await fetch(
          `${suggestionsEndpoint}?query=${encodeURIComponent(query)}&limit=8`,
          { cache: "no-store" }
        );
        if (!response.ok) {
          throw new Error("Failed to fetch suggestions");
        }

        const data = await response.json();
        if (requestIdRef.current !== currentRequestId) return;

        const nextSuggestions = Array.isArray(data?.suggestions)
          ? data.suggestions
          : [];

        setSuggestions(nextSuggestions);
        setHighlightedIndex(-1);
        // Desktop and mobile both render a DropdownSearch sharing the same
        // `search` state; only one is visible at a time via CSS, but both
        // stay mounted and both run this fetch when `search` changes. Only
        // open the dropdown in the instance the user is actually focused
        // on — otherwise the hidden twin pops its portal open too. Also
        // respect skipAutoOpenRef so selecting/clearing/searching doesn't
        // get reopened by this same fetch resolving with matches for the
        // text it just set (see skipAutoOpenRef comment above).
        setIsSuggestionsOpen(
          !skipAutoOpenRef.current &&
            nextSuggestions.length > 0 &&
            document.activeElement === inputRef.current
        );
      } catch (error) {
        if (requestIdRef.current !== currentRequestId) return;
        console.error("Autocomplete suggestion error:", error);
        setSuggestions([]);
        setHighlightedIndex(-1);
        setIsSuggestionsOpen(false);
      } finally {
        if (requestIdRef.current === currentRequestId) {
          setIsLoadingSuggestions(false);
        }
      }
    }, 180);

    return () => window.clearTimeout(timeout);
  }, [inputValue, suggestionsEndpoint]);

  const updateFloatingPosition = React.useCallback(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;

    const rect = wrapper.getBoundingClientRect();
    const viewportPadding = 16;
    const preferredWidth = Math.max(rect.width, 420);
    const maxWidth = Math.max(
      rect.width,
      window.innerWidth - viewportPadding * 2
    );
    const nextWidth = Math.min(preferredWidth, maxWidth);
    const maxLeft = window.innerWidth - viewportPadding - nextWidth;
    const nextLeft = Math.min(
      Math.max(rect.left, viewportPadding),
      Math.max(viewportPadding, maxLeft)
    );

    setFloatingStyle({
      top: rect.bottom + 8,
      left: nextLeft,
      minWidth: rect.width,
      maxWidth: maxWidth,
      width: nextWidth,
    });
  }, []);

  React.useEffect(() => {
    if (!isSuggestionsOpen && !(isLoadingSuggestions && inputValue.trim().length >= 2)) {
      return;
    }

    updateFloatingPosition();

    const handleViewportChange = () => updateFloatingPosition();
    window.addEventListener("resize", handleViewportChange);
    window.addEventListener("scroll", handleViewportChange, true);

    return () => {
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("scroll", handleViewportChange, true);
    };
  }, [
    inputValue,
    isLoadingSuggestions,
    isSuggestionsOpen,
    updateFloatingPosition,
  ]);

  const suggestionsDropdown =
    suggestionsEndpoint && isSuggestionsOpen && suggestions.length > 0 ? (
      <div
        className="oh-fade fixed z-[100000] overflow-hidden rounded-oh-card border border-oh-border bg-oh-raised font-oh-sans text-oh-ink shadow-oh-pop"
        style={floatingStyle}
      >
        <div className="border-b border-oh-border/70 px-3.5 py-2 text-[11px] font-bold uppercase tracking-[0.14em] text-oh-subtle">
          Sets
        </div>
        <div className="max-h-72 overflow-y-auto py-1">
          {suggestions.map((suggestion, index) => {
            const isActive = index === highlightedIndex;
            return (
              <button
                key={suggestion.id}
                type="button"
                onMouseDown={(event) => {
                  event.preventDefault();
                  handleSuggestionSelect(suggestion);
                }}
                className={`flex min-h-[48px] w-full items-center gap-3 px-3.5 py-2 text-left transition-colors ${
                  isActive
                    ? "bg-oh-gold-soft text-oh-gold-ink"
                    : "text-oh-ink hover:bg-oh-muted"
                }`}
              >
                {suggestion.code ? (
                  <span className="inline-flex h-7 w-[84px] shrink-0 items-center justify-center rounded-oh-badge bg-oh-primary px-1.5 font-oh-mono text-[11px] font-bold tracking-wide text-oh-on-primary">
                    {suggestion.code}
                  </span>
                ) : null}
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="block text-sm font-semibold leading-5 whitespace-normal break-words">
                    {suggestion.label ?? suggestion.value}
                  </span>
                  {suggestion.kind ? (
                    <span className="text-xs leading-4 text-oh-subtle">{suggestion.kind}</span>
                  ) : null}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    ) : null;

  const loadingDropdown =
    suggestionsEndpoint &&
    isLoadingSuggestions &&
    inputValue.trim().length >= 2 &&
    suggestions.length === 0 ? (
      <div
        className="fixed z-[100000] flex items-center gap-2 rounded-oh-card border border-oh-border bg-oh-raised px-3.5 py-2.5 font-oh-sans text-sm text-oh-subtle shadow-oh-pop"
        style={floatingStyle}
      >
        <span className="oh-live-dot h-1.5 w-1.5 rounded-full bg-oh-gold" aria-hidden />
        {tx("Buscando sets…", "Searching sets…")}
      </div>
    ) : null;

  return (
    // Mismo buscador de toda la web (SearchField): busca mientras escribes (0.5 s) o con Enter.
    <div ref={wrapperRef} className="w-full min-w-0">
      <SearchField
        ref={inputRef}
        placeholder={placeholder}
        value={inputValue}
        onChange={(e) => {
          const nextValue = e.target.value;
          skipAutoOpenRef.current = false;
          setInputValue(nextValue);
          onSearchInputChange?.(nextValue);
          setHighlightedIndex(-1);
        }}
        onKeyDown={handleKeyDown}
        onFocus={() => {
          if (skipAutoOpenRef.current) return;
          if (suggestions.length > 0) {
            setIsSuggestionsOpen(true);
          }
        }}
        onBlur={() => {
          window.setTimeout(() => {
            setIsSuggestionsOpen(false);
          }, 120);
        }}
        onClear={handleClear}
        aria-label={placeholder}
        enterKeyHint="search"
        autoComplete="off"
      />
      {portalReady && typeof document !== "undefined"
        ? createPortal(
            <>
              {suggestionsDropdown}
              {loadingDropdown}
            </>,
            document.body
          )
        : null}
    </div>
  );
}
);

export default DropdownSearch;
