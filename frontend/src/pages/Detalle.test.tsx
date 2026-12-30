// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, expect, test, vi } from 'vitest'
import type { Esquemas } from '../api/cliente'
import { aCentimos, dinero } from '../etiquetas'
import * as bd from '../mocks/datos'
import { servidor } from '../pruebas'
import { abrir, ANA, BRUNO, CARLA, DIEGO } from '../pruebas-ui'

afterEach(() => vi.restoreAllMocks())

const por = (numero: number, revision = 1) => bd.solicitudes.find((s) => s.numero === numero && s.revision === revision)!
const ver = (numero: number, usuario = ANA) => abrir(`/solicitudes/${por(numero).id}`, usuario)
const titulo = () => screen.findByRole('heading', { level: 1, name: /^SOL-/ })
const boton = async (name: string) => screen.findByRole('button', { name })
const pulsar = async (u: UserEvent, name: string) => {
  // Mientras se guarda la acción anterior, los botones están desactivados.
  await waitFor(async () => expect((await boton(name) as HTMLButtonElement).disabled).toBe(false))
  await u.click(await boton(name))
}
/** Dentro de la ventana abierta. */
const ventana = () => within(screen.getByRole('dialog'))
const confirmar = async (u: UserEvent, name: string) => u.click(ventana().getByRole('button', { name }))
const escribir = (u: UserEvent, campo: string, texto: string) => u.type(ventana().getByLabelText(campo), texto)
const elegir = (u: UserEvent, campo: string, opcion: string) => u.selectOptions(ventana().getByLabelText(campo), opcion)
const subir = (u: UserEvent, campo: string, nombre: string) => u.upload(ventana().getByLabelText(campo), new File(['x'], nombre))
const cambiarA = async (u: UserEvent, usuario: string) => {
  await u.selectOptions(screen.getByLabelText('Ver como'), usuario)
  await titulo()
}
const sinVentana = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

// Una solicitud por estado: SOL-0012 OPORTUNIDAD, 9 OBSERVADO, 8 TRABAJANDO, 6 ATENDIDO, 5 ENVIADO, 4 ADJUDICADO.
const DUENO = ['Reasignar ingeniero', 'Descartar']
test.each<[number, string, string | null, string[]]>([
  [12, ANA, null, ['Editar', ...DUENO]],
  [12, DIEGO, 'Atender', ['Observar']],
  [9, ANA, 'Corregir y reenviar', DUENO],
  [9, DIEGO, null, []],
  [8, ANA, null, DUENO],
  [8, DIEGO, 'Registrar selección técnica', ['Observar']],
  [6, ANA, 'Cotizar y enviar', DUENO],
  [6, DIEGO, 'Modificar selección', ['Eliminar selección']],
  [5, ANA, 'Registrar resultado', DUENO],
  [5, DIEGO, null, []],
  [4, ANA, null, []],
  [6, BRUNO, null, []],
  [6, CARLA, null, []],
])('HU6 CA2: SOL-%i vista por %s ofrece solo lo que le corresponde', async (numero, usuario, principal, otras) => {
  ver(numero, usuario)
  const cabecera = (await titulo()).closest('header')!
  const botones = [...cabecera.querySelectorAll('a.btn, button')].filter((b) => b.textContent !== '← Volver')
  expect(botones.filter((b) => b.classList.contains('pri')).map((b) => b.textContent)).toEqual(principal ? [principal] : [])
  expect(botones.filter((b) => !b.classList.contains('pri')).map((b) => b.textContent)).toEqual(otras)
})

