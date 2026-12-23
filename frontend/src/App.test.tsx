// @vitest-environment jsdom
import { screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { CLAVE } from './mocks/datos'
import { abrir, CARLA, DIEGO } from './pruebas-ui'

async function ingresar(correo: string, clave: string) {
  const usuario = abrir()
  await usuario.type(await screen.findByLabelText('Correo'), correo)
  await usuario.type(screen.getByLabelText('Clave'), clave)
  await usuario.click(screen.getByRole('button', { name: 'Ingresar' }))
  return usuario
}

test('una clave incorrecta muestra el error y no deja entrar', async () => {
  await ingresar('ana@frioandino.test', 'mala')
  expect((await screen.findByRole('alert')).textContent).toBe('Correo o clave incorrectos.')
})

test('el Ejecutivo ve "Nueva solicitud" y al salir vuelve al ingreso', async () => {
  const usuario = await ingresar('ana@frioandino.test', CLAVE)
  expect(await screen.findByRole('link', { name: 'Nueva solicitud' })).toBeTruthy()
  await usuario.click(screen.getByRole('button', { name: 'Cerrar sesión' }))
  expect(await screen.findByLabelText('Correo')).toBeTruthy()
})

test.each([['Ingeniero', DIEGO], ['Gerencia', CARLA]])('%s no ve ni abre el registro', async (_, usuario) => {
  abrir('/solicitudes/nueva', usuario)
  expect(await screen.findByRole('heading', { name: 'Solicitudes de Diseño' })).toBeTruthy()
  expect(screen.queryByRole('link', { name: /Nueva solicitud/ })).toBeNull()
})
