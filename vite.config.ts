import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Fecha de publicación: se ve en Configuración, para saber qué versión tiene cada equipo.
  define: { __BUILD_AT__: JSON.stringify(new Date().toISOString()) },
  server: {
    // Solo para desarrollo (npm run dev): los datos los sigue guardando server.mjs
    proxy: { '/api': 'http://127.0.0.1:3000' },
  },
});
