// @vitest-environment jsdom
import { render, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, test } from 'vitest'
import { Semaforo } from '../components/Etiquetas'
import { dia, semaforo } from '../mocks/reglas'
import { servidor } from '../pruebas'
import { abrir, ANA, BRUNO, CARLA, DIEGO } from '../pruebas-ui'

const tarjetas = async (columna: string) =>
  within(await screen.findByRole('region', { name: columna })).queryAllByRole('link').map((a) => a.querySelector('.small')!.textContent)
const codigos = () => screen.getAllByRole('row').slice(1).map((f) => within(f).getAllByRole('cell')[0].textContent)

test('el tablero muestra las cinco columnas abiertas y las cerradas con el filtro', async () => {
  const usuario = abrir('/', ANA)
  expect(await tarjetas('Oportunidad')).toEqual(['SOL-0012', 'SOL-0002-R2', 'SOL-0011'])
  expect(screen.getAllByRole('region').map((r) => r.getAttribute('aria-label'))).toEqual([
    'Oportunidad', 'Observado', 'Trabajando', 'Atendido', 'Enviado',
  ])
  await usuario.click(screen.getByLabelText('Ver cerradas'))
  expect(await tarjetas('Perdido')).toEqual(['SOL-0003'])
  expect(screen.queryByRole('region', { name: 'Enviado' })).toBeNull()
})

test('tablero y lista comparten la búsqueda', async () => {
  const usuario = abrir('/', ANA)
  await tarjetas('Oportunidad')
  await usuario.type(screen.getByLabelText('Buscar'), 'el valle')
  await waitFor(async () => expect(await tarjetas('Oportunidad')).toEqual([]))
  await usuario.click(screen.getByRole('button', { name: 'Lista' }))
  expect(codigos()).toEqual(['SOL-0009', 'SOL-0008'])
  await usuario.type(screen.getByLabelText('Buscar'), ' nada')
  expect(await screen.findByText('No hay solicitudes con esos filtros.')).toBeTruthy()
})

test('la lista filtra por tipo y ordena; la prioridad va por importancia', async () => {
  const usuario = abrir('/?vista=lista', ANA)
  await screen.findByRole('table')
  expect(codigos()[0]).toBe('SOL-0007')
  await usuario.click(screen.getByRole('button', { name: 'Prioridad' }))
  const prioridades = () => screen.getAllByRole('row').slice(1).map((f) => within(f).getAllByRole('cell')[5].textContent)
  expect(prioridades()[0]).toBe('Alta')
  expect(prioridades().at(-1)).toBe('Baja')
  await usuario.click(screen.getByRole('button', { name: 'Prioridad' }))
  expect(prioridades()[0]).toBe('Baja')
  expect(screen.getByRole('columnheader', { name: 'Prioridad' }).getAttribute('aria-sort')).toBe('descending')
  await usuario.selectOptions(screen.getByLabelText('Tipo de oportunidad'), 'Refrigeración')
  await waitFor(() => expect(codigos().sort()).toEqual(['SOL-0008', 'SOL-0009']))
})

test('cada rol empieza con lo suyo y puede ver todas; Gerencia ya ve todas', async () => {
  const usuario = abrir('/', BRUNO)
  expect(await tarjetas('Oportunidad')).toEqual(['SOL-0010'])
  await usuario.selectOptions(screen.getByLabelText('Responsable'), 'Todas')
  await waitFor(async () => expect(await tarjetas('Oportunidad')).toHaveLength(4))
})

test('Gerencia ve todas, sin filtro de responsable ni borradores', async () => {
  abrir('/', CARLA)
  expect(await tarjetas('Oportunidad')).toHaveLength(4)
  expect(screen.queryByLabelText('Responsable')).toBeNull()
  expect(screen.queryByLabelText('Mis borradores')).toBeNull()
})

test('solo el Ejecutivo tiene el filtro de borradores, y muestra los suyos', async () => {
  const usuario = abrir('/', ANA)
  await usuario.click(await screen.findByLabelText('Mis borradores'))
  expect(await tarjetas('Borrador')).toEqual(['Sin código'])
})

test('el resumen cuenta lo que espera al usuario y lo vencido', async () => {
  abrir('/', DIEGO)
  expect((await screen.findByText(/esperando una acción tuya/)).textContent).toMatch(/Tienes 5 solicitudes .* 1 vencida$/)
})

test('un error se informa y se puede reintentar', async () => {
  servidor.use(http.get('*/api/solicitudes', () => HttpResponse.json({ codigo: 'X', mensaje: 'Servicio no disponible.' }, { status: 500 })))
  const usuario = abrir('/', ANA)
  expect((await screen.findByRole('alert')).textContent).toContain('Servicio no disponible.')
  servidor.resetHandlers()
  await usuario.click(screen.getByRole('button', { name: 'Reintentar' }))
  expect(await tarjetas('Enviado')).toEqual(['SOL-0005'])
})

test.each([[-1, 'Vencida hace 1 d'], [0, 'Por vencer: 0 d'], [2, 'Por vencer: 2 d'], [3, 'A tiempo: 3 d']])(
  'semáforo a %i días: %s',
  (n, esperado) => {
    const s = { estado: 'TRABAJANDO' as const, fecha_requerida: dia(n) }
    const { container } = render(<Semaforo semaforo={semaforo(s)} fecha_requerida={s.fecha_requerida} />)
    expect(container.textContent).toBe(esperado)
  },
)
