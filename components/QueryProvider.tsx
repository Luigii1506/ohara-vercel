"use client";

import { QueryClient } from "@tanstack/react-query";
import { PersistQueryClientProvider, type Persister } from '@tanstack/react-query-persist-client';
import { useState, useEffect, lazy, Suspense } from "react";
import { createIDBPersister } from '@/lib/idbPersister';
import { clearOldCache } from '@/lib/clearOldCache';

// ✅ Dynamic import para excluir devtools de producción
const ReactQueryDevtools =
  process.env.NODE_ENV === 'development'
    ? lazy(() =>
        import('@tanstack/react-query-devtools').then((m) => ({
          default: m.ReactQueryDevtools,
        }))
      )
    : () => null;

const SERVER_PERSISTER: Persister = {
  persistClient: async () => {},
  restoreClient: async () => undefined,
  removeClient: async () => {},
};

export default function QueryProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  // Limpiar cache antiguo (migración a IndexedDB).
  useEffect(() => {
    clearOldCache();
  }, []);

  // ✅ OPTIMIZADO: Configuración para máximo rendimiento
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // ⚡ Cache settings
            gcTime: 1000 * 60 * 60 * 24, // 24 horas - debe ser >= maxAge del persister
            staleTime: 1000 * 60 * 60, // 1 hora - datos considerados "fresh"

            // 🎯 Refetch behavior (optimizado para cache-first)
            refetchOnWindowFocus: false, // No refetch al volver a la pestaña
            refetchOnMount: false, // No refetch al montar componente
            refetchOnReconnect: true, // Solo refetch cuando se recupera conexión

            // 📡 Network mode (prioriza cache)
            networkMode: 'offlineFirst', // Funciona sin internet

            // 🔄 Retry strategy
            retry: 2,
            retryDelay: (attemptIndex) =>
              Math.min(1000 * 2 ** attemptIndex, 10000),
          },
          mutations: {
            retry: 1,
            networkMode: 'online',
          },
        },
      })
  );

  // ✅ IndexedDB persister (50MB-1GB vs 5-10MB localStorage). En el servidor no hay IndexedDB: uno que no hace nada.
  // SIEMPRE el mismo proveedor (2026-12-20): antes el primer dibujo usaba QueryClientProvider y luego cambiaba a
  // PersistQueryClientProvider; al cambiar de tipo, React tiraba y volvía a montar TODA la app, y cada página pedía
  // dos veces todo al abrir (la carpeta 2×, la sesión 3×, los avisos 2×).
  const [persister] = useState<Persister>(() =>
    typeof window !== 'undefined' ? createIDBPersister('oharatcg-cache') : SERVER_PERSISTER
  );

  // ✅ PersistQueryClientProvider (servidor y cliente): mientras restaura de IndexedDB las consultas esperan.
  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister,
        maxAge: 1000 * 60 * 60 * 24, // 24 horas
        buster: 'v3', // ✅ ACTUALIZADO: Invalida cache anterior (v2 → v3)

        // ⚡ OPTIMIZADO: Persistir datos de cartas y torneos
        dehydrateOptions: {
          shouldDehydrateQuery: (query) => {
            // Persistir cards y tournaments para navegación instantánea
            const key = query.queryKey[0];
            return key === 'cards' || key === 'tournaments';
          },
        },
      }}
    >
      {children}

      {/* 🛠️ DevTools - Solo en desarrollo con lazy loading */}
      {process.env.NODE_ENV === "development" && (
        <Suspense fallback={null}>
          <ReactQueryDevtools
            initialIsOpen={false}
            buttonPosition="bottom-left"
          />
        </Suspense>
      )}
    </PersistQueryClientProvider>
  );
}
