import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach } from 'vitest'
import { crearQueryClient } from './api/sesion'
import { App } from './App'
import { CLAVE_GUARDADO } from './demo/ModoDemo'

export const ANA = 'ana@frioandino.test'
export const BRUNO = 'bruno@frioandino.test'
export const DIEGO = 'diego@frioandino.test'
export const CARLA = 'carla@frioandino.test'

afterEach(() => {
  cleanup()
  localStorage.clear()
  document.cookie = 'JSESSIONID=; max-age=0; path=/'
})

/** Muestra la aplicación en una ruta; con `usuario`, como si ya se hubiera elegido en "Ver como". */
export function abrir(ruta = '/', usuario?: string) {
  if (usuario) localStorage.setItem(CLAVE_GUARDADO, usuario)
  render(
    <QueryClientProvider client={crearQueryClient()}>
      <MemoryRouter initialEntries={[ruta]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return userEvent.setup()
}
