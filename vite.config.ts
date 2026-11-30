import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  // Für GitHub Pages wird VITE_BASE im Deploy-Workflow auf "/<repo-name>/" gesetzt.
  base: process.env.VITE_BASE ?? '/',
  plugins: [vue()],
  server: {
    port: 5173,
    strictPort: true,
  },
})
