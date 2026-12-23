import { QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { crearQueryClient } from './api/sesion'
import { rutas } from './App'
import './estilos.css'

// shortcut: el simulador también se activa en el build; invertir el valor por defecto cuando exista el backend.
async function iniciarApi() {
  if (import.meta.env.VITE_API === 'real') return
  const { simulador } = await import('./mocks/navegador')
  await simulador.start({ onUnhandledRequest: 'bypass' })
}

// Si el simulador no arranca, la aplicación se muestra igual y cada pantalla informa el error de conexión.
iniciarApi()
  .catch(console.error)
  .then(() =>
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <QueryClientProvider client={crearQueryClient()}>
          <RouterProvider router={createBrowserRouter(rutas)} />
        </QueryClientProvider>
      </StrictMode>,
    ),
  )