test('recorre el flujo: atender, observar, reenviar, selección, cotizar, enviar y revisión', async () => {
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  const s = por(12)
  const u = ver(12, DIEGO)
  await pulsar(u, 'Atender')
  await boton('Registrar selección técnica')
  expect(s.estado).toBe('TRABAJANDO')

  await pulsar(u, 'Observar')
  await confirmar(u, 'Confirmar')
  expect(ventana().getByText('Este dato es obligatorio.')).toBeTruthy()
  expect(document.activeElement).toBe(ventana().getByLabelText('¿Qué falta?'))
  await escribir(u, '¿Qué falta?', 'Falta la altura del techo')
  await confirmar(u, 'Confirmar')
  expect(await screen.findByText('Observado por Ingeniería:')).toBeTruthy()
  await sinVentana()

  await cambiarA(u, ANA)
  await u.click(await screen.findByRole('link', { name: 'Corregir y reenviar' }))
  await screen.findByText(/^Encontrado en el ERP/)
  await pulsar(u, 'Guardar y reenviar')
  await titulo()

  await cambiarA(u, DIEGO)
  await pulsar(u, 'Atender')
  await pulsar(u, 'Registrar selección técnica')
  await confirmar(u, 'Confirmar')
  expect(ventana().getAllByText('Este dato es obligatorio.')).toHaveLength(2)
  expect(ventana().getByText('Adjunta al menos un archivo.')).toBeTruthy()
  await escribir(u, 'Asunto', 'Equipos')
  await escribir(u, 'Descripción técnica', 'Tres condensadoras')
  await subir(u, 'Archivos', 'Seleccion.pdf')
  await confirmar(u, 'Confirmar')
  await sinVentana()
  expect(s).toMatchObject({ estado: 'ATENDIDO', seleccion: { asunto: 'Equipos' } })

  await cambiarA(u, ANA)
  await pulsar(u, 'Cotizar y enviar')
  expect(ventana().getByLabelText<HTMLInputElement>('Correo del cliente').value).toBe('compras@santalucia.test')
  await confirmar(u, 'Guardar y enviar')
  expect(ventana().getAllByText('Este dato es obligatorio.')).toHaveLength(4)
  expect(ventana().getByText('Adjunta la cotización.')).toBeTruthy()
  await escribir(u, 'Monto', '48,500')
  await confirmar(u, 'Guardar sin enviar')
  expect(ventana().getByText(/Ingresa un monto mayor que cero/)).toBeTruthy()
  await u.clear(ventana().getByLabelText('Monto'))
  await escribir(u, 'Monto', '48500.50')
  await elegir(u, 'Moneda', 'USD')
  await confirmar(u, 'Guardar sin enviar')
  await sinVentana()
  expect(await screen.findByText('Guardada, sin enviar')).toBeTruthy()
  expect(s).toMatchObject({ estado: 'ATENDIDO', cotizacion: { monto_centimos: 4850050, moneda: 'USD' } })

  await pulsar(u, 'Cotizar y enviar')
  expect(ventana().getByLabelText<HTMLInputElement>('Monto').value).toBe('48500.50')
  await escribir(u, 'Asunto', 'Cotización')
  await escribir(u, 'Mensaje', 'Adjuntamos la cotización')
  await subir(u, 'Archivo de cotización', 'Cotizacion.pdf')
  await confirmar(u, 'Guardar y enviar')
  await sinVentana()
  expect(window.confirm).toHaveBeenLastCalledWith(expect.stringContaining('USD 48 500.50 a compras@santalucia.test'))
  expect(s.estado).toBe('ENVIADO')

  await pulsar(u, 'Registrar resultado')
  await confirmar(u, 'Confirmar')
  expect(ventana().getByText('Este dato es obligatorio.')).toBeTruthy()
  await elegir(u, 'Resultado', 'Revisión')
  await escribir(u, 'Comentario (opcional)', 'Pide menos equipos')
  await confirmar(u, 'Confirmar')
  expect(await screen.findByRole('heading', { name: 'SOL-0012-R2 · Climatización de quirófanos' })).toBeTruthy()
  expect(s.estado).toBe('REVISION')
  const revisiones = within(screen.getByRole('region', { name: 'Revisiones' }))
  await u.click(revisiones.getByRole('link', { name: 'SOL-0012' }))
  expect(await screen.findByText('Pide menos equipos')).toBeTruthy()
}, 20_000)

