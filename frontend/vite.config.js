import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, import.meta.dirname, ['DEV_TUNNEL_HOST', 'API_PROXY_TARGET'])
  const allowedHosts = (env.DEV_TUNNEL_HOST || '').split(',').map((host) => host.trim()).filter(Boolean)
  const proxy = {
    '^/api(?:/|$)': {
      target: env.API_PROXY_TARGET || 'http://127.0.0.1:3001',
      changeOrigin: true,
    },
  }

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
      strictPort: true,
      allowedHosts,
      proxy,
    },
    preview: {
      host: 'localhost',
      port: 5173,
      strictPort: true,
      allowedHosts,
      proxy,
    },
  }
})
