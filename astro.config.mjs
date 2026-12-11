// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import { serviceWorker } from './src/integrations/service-worker';

export default defineConfig({
  // Dirección pública: la usan las vistas previas al compartir (og:image necesita URL completa).
  site: 'https://foco.lucianodelapena.com',
  output: 'static',
  // Las pantallas se piden apenas tocás el link (antes de soltar el dedo).
  prefetch: { prefetchAll: true, defaultStrategy: 'tap' },
  // Sin la barra de herramientas de Astro en `npm run dev`.
  devToolbar: { enabled: false },
  integrations: [react(), serviceWorker()],
  vite: { plugins: [tailwindcss()] },
});
