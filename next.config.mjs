import { existsSync } from "node:fs";
import withPWAInit from "@ducanh2912/next-pwa";
import withBundleAnalyzer from "@next/bundle-analyzer";

const bundleAnalyzer = withBundleAnalyzer({
  enabled: process.env.ANALYZE === 'true',
});

const withPWA = withPWAInit({
  dest: "public",
  cacheOnFrontEndNav: false, // ❌ No cachear navegación
  cacheStartUrl: false, // ❌ Tampoco la página de inicio (no se cachean páginas)
  aggressiveFrontEndNavCaching: false, // ❌ No precachear páginas
  reloadOnOnline: false,
  swcMinify: true,
  disable: false, // ✅ ACTIVADO solo para cache de imágenes
  // ❌ SIN fallbacks offline
  workboxOptions: {
    skipWaiting: true,
    clientsClaim: true,
    disableDevLogs: true,
    // Limitar tamaño máximo de caché para evitar llenar disco
    maximumFileSizeToCacheInBytes: 5 * 1024 * 1024, // 5MB máximo por archivo
    // NADA de precarga (2026-12-23): antes cada visitante bajaba al abrir la web ~49 MB de public/ (efectos del
    // overlay de OBS, assets viejos) + los ~450 JS de TODAS las páginas (Studio y /admin incluidos). Ahora todo se
    // guarda conforme se usa (runtimeCaching de abajo). `[]` = no armar la lista de public/; `/.*/` = ningún archivo
    // del build.
    additionalManifestEntries: [],
    exclude: [/.*/],
    // Borra de los teléfonos la precarga vieja (esos ~49 MB) al activarse el nuevo service worker.
    cleanupOutdatedCaches: true,
    // ❌ NO precachear páginas - solo runtime caching de imágenes
    runtimeCaching: [
      // ❌ NO cachear navegación ni páginas - solo imágenes y assets
      // ✅ ASSETS ESTÁTICOS (_next/static) - CacheFirst (inmutable)
      {
        // Workbox compara la URL COMPLETA (https://…): con «^\/_next» esta regla nunca aplicaba.
        urlPattern: /^https?:\/\/[^/]+\/_next\/static\/.*/i,
        handler: "CacheFirst",
        options: {
          cacheName: "next-static-assets",
          expiration: {
            maxEntries: 200,
            maxAgeSeconds: 365 * 24 * 60 * 60, // 1 año (inmutable)
          },
        },
      },
      // ✅ ASSETS DE BUILD (_next/data) - StaleWhileRevalidate
      {
        urlPattern: /^https?:\/\/[^/]+\/_next\/data\/.*/i,
        handler: "StaleWhileRevalidate",
        options: {
          cacheName: "next-data",
          expiration: {
            maxEntries: 100,
            maxAgeSeconds: 24 * 60 * 60, // 1 día
          },
        },
      },
      // KeyCDN - Tu CDN principal (PRIORIDAD MÁXIMA)
      {
        urlPattern: /^https:\/\/.*\.kxcdn\.com\/.*$/i,
        handler: "CacheFirst",
        options: {
          cacheName: "keycdn-optimized-images",
          expiration: {
            maxEntries: 5000, // Más espacio para imágenes optimizadas
            maxAgeSeconds: 365 * 24 * 60 * 60, // 1 año (immutable)
          },
          cacheableResponse: {
            statuses: [0, 200],
          },
          // Plugin para cachear diferentes tamaños de la misma imagen
          plugins: [
            {
              cacheKeyWillBeUsed: async ({ request }) => {
                // Cachear por URL completa incluyendo query params (width, quality, etc)
                return request.url;
              },
            },
          ],
        },
      },
      // DigitalOcean Spaces (fallback)
      {
        urlPattern: /^https:\/\/.*\.digitaloceanspaces\.com\/.*$/i,
        handler: "CacheFirst",
        options: {
          cacheName: "card-images-spaces",
          expiration: {
            maxEntries: 3000,
            maxAgeSeconds: 365 * 24 * 60 * 60, // 1 año
          },
          cacheableResponse: {
            statuses: [0, 200],
          },
        },
      },
      // dotgg
      {
        urlPattern: /^https:\/\/static\.dotgg\.gg\/.*$/i,
        handler: "CacheFirst",
        options: {
          cacheName: "card-images-dotgg",
          expiration: {
            maxEntries: 1000,
            maxAgeSeconds: 180 * 24 * 60 * 60, // 6 meses
          },
        },
      },
      // Official site
      {
        urlPattern: /^https:\/\/en\.onepiece-cardgame\.com\/.*$/i,
        handler: "CacheFirst",
        options: {
          cacheName: "card-images-official",
          expiration: {
            maxEntries: 1000,
            maxAgeSeconds: 180 * 24 * 60 * 60, // 6 meses
          },
        },
      },
      // ✅ ELIMINADO: Cache de API - TanStack Query maneja esto en IndexedDB
      // El Service Worker ahora SOLO cachea assets estáticos (imágenes, fonts)
      // Los juegos (dueño 2027-01-01: «que siempre carguen»). Lo de /a/ trae su huella en el nombre: una vez guardado, el juego abre con lo que ya tiene el teléfono.
      {
        urlPattern: /^https?:\/\/[^/]+\/juegos-listos\/a\/.*/i,
        handler: "CacheFirst",
        options: { cacheName: "juegos", expiration: { maxEntries: 160, maxAgeSeconds: 60 * 24 * 60 * 60, purgeOnQuotaError: true }, cacheableResponse: { statuses: [200] } },
      },
      // La página del juego SIEMPRE se pide primero (dice qué versión toca: el teléfono y la sala deben traer las mismas reglas); la guardada solo sale si no hay internet.
      {
        urlPattern: /^https?:\/\/[^/]+\/juegos\/[a-z]+\/index\.html/i,
        handler: "NetworkFirst",
        options: { cacheName: "juegos-paginas", expiration: { maxEntries: 60, maxAgeSeconds: 24 * 60 * 60 }, cacheableResponse: { statuses: [200] } },
      },
      {
        urlPattern: /\.(?:png|jpg|jpeg|webp|svg|gif)$/i,
        handler: "CacheFirst",
        options: {
          cacheName: "static-images",
          expiration: {
            maxEntries: 100,
            maxAgeSeconds: 7 * 24 * 60 * 60,
          },
        },
      },
      {
        urlPattern: /^https:\/\/fonts\.(?:gstatic|googleapis)\.com\/.*/i,
        handler: "CacheFirst",
        options: {
          cacheName: "google-fonts",
          expiration: {
            maxEntries: 30,
            maxAgeSeconds: 365 * 24 * 60 * 60,
          },
        },
      },
    ],
  },
});

