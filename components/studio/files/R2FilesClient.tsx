"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Check, Copy, ExternalLink, FileQuestion, FolderOpen, Image as ImageIcon, Music, RefreshCw, Video } from "lucide-react";
import {
  StudioBadge,
  StudioBanner,
  StudioButton,
  StudioChips,
  StudioEmpty,
  StudioPage,
  StudioSearchInput,
  StudioSelect,
  StudioToolbar,
} from "@/components/studio/ui";
import { R2_FOLDERS, R2_GROUP_LABEL, r2FolderOf, type R2File, type R2FileKind, type R2ListResult } from "@/lib/r2/folders";

/**
 * Studio → Archivos: lo que hay en R2 para copiar su link sin buscarlo y ver lo que se subió dos veces
 * (mismo contenido = mismo etag, aunque tenga otro nombre). Solo lectura: no borra nada.
 */

type KindFilter = "all" | Exclude<R2FileKind, "other">;

const KIND_LABEL: Record<KindFilter, string> = { all: "Todo", video: "Videos", image: "Imágenes", audio: "Sonidos" };
const KIND_ICON = { video: Video, image: ImageIcon, audio: Music, other: FileQuestion } as const;

const fmtSize = (bytes: number) =>
  bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : bytes >= 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : bytes >= 1e3 ? `${Math.round(bytes / 1e3)} KB` : `${bytes} B`;

const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "2-digit" }) : "";

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const el = document.createElement("textarea");
    el.value = text;
    document.body.appendChild(el);
    el.select();
    document.execCommand("copy");
    el.remove();
  }
}

