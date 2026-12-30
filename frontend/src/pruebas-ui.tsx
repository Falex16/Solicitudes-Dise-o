/// <reference types="node" />
import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, configure, render } from '@testing-library/react'
import userEvent, { PointerEventsCheckLevel } from '@testing-library/user-event'
// RouterProvider sale de aquí y no de 'react-router/dom': en Vitest esa entrada carga una segunda copia y se pierde el contexto.
import { createMemoryRouter, RouterProvider } from 'react-router'
import { File as FileNode } from 'node:buffer'
import { transferableAbortController } from 'node:util'
import { afterEach, beforeAll } from 'vitest'
import { crearQueryClient } from './api/sesion'
import { rutas } from './App'
import { CLAVE_GUARDADO } from './demo/ModoDemo'

export const ANA = 'ana@frioandino.test'
export const BRUNO = 'bruno@frioandino.test'
export const DIEGO = 'diego@frioandino.test'
export const CARLA = 'carla@frioandino.test'

// Por defecto findBy y waitFor se rinden en 1 s, muy poco en un equipo ocupado.
configure({ asyncUtilTimeout: 10_000 })

// jsdom trae su propio FormData, File y AbortController, que el fetch de Node no acepta: se usan los de Node.
beforeAll(async () => {
  const nativo = await new Response('', { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }).formData()
  Object.assign(globalThis, { FormData: nativo.constructor, File: FileNode, AbortController: transferableAbortController().constructor })
})

// jsdom no implementa la apertura de <dialog>.
HTMLDialogElement.prototype.showModal ??= function () {
  this.open = true
}
HTMLDialogElement.prototype.close ??= function () {
  this.open = false
}

afterEach(() => {
  cleanup()
  localStorage.clear()
  document.cookie = 'SIM_SESION=; max-age=0; path=/'
})

/** Muestra la aplicación en una ruta; con `usuario`, como si ya se hubiera elegido en "Ver como". */
export function abrir(ruta = '/', usuario?: string) {
  if (usuario) localStorage.setItem(CLAVE_GUARDADO, usuario)
  render(
    <QueryClientProvider client={crearQueryClient()}>
      <RouterProvider router={createMemoryRouter(rutas, { initialEntries: [ruta] })} />
    </QueryClientProvider>,
  )
  // Sin hojas de estilo no hay pointer-events que comprobar, y calcularlo en cada clic es lo más lento.
  return userEvent.setup({ delay: null, pointerEventsCheck: PointerEventsCheckLevel.Never })
}
