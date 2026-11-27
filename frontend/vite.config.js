import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, import.meta.dirname, ['DEV_TUNNEL_HOST', 'API_PROXY_TARGET'])

  return {
    plugins: [
      react(),
      tailwindcss(),
    ],
    // Tailwind se procesa con el plugin de Vite, sin buscar configuración en carpetas superiores.
    css: { postcss: {} },
    resolve: {
      alias: {
        '@': import.meta.dirname + '/src',
      },
    },
    server: {
      host: 'localhost',
      port: 5173,
      proxy: {
        '^/api(?:/|$)': {
          target: env.API_PROXY_TARGET || 'http://localhost:5000',
          changeOrigin: true,
        },
      },
    },
  }
})