test('HU5 CA2: PERDIDO exige motivo y lo muestra con su comentario', async () => {
  const u = ver(5)
  await pulsar(u, 'Registrar resultado')
  expect(ventana().queryByLabelText('Motivo')).toBeNull()
  await elegir(u, 'Resultado', 'Perdido')
  await confirmar(u, 'Confirmar')
  expect(ventana().getByText('Este dato es obligatorio.')).toBeTruthy()
  await elegir(u, 'Motivo', 'Sin respuesta')
  await confirmar(u, 'Confirmar')
  await sinVentana()
  expect(within(screen.getByRole('region', { name: 'Historial' })).getByText('Sin respuesta')).toBeTruthy()
  expect(por(5).estado).toBe('PERDIDO')
})

test('HU3 CA5: modifica la selección cambiando su archivo, y al eliminarla vuelve a TRABAJANDO', async () => {
  const s = por(6)
  const u = ver(6, DIEGO)
  await pulsar(u, 'Modificar selección')
  await confirmar(u, 'Quitar Seleccion_tecnica.pdf')
  await confirmar(u, 'Confirmar')
  expect(ventana().getByText('Adjunta al menos un archivo.')).toBeTruthy()
  await subir(u, 'Archivos', 'Seleccion_v2.pdf')
  await confirmar(u, 'Confirmar')
  await sinVentana()
  expect(s.documentos.filter((d) => d.origen === 'INGENIERIA').map((d) => d.nombre)).toEqual(['Seleccion_v2.pdf'])

  s.cotizacion = { codigo: 'COT-0006', fecha_envio: null }
  await cambiarA(u, ANA)
  expect(await screen.findByText('Guardada, sin enviar')).toBeTruthy()
  await cambiarA(u, DIEGO)
  const pregunta = vi.spyOn(window, 'confirm').mockReturnValue(false)
  await pulsar(u, 'Eliminar selección')
  expect(pregunta.mock.lastCall![0]).toContain('la cotización guardada')
  expect(s.estado).toBe('ATENDIDO')
  pregunta.mockReturnValue(true)
  await pulsar(u, 'Eliminar selección')
  expect(await boton('Registrar selección técnica')).toBeTruthy()
  expect(s).toMatchObject({ estado: 'TRABAJANDO', seleccion: null, cotizacion: null })
  expect(screen.getByText('Aún sin cotización.')).toBeTruthy()
})

test('HU6 CA3: reasigna a otro ingeniero y descarta con motivo', async () => {
  const s = por(8)
  const u = ver(8)
  await pulsar(u, 'Reasignar ingeniero')
  await waitFor(() => expect(ventana().getAllByRole('option').map((o) => o.textContent)).toEqual(['Elige un ingeniero', 'Lucía Paredes']))
  await confirmar(u, 'Confirmar')
  expect(ventana().getByText('Este dato es obligatorio.')).toBeTruthy()
  await elegir(u, 'Nuevo responsable', 'Lucía Paredes')
  await confirmar(u, 'Confirmar')
  expect(await screen.findByText('Reasignado a Lucía Paredes')).toBeTruthy()

  await sinVentana()
  await pulsar(u, 'Descartar')
  await confirmar(u, 'Confirmar')
  expect(ventana().getByText('Este dato es obligatorio.')).toBeTruthy()
  await escribir(u, 'Motivo', 'El cliente canceló')
  await confirmar(u, 'Confirmar')
  await waitFor(() => expect(s.estado).toBe('DESCARTADO'))
  await sinVentana()
  // Solo se marcan como completados los pasos por los que pasó.
  const pasos = within(screen.getByRole('list', { name: 'Avance' })).getAllByRole('listitem')
  expect(pasos.map((p) => p.className)).toEqual(['done', 'done', '', '', 'now'])
})

test('avisa al cerrar una ventana con cambios, con Cancelar, Escape o al recargar', async () => {
  const pregunta = vi.spyOn(window, 'confirm').mockReturnValue(false)
  const u = ver(12)
  await pulsar(u, 'Descartar')
  await confirmar(u, 'Cancelar')
  await sinVentana()
  expect(pregunta).not.toHaveBeenCalled()

  await pulsar(u, 'Descartar')
  await escribir(u, 'Motivo', 'algo')
  await confirmar(u, 'Cancelar')
  await u.keyboard('{Escape}')
  expect(pregunta).toHaveBeenCalledTimes(2)
  expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBe(false)
  // Cancelar el selector de archivos no debe cerrar la ventana.
  fireEvent(ventana().getByLabelText('Motivo'), new Event('cancel', { bubbles: true, cancelable: true }))
  expect(pregunta).toHaveBeenCalledTimes(2)
  pregunta.mockReturnValue(true)
  await confirmar(u, 'Cancelar')
  await sinVentana()
})

