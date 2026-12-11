import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, import.meta.dirname, ['DEV_TUNNEL_HOST', 'API_PROXY_TARGET', 'DEV_HOST'])
  const allowedHosts = [
    'localhost.charlesproxy.com',
    ...(env.DEV_TUNNEL_HOST || '').split(',').map((host) => host.trim()).filter(Boolean),
  ]
  const host = env.DEV_HOST === 'false' ? 'localhost' : (env.DEV_HOST || true)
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
      host,
      port: 5173,
      strictPort: true,
      allowedHosts,
      proxy,
    },
    preview: {
      host,
      port: 5173,
      strictPort: true,
      allowedHosts,
      proxy,
    },
  }
})
