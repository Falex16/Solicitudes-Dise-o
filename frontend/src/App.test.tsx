// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, test } from 'vitest'
import { servidor } from './pruebas'
import { abrir, ANA, CARLA, DIEGO } from './pruebas-ui'

const verComo = async () => (await screen.findByLabelText('Ver como')) as HTMLSelectElement

test('entra directo a Solicitudes como Ejecutivo, sin ingreso ni cierre de sesión', async () => {
  abrir()
  expect(await screen.findByRole('heading', { name: 'Solicitudes de Diseño' })).toBeTruthy()
  expect((await verComo()).value).toBe(ANA)
  expect(screen.getByRole('link', { name: 'Nueva solicitud' })).toBeTruthy()
  expect(screen.queryByText(/cerrar sesión/i)).toBeNull()
})

test('"Ver como" cambia el menú, refresca los datos y se conserva al recargar', async () => {
  const usuario = abrir()
  expect((await screen.findByText(/esperando una acción tuya/)).textContent).toContain('Tienes 2')
  await usuario.selectOptions(await verComo(), DIEGO)
  await waitFor(() => expect(screen.getByText(/esperando una acción tuya/).textContent).toContain('Tienes 5'))
  expect(screen.queryByRole('link', { name: 'Nueva solicitud' })).toBeNull()

  cleanup()
  abrir()
  expect((await verComo()).value).toBe(DIEGO)
  expect((await screen.findByText(/esperando una acción tuya/)).textContent).toContain('Tienes 5')
})

test('varios cambios seguidos conservan el foco y termina en el último', async () => {
  abrir()
  const selector = await verComo()
  selector.focus()
  fireEvent.change(selector, { target: { value: DIEGO } })
  fireEvent.change(selector, { target: { value: CARLA } })
  expect(await screen.findByText(/Vista de consulta/)).toBeTruthy()
  expect(selector.value).toBe(CARLA)
  expect(document.activeElement).toBe(selector)
})

test('si el cambio falla, avisa y conserva el usuario anterior', async () => {
  const usuario = abrir()
  const selector = await verComo()
  servidor.use(http.post('*/api/sesion', () => HttpResponse.json({ codigo: 'X', mensaje: 'No disponible.' }, { status: 500 })))
  await usuario.selectOptions(selector, CARLA)
  expect((await screen.findByRole('alert')).textContent).toBe('No disponible.')
  expect(selector.value).toBe(ANA)
})

test('un usuario guardado que no existe vuelve al Ejecutivo', async () => {
  abrir('/', 'nadie@frioandino.test')
  expect((await verComo()).value).toBe(ANA)
})

test.each([['Ingeniero', DIEGO], ['Gerencia', CARLA]])('%s no abre el registro, ni por URL ni al cambiar de usuario', async (_, otro) => {
  const usuario = abrir('/solicitudes/nueva')
  expect(await screen.findByRole('heading', { name: 'Nueva solicitud' })).toBeTruthy()
  await usuario.selectOptions(await verComo(), otro)
  expect(await screen.findByRole('heading', { name: 'Solicitudes de Diseño' })).toBeTruthy()
  cleanup()
  abrir('/solicitudes/nueva')
  expect(await screen.findByRole('heading', { name: 'Solicitudes de Diseño' })).toBeTruthy()
  expect(screen.queryByRole('link', { name: /Nueva solicitud/ })).toBeNull()
})
