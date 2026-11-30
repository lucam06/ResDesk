import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  server: {
    // Fest auf IPv4: „localhost“ löst im Container zu ::1 auf, die Port-Weiterleitung
    // von VS Code/Codespaces verbindet aber über 127.0.0.1.
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    // Im Dev-Modus leitet Vite API-Aufrufe an das Backend weiter.
    proxy: { '/api': 'http://localhost:3000' },
  },
})
