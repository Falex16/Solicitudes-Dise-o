/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  // El Excel de ejemplo del simulador.
  assetsInclude: ['**/*.xlsx'],
  // Solo se usa con VITE_API=real; el simulador responde antes de llegar aquí.
  server: { proxy: { '/api': 'http://localhost:8080' } },
  test: {
    setupFiles: './src/pruebas.ts',
    // Las pruebas de pantalla gastan mucha CPU: con un proceso por núcleo competían entre sí y agotaban los 5 s por defecto.
    // Una prueba que agota su tiempo sigue viva y ensucia la siguiente, así que el límite es amplio a propósito.
    maxWorkers: '50%',
    testTimeout: 60_000,
  },
})
