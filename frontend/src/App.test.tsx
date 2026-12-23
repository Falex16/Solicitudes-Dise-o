// @vitest-environment jsdom
import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, test } from 'vitest'
import { crearQueryClient } from './api/sesion'
import { App } from './App'
import { CLAVE } from './mocks/datos'

afterEach(() => {
  cleanup()
  document.cookie = 'JSESSIONID=; max-age=0; path=/'
})

function abrir(ruta = '/') {
  render(
    <QueryClientProvider client={crearQueryClient()}>
      <MemoryRouter initialEntries={[ruta]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

async function ingresar(correo: string, clave = CLAVE) {
  const usuario = userEvent.setup()
  await usuario.type(await screen.findByLabelText('Correo'), correo)
  await usuario.type(screen.getByLabelText('Clave'), clave)
  await usuario.click(screen.getByRole('button', { name: 'Ingresar' }))
  return usuario
}

test('una clave incorrecta muestra el error y no deja entrar', async () => {
  abrir()
  await ingresar('ana@frioandino.test', 'mala')
  expect((await screen.findByRole('alert')).textContent).toBe('Correo o clave incorrectos.')
})

test('el Ejecutivo ve "Nueva solicitud" y al salir vuelve al ingreso', async () => {
  abrir()
  const usuario = await ingresar('ana@frioandino.test')
  expect(await screen.findByRole('link', { name: 'Nueva solicitud' })).toBeTruthy()
  await usuario.click(screen.getByRole('button', { name: 'Cerrar sesión' }))
  expect(await screen.findByLabelText('Correo')).toBeTruthy()
})

test.each(['diego', 'carla'])('%s no ve ni abre el registro', async (nombre) => {
  document.cookie = `JSESSIONID=sim-${nombre === 'diego' ? 3 : 5}; path=/`
  abrir('/solicitudes/nueva')
  expect(await screen.findByRole('heading', { name: 'Solicitudes de Diseño' })).toBeTruthy()
  expect(screen.queryByRole('link', { name: 'Nueva solicitud' })).toBeNull()
})
