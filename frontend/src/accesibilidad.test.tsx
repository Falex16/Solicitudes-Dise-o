// @vitest-environment jsdom
// axe revisa etiquetas, roles, nombres y estructura. Lo que depende de cómo se pinta (contraste, texto visible) se mide en el navegador.
import { screen, waitFor, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import axe from 'axe-core'
import { http, HttpResponse } from 'msw'
import { expect, test } from 'vitest'
import { solicitudes } from './mocks/datos'
import { servidor } from './pruebas'
import { abrir, ANA, CARLA, DIEGO } from './pruebas-ui'

const detalle = (numero: number | null) => `/solicitudes/${solicitudes.find((s) => s.numero === numero)!.id}`
const titulo = () => screen.findByRole('heading', { level: 1 })

async function fallas() {
  const r = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false }, 'label-content-name-mismatch': { enabled: false } } })
  return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' ')}`)
}
const ventana = (boton: string) => async (u: UserEvent) => {
  await u.click(await screen.findByRole('button', { name: boton }))
  await u.click(within(screen.getByRole('dialog')).getAllByRole('button').find((b) => b.classList.contains('pri'))!)
  expect(screen.getByRole('alert').textContent).toBe('Revisa los datos marcados.')
}
const registrarVacio = async (u: UserEvent) => u.click(await screen.findByRole('button', { name: 'Registrar solicitud' }))

test.each<[string, () => string, string, ((u: UserEvent) => Promise<void>)?]>([
  ['tablero', () => '/', ANA],
  ['tablero de Gerencia', () => '/', CARLA],
  ['lista', () => '/?vista=lista', ANA],
  ['lista vacía', () => '/?vista=lista&q=zzz', ANA],
  ['registro con errores', () => '/solicitudes/nueva', ANA, registrarVacio],
  ['edición', () => `${detalle(9)}/editar`, ANA],
  ['detalle cerrado', () => detalle(4), CARLA],
  ['observar', () => detalle(12), DIEGO, ventana('Observar')],
  ['selección técnica', () => detalle(8), DIEGO, ventana('Registrar selección técnica')],
  ['cotización', () => detalle(6), ANA, ventana('Cotizar y enviar')],
  ['resultado', () => detalle(5), ANA, ventana('Registrar resultado')],
  ['reasignar', () => detalle(8), ANA, ventana('Reasignar ingeniero')],
  ['descartar', () => detalle(8), ANA, ventana('Descartar')],
  ['solicitud inexistente', () => '/solicitudes/99999', ANA],
  ['página inexistente', () => '/otra', ANA],
])('sin fallas de axe: %s', async (_, ruta, usuario, preparar) => {
  const u = abrir(ruta(), usuario)
  await titulo()
  await waitFor(() => expect(screen.queryByText('Cargando…')).toBeNull())
  await preparar?.(u)
  expect(await fallas()).toEqual([])
})

test('un error del servidor también tiene título y salida', async () => {
  servidor.use(http.get('*/api/marcas', () => HttpResponse.json({ codigo: 'X', mensaje: 'Sin conexión.' }, { status: 500 })))
  abrir('/solicitudes/nueva')
  expect((await titulo()).textContent).toBe('Formulario no disponible')
  expect(screen.getByRole('link', { name: '← Volver' })).toBeTruthy()
  expect(await fallas()).toEqual([])
})

test('al cambiar de pantalla, el foco pasa al contenido y cambia el título de la pestaña', async () => {
  const u = abrir('/')
  const tarjeta = await screen.findByRole('link', { name: /SOL-0012/ })
  expect(document.title).toBe('Solicitudes de Diseño · FríoAndino')
  expect(document.activeElement).toBe(document.body) // al entrar no se mueve
  tarjeta.focus()
  await u.keyboard('{Enter}')
  await screen.findByRole('heading', { name: /^SOL-0012/ })
  expect(document.activeElement).toBe(screen.getByRole('main'))
  expect(document.title).toBe('SOL-0012 · Climatización de quirófanos · FríoAndino')
  // El detalle pertenece a "Solicitudes de Diseño" en el menú.
  expect(screen.getByRole('link', { name: 'Solicitudes de Diseño' }).getAttribute('aria-current')).toBe('true')
})

test('con teclado: tras una acción el foco no se pierde, aunque su botón desaparezca', async () => {
  const u = abrir(detalle(12), DIEGO)
  ;(await screen.findByRole('button', { name: 'Observar' })).focus()
  await u.keyboard('{Enter}')
  await u.type(screen.getByLabelText('¿Qué falta?'), 'Falta el plano')
  screen.getByRole('button', { name: 'Confirmar' }).focus()
  await u.keyboard('{Enter}')
  await screen.findByText('Observado por Ingeniería:')
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('main')))
})
