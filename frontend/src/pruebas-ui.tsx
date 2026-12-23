import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach } from 'vitest'
import { crearQueryClient } from './api/sesion'
import { App } from './App'

export const ANA = 1, BRUNO = 2, DIEGO = 3, LUCIA = 4, CARLA = 5

afterEach(() => {
  cleanup()
  document.cookie = 'JSESSIONID=; max-age=0; path=/'
})

/** Muestra la aplicación en una ruta, con la sesión del usuario indicado ya iniciada. */
export function abrir(ruta = '/', usuario?: number) {
  if (usuario) {
    document.cookie = `JSESSIONID=sim-${usuario}; path=/`
    document.cookie = 'XSRF-TOKEN=t; path=/'
  }
  render(
    <QueryClientProvider client={crearQueryClient()}>
      <MemoryRouter initialEntries={[ruta]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return userEvent.setup()
}