// Los juegos ya armados por scripts/juegos-build.mjs (compactos y con huella en el nombre). Si no están, se sirven los de public/juegos/ tal cual: también funcionan.
const JUEGOS_LISTOS = process.env.NODE_ENV === "production" && existsSync("public/juegos-listos/listos.json");

/** @type {import('next').NextConfig} */
const nextConfig = {
  async rewrites() {
    return { beforeFiles: JUEGOS_LISTOS ? [{ source: "/juegos/:juego([a-z]+)/index.html", destination: "/juegos-listos/:juego/index.html" }] : [], afterFiles: [], fallback: [] };
  },
  async headers() {
    return [
      // Lleva su huella en el nombre: si cambia, es otro archivo. El teléfono lo guarda y no lo vuelve a pedir.
      { source: "/juegos-listos/a/:archivo*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      // Las portadas casi no cambian: un día sin preguntar, y una semana enseñando la guardada mientras pregunta.
      { source: "/juegos/:juego/:portada(portada.*\\.webp)", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
    ];
  },
  // Enlaces viejos del botón "Compartir" de listas apuntaban a /shared-lists/:id
  // (ruta que nunca existió). La página real de una lista es /lists/:id.
  async redirects() {
    return [
      {
        source: "/shared-lists/:id",
        destination: "/lists/:id",
        permanent: true,
      },
      // El producto se llama «Mistery Pack»: que la URL con «i» también lleve al panel.
      // /studio → En vivo aquí (no con redirect() en la página: Next lo manda dentro del HTML y el
      // router truena al hidratar con React #310).
      // «Los dos cofres» ahora es uno de los juegos (los códigos ya mandados son /cofres#ABCD-EFGH: el # se conserva).
      // Lo que sale en el stream: «oharatcg.com/jugar».
      { source: "/jugar", destination: "/juegos", permanent: false },
      { source: "/cofres", destination: "/juegos", permanent: false },
      { source: "/studio/cofres", destination: "/studio/juegos", permanent: false },
      { source: "/studio/juegos/reglas", destination: "/studio/juegos/todos", permanent: false },
      { source: "/studio/juegos/cartas", destination: "/studio/juegos/todos?ver=premios", permanent: false },
      { source: "/studio/juegos/stream", destination: "/studio/juegos/todos?ver=stream", permanent: false },
      { source: "/studio/juegos/links", destination: "/studio/juegos/todos?juego=cofres&ver=links", permanent: false },
      { source: "/studio", destination: "/studio/en-vivo", permanent: false },
      { source: "/admin/mistery", destination: "/studio/mystery", permanent: false },
      // Las herramientas del stream se mudaron a Ohara Studio (/studio). Los links
      // viejos (favoritos, extensión, README) siguen funcionando; ?tab= y ?folder= se conservan.
      { source: "/admin/live-desk", destination: "/studio/en-vivo", permanent: false },
      { source: "/admin/live-stream", destination: "/studio/en-vivo", permanent: false },
      { source: "/admin/live-scan", destination: "/studio/en-vivo/escaner", permanent: false },
      { source: "/admin/mystery", destination: "/studio/mystery", permanent: false },
      { source: "/admin/ventas", destination: "/studio/pedidos", permanent: false },
      { source: "/admin/clientes", destination: "/studio/clientes", permanent: false },
      { source: "/admin/clientes/:ref", destination: "/studio/clientes/:ref", permanent: false },
      { source: "/admin/live-voz", destination: "/studio/ajustes/voz", permanent: false },
      {
        source: "/admin/live-assistant",
        has: [{ type: "query", key: "tab", value: "lives" }],
        destination: "/studio/historial",
        permanent: false,
      },
      // La Comunidad de Muse vive en Clientes (fase 4).
      {
        source: "/admin/live-assistant",
        has: [{ type: "query", key: "tab", value: "community" }],
        destination: "/studio/clientes?filter=chat",
        permanent: false,
      },
      {
        source: "/studio/muse",
        has: [{ type: "query", key: "tab", value: "community" }],
        destination: "/studio/clientes?filter=chat",
        permanent: false,
      },
      { source: "/admin/live-assistant", destination: "/studio/muse", permanent: false },
    ];
  },

  // Optimizaciones de rendimiento
  compress: true, // Habilitar compresión gzip
  swcMinify: true, // Minificación más rápida con SWC

  // Optimizaciones de producción
  productionBrowserSourceMaps: false, // Deshabilitar source maps en producción

  // Optimización de CSS
  compiler: {
    removeConsole: process.env.NODE_ENV === 'production' ? {
      exclude: ['error', 'warn'],
    } : false,
  },

  // Optimización de módulos - Tree shaking automático
  modularizeImports: {
    'lucide-react': {
      transform: 'lucide-react/dist/esm/icons/{{kebabCase member}}',
      skipDefaultConversion: true,
    },
    '@headlessui/react': {
      transform: '@headlessui/react/dist/components/{{member}}/{{member}}.js',
    },
  },

  experimental: {
    serverComponentsExternalPackages: [
      "mongoose",
      "cheerio",
      "@neondatabase/serverless",
      "@aws-sdk/client-s3",
      "xlsx",
      "ffmpeg-static",
    ],
    // ffmpeg (binario) para preparar los mp4 de las repeticiones.
    outputFileTracingIncludes: {
      "/api/admin/live-recordings/download": ["./node_modules/ffmpeg-static/ffmpeg"],
    },
    optimizePackageImports: [
      'lucide-react',
      '@radix-ui/react-icons',
      '@radix-ui/react-dialog',
      '@radix-ui/react-popover',
      '@radix-ui/react-select',
      '@radix-ui/react-tooltip',
      '@radix-ui/react-avatar',
      '@radix-ui/react-checkbox',
      '@radix-ui/react-label',
      '@radix-ui/react-radio-group',
      '@radix-ui/react-separator',
      '@radix-ui/react-slot',
      '@radix-ui/react-switch',
      '@radix-ui/react-tabs',
      '@radix-ui/react-alert-dialog',
      '@radix-ui/react-collapsible',
      '@radix-ui/react-progress',
      'react-chartjs-2',
      'chart.js',
    ],
  },

  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**.digitaloceanspaces.com",
      },
      {
        protocol: "https",
        hostname: "static.dotgg.gg",
      },
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
      },
      {
        protocol: "https",
        hostname: "en.onepiece-cardgame.com",
      },
      {
        protocol: "https",
        hostname: "i.pinimg.com",
      },
      {
        protocol: "https",
        hostname: "assets.pokemon.com",
      },
      {
        protocol: "https",
        hostname: "bez3ta.com",
      },
      {
        protocol: "https",
        hostname: "spellmana.com",
      },
      {
        protocol: "https",
        hostname: "tcgplayer-cdn.tcgplayer.com",
      },
      {
        protocol: "https",
        hostname: "ohara-image-worker.luis-encinas1506.workers.dev",
      },
      {
        protocol: "https",
        hostname: "oharatcg-21eab.kxcdn.com",
      },
      {
        protocol: "https",
        hostname: "www.cherrycollectables.com.au",
      },
      {
        protocol: "https",
        hostname: "images.oharatcg.com",
      },
      {
        protocol: "https",
        hostname: "*.r2.dev",
      },
      {
        protocol: "https",
        hostname: "*.workers.dev",
      },
    ],
    formats: ["image/webp", "image/avif"],
    deviceSizes: [600, 640, 750, 800, 828, 1080, 1200],
    imageSizes: [16, 20, 32, 48, 64, 96, 100, 128, 200, 256, 300],
  },
};

export default bundleAnalyzer(withPWA(nextConfig));