test('si el servidor rechaza la acción, avisa y actualiza el estado', async () => {
  const s = por(12)
  const u = ver(12, DIEGO)
  await boton('Atender')
  s.estado = 'DESCARTADO' // otra persona la cerró mientras tanto
  await pulsar(u, 'Atender')
  expect((await screen.findByRole('alert')).textContent).toContain('no está permitida')
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Atender' })).toBeNull())
})

test('si el envío falla tras guardar, se puede reintentar sin perder ni duplicar nada', async () => {
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  const s = por(6)
  const u = ver(6)
  await pulsar(u, 'Cotizar y enviar')
  await elegir(u, 'Moneda', 'PEN')
  await escribir(u, 'Monto', '1200')
  await escribir(u, 'Asunto', 'A')
  await escribir(u, 'Mensaje', 'M')
  await subir(u, 'Archivo de cotización', 'C.pdf')
  servidor.use(http.post('*/api/solicitudes/:id/cotizacion/envio', () => HttpResponse.json({ codigo: 'X', mensaje: 'Correo no disponible.' }, { status: 500 }), { once: true }))
  await confirmar(u, 'Guardar y enviar')
  expect((await ventana().findByRole('alert')).textContent).toBe('Correo no disponible.')
  expect(s.estado).toBe('ATENDIDO')
  await waitFor(() => expect(ventana().getByText('C.pdf')).toBeTruthy())
  await confirmar(u, 'Guardar y enviar')
  await sinVentana()
  expect(s.estado).toBe('ENVIADO')
  expect(s.documentos.filter((d) => d.origen === 'COTIZACION')).toHaveLength(1)
})

test('abre los PDF en otra pestaña y descarga los de Office', async () => {
  const abiertos: Pick<HTMLAnchorElement, 'target' | 'download'>[] = []
  URL.createObjectURL = () => 'blob:prueba'
  URL.revokeObjectURL = () => {}
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    abiertos.push({ target: this.target, download: this.download })
  })
  const u = ver(12)
  await pulsar(u, 'Vista previa: Plano_general.pdf')
  await waitFor(() => expect(abiertos).toEqual([{ target: '_blank', download: '' }]))
  await pulsar(u, 'Descargar: Especificaciones.xlsx')
  await waitFor(() => expect(abiertos[1]).toEqual({ target: '', download: 'Especificaciones.xlsx' }))
})

test('convierte montos a céntimos sin errores de redondeo', () => {
  expect(['48500.5', '0,07', '1.10', ' 1200 '].map(aCentimos)).toEqual([4850050, 7, 110, 120000])
  expect(['', '0', '48,500', '1.234,50', '-5', 'abc', '1e3'].map(aCentimos)).toEqual([null, null, null, null, null, null, null])
  expect(dinero(123456789, 'PEN' satisfies Esquemas['Moneda'])).toBe('PEN 1 234 567.89')
})

test('HU4 CA4: un doble clic en el envío envía una sola vez', async () => {
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  const s = por(6)
  const u = ver(6)
  await pulsar(u, 'Cotizar y enviar')
  await elegir(u, 'Moneda', 'PEN')
  await escribir(u, 'Monto', '1200')
  await escribir(u, 'Asunto', 'A')
  await escribir(u, 'Mensaje', 'M')
  await subir(u, 'Archivo de cotización', 'C.pdf')
  await u.dblClick(ventana().getByRole('button', { name: 'Guardar y enviar' }))
  await sinVentana()
  expect(s.historial.filter((h) => h.estado === 'ENVIADO')).toHaveLength(1)
  expect(s.historial.filter((h) => h.motivo === 'Cotización guardada')).toHaveLength(1)
  expect(screen.queryByRole('alert')).toBeNull()
})
