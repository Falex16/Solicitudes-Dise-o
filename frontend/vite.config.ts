/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  // Solo se usa con VITE_API=real; el simulador responde antes de llegar aquí.
  server: { proxy: { '/api': 'http://localhost:8080' } },
  test: { setupFiles: './src/pruebas.ts' },
})