export default function R2FilesClient() {
  const pathname = usePathname();
  const params = useSearchParams();
  const folder = r2FolderOf(params.get("carpeta")) ?? R2_FOLDERS[0];

  const [files, setFiles] = useState<R2File[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<KindFilter>("all");
  const [onlyDupes, setOnlyDupes] = useState(false);
  const [dupOf, setDupOf] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const request = useRef(0);

  // Carpeta grande: la búsqueda va al servidor (empieza con…). Chica: todo de una vez y se filtra aquí.
  const serverQ = folder.big ? q.trim() : "";

  const load = useCallback(
    async (more: boolean) => {
      const id = ++request.current;
      setLoading(true);
      setError(null);
      try {
        const sp = new URLSearchParams({ folder: folder.prefix });
        if (serverQ) sp.set("q", serverQ);
        if (more && cursor) sp.set("cursor", cursor);
        const res = await fetch(`/api/admin/r2-files?${sp}`, { cache: "no-store" });
        const data = (await res.json()) as R2ListResult & { error?: string };
        if (id !== request.current) return;
        if (!res.ok) throw new Error(data.error || "No pudimos leer R2");
        setFiles((prev) => {
          if (!more) return data.files;
          const seen = new Set(prev.map((f) => f.key));
          return [...prev, ...data.files.filter((f) => !seen.has(f.key))];
        });
        setCursor(data.cursor);
      } catch (err) {
        if (id === request.current) setError(err instanceof Error ? err.message : "No pudimos leer R2");
      } finally {
        if (id === request.current) setLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [folder.prefix, serverQ, cursor]
  );

  // Al cambiar de carpeta o de búsqueda (grande: con una pausa al escribir).
  useEffect(() => {
    const t = setTimeout(() => void load(false), folder.big && serverQ ? 400 : 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [folder.prefix, serverQ]);

  const pickFolder = (prefix: string) => {
    // replaceState (no router.replace): la lista la carga el efecto en el navegador; Next 14.2 sincroniza useSearchParams.
    const sp = new URLSearchParams(params.toString());
    sp.set("carpeta", prefix);
    window.history.replaceState(null, "", `${pathname}?${sp}`);
    setFiles([]);
    setCursor(null);
    setQ("");
    setKind("all");
    setOnlyDupes(false);
    setDupOf(null);
  };

  // Repetidos: mismo contenido (etag) entre lo cargado.
  const copies = useMemo(() => {
    const map = new Map<string, number>();
    for (const f of files) if (f.etag && f.size > 0) map.set(f.etag, (map.get(f.etag) ?? 0) + 1);
    return map;
  }, [files]);
  const dupCount = (f: R2File) => (f.etag ? copies.get(f.etag) ?? 0 : 0);

  const counts = useMemo(() => {
    const c: Record<KindFilter, number> = { all: files.length, video: 0, image: 0, audio: 0 };
    for (const f of files) if (f.kind !== "other") c[f.kind] += 1;
    return c;
  }, [files]);

  const wasted = useMemo(() => {
    let bytes = 0;
    let extra = 0;
    const seen = new Set<string>();
    for (const f of files) {
      if (!f.etag || dupCount(f) < 2) continue;
      if (seen.has(f.etag)) {
        bytes += f.size;
        extra += 1;
      } else seen.add(f.etag);
    }
    return { bytes, extra };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files, copies]);

  const shown = useMemo(() => {
    const needle = folder.big ? "" : q.trim().toLowerCase();
    let list = files.filter(
      (f) =>
        (kind === "all" || f.kind === kind) &&
        (!needle || f.name.toLowerCase().includes(needle)) &&
        (!onlyDupes || dupCount(f) > 1) &&
        (!dupOf || f.etag === dupOf)
    );
    list = [...list].sort((a, b) =>
      onlyDupes || dupOf
        ? (a.etag ?? "").localeCompare(b.etag ?? "") || (a.modified ?? "").localeCompare(b.modified ?? "")
        : folder.group === "uploads"
          ? (b.modified ?? "").localeCompare(a.modified ?? "")
          : a.name.localeCompare(b.name)
    );
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files, q, kind, onlyDupes, dupOf, folder, copies]);

  const copy = async (url: string) => {
    await copyText(url);
    setCopied(url);
    setTimeout(() => setCopied((c) => (c === url ? null : c)), 1500);
  };

  const groups = (["uploads", "catalog"] as const).map((g) => ({ g, folders: R2_FOLDERS.filter((f) => f.group === g) }));

  return (
    <StudioPage size="full">
      <StudioToolbar
        sticky
        left={
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <StudioSelect controlSize="sm" value={folder.prefix} onChange={(e) => pickFolder(e.target.value)} className="w-52">
              {groups.map(({ g, folders }) => (
                <optgroup key={g} label={R2_GROUP_LABEL[g]}>
                  {folders.map((f) => (
                    <option key={f.prefix} value={f.prefix}>
                      {f.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </StudioSelect>
            <StudioSearchInput
              controlSize="sm"
              value={q}
              onChange={(v) => {
                setQ(v);
                setDupOf(null);
              }}
              placeholder={folder.big ? "Código: OP12-041…" : "Buscar por nombre…"}
              containerClassName="w-56"
            />
            {folder.big ? null : (
              <StudioChips<KindFilter>
                value={kind}
                onChange={setKind}
                options={(["all", "video", "image", "audio"] as KindFilter[])
                  .filter((k) => k === "all" || counts[k] > 0)
                  .map((k) => ({ value: k, label: KIND_LABEL[k], count: counts[k] }))}
              />
            )}
            <StudioButton
              size="sm"
              variant={onlyDupes ? "gold" : "secondary"}
              onClick={() => {
                setOnlyDupes((v) => !v);
                setDupOf(null);
              }}
              disabled={!wasted.extra && !onlyDupes}
            >
              Repetidos{wasted.extra ? ` · ${wasted.extra}` : ""}
            </StudioButton>
          </div>
        }
        right={
          <div className="flex items-center gap-2">
            <span className="text-xs tabular-nums text-st-subtle">
              {shown.length} de {files.length}
              {cursor ? "+" : ""} archivos
              {wasted.bytes ? ` · ${fmtSize(wasted.bytes)} repetidos` : ""}
            </span>
            <StudioButton size="icon-sm" variant="ghost" onClick={() => void load(false)} disabled={loading} aria-label="Recargar">
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </StudioButton>
          </div>
        }
      />

      {error ? (
        <StudioBanner tone="danger" onDismiss={() => setError(null)}>
          {error}
        </StudioBanner>
      ) : null}
      {dupOf ? (
        <StudioBanner tone="warning" onDismiss={() => setDupOf(null)}>
          Estos {shown.length} archivos son el MISMO contenido con otro nombre. Usa uno solo.
        </StudioBanner>
      ) : null}
      {folder.big && !serverQ ? (
        <StudioBanner tone="info">
          {folder.label}: hay cientos de miles de archivos. Escribe cómo empieza el nombre (p. ej. OP12-041) para ver todas sus
          versiones y si hay repetidas.
        </StudioBanner>
      ) : null}

      {shown.length ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {shown.map((f) => (
            <FileTile
              key={f.key}
              file={f}
              dup={dupCount(f)}
              copied={copied}
              onCopy={copy}
              onShowDup={() => {
                setDupOf(f.etag);
                setOnlyDupes(false);
              }}
            />
          ))}
        </div>
      ) : loading ? (
        <StudioEmpty icon={FolderOpen} title="Leyendo R2…" />
      ) : (
        <StudioEmpty
          icon={FolderOpen}
          title={files.length ? "Nada con ese filtro" : "Carpeta vacía"}
          description={files.length ? "Prueba con otro nombre o tipo." : undefined}
        />
      )}

      {cursor ? (
        <div className="flex justify-center">
          <StudioButton size="sm" onClick={() => void load(true)} disabled={loading}>
            {loading ? "Cargando…" : "Cargar más"}
          </StudioButton>
        </div>
      ) : null}
    </StudioPage>
  );
}

function FileTile({
  file,
  dup,
  copied,
  onCopy,
  onShowDup,
}: {
  file: R2File;
  dup: number;
  copied: string | null;
  onCopy: (url: string) => void;
  onShowDup: () => void;
}) {
  const Icon = KIND_ICON[file.kind];
  const videoRef = useRef<HTMLVideoElement>(null);
  const isCopied = copied === file.url;

  return (
    <div className={`flex min-w-0 flex-col overflow-hidden rounded-xl border bg-st-surface ${dup > 1 ? "border-st-warn-line" : "border-st-border"}`}>
      <a
        href={file.url}
        target="_blank"
        rel="noreferrer"
        className="relative grid aspect-[3/4] place-items-center overflow-hidden bg-[repeating-conic-gradient(#f4f4f5_0%_25%,#fafafa_0%_50%)] [background-size:16px_16px]"
        title="Abrir en otra pestaña"
        onMouseEnter={() => void videoRef.current?.play().catch(() => undefined)}
        onMouseLeave={() => {
          const el = videoRef.current;
          if (el) {
            el.pause();
            el.currentTime = 1;
          }
        }}
      >
        {file.kind === "video" ? (
          // Cuadro del segundo 1 (muchos clips arrancan en el fondo magenta); al pasar el mouse se reproduce.
          <video ref={videoRef} src={`${file.url}#t=1`} preload="metadata" muted playsInline loop className="h-full w-full object-contain" />
        ) : file.kind === "image" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={file.thumb ?? file.url} alt="" loading="lazy" className="h-full w-full object-contain" />
        ) : (
          <Icon className="h-8 w-8 text-st-faint" />
        )}
        <span className="absolute left-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-md bg-st-surface/90 text-st-subtle shadow-sm">
          <Icon className="h-3.5 w-3.5" />
        </span>
        <ExternalLink className="absolute right-1.5 top-1.5 h-3.5 w-3.5 text-st-subtle" />
      </a>

      {file.kind === "audio" ? <audio src={file.url} controls preload="none" className="h-8 w-full" /> : null}

      <div className="flex min-w-0 flex-col gap-1.5 p-2">
        <span className="truncate text-xs font-medium text-st-ink" title={file.name}>
          {file.name}
        </span>
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums text-st-subtle">
          <span>{fmtSize(file.size)}</span>
          {file.modified ? <span>· {fmtDate(file.modified)}</span> : null}
          {dup > 1 ? (
            <button type="button" onClick={onShowDup} title="Ver las copias">
              <StudioBadge tone="warning">Repetido ×{dup}</StudioBadge>
            </button>
          ) : null}
        </div>
        <StudioButton size="xs" variant={isCopied ? "gold" : "secondary"} onClick={() => onCopy(file.url)} className="w-full justify-center">
          {isCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {isCopied ? "¡Copiado!" : "Copiar link"}
        </StudioButton>
        {file.variants.length ? (
          <div className="flex flex-wrap gap-1">
            {file.variants.map((v) => (
              <button
                key={v.label}
                type="button"
                onClick={() => onCopy(v.url)}
                title={`Copiar el link del tamaño ${v.label}`}
                className={`rounded border px-1.5 py-0.5 text-[10px] ${copied === v.url ? "border-st-ok-line bg-st-ok-soft text-st-ok-ink" : "border-st-border text-st-subtle hover:bg-st-hover"}`}
              >
                {copied === v.url ? "✓" : v.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
