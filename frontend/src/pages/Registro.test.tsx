// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, expect, test, vi } from 'vitest'
import * as bd from '../mocks/datos'
import { dia } from '../mocks/reglas'
import { servidor } from '../pruebas'
import { abrir, ANA, BRUNO, DIEGO } from '../pruebas-ui'

afterEach(() => vi.restoreAllMocks())

const campo = (nombre: RegExp | string) => screen.findByLabelText<HTMLInputElement>(nombre)
const boton = (name: string) => screen.getByRole('button', { name })
const pulsar = (u: UserEvent, name: string) => u.click(boton(name))
const RUC = /^RUC o DNI/
const NOMBRE = /^Razón social/
const ARCHIVOS = /^Archivos \(planos/
const plano = (nombre = 'Plano.pdf') => new File(['ficticio'], nombre)
const por = (proyecto: string) => bd.solicitudes.find((s) => s.proyecto === proyecto)

async function escribirCliente(u: UserEvent, numero: string) {
  await u.type(await campo(RUC), numero)
  await waitFor(() => expect(screen.queryByText('Buscando…')).toBeNull())
}

async function completar(u: UserEvent, proyecto: string) {
  await u.type(await campo('Nombre del proyecto'), proyecto)
  await u.type(await campo('Asunto'), 'Diseño')
  await u.type(await campo('Requerimiento'), 'Climatizar dos ambientes')
  await u.selectOptions(await campo('Ingeniero de Diseño'), 'Diego Salas')
  fireEvent.change(await campo('Fecha requerida'), { target: { value: dia(5) } })
  await u.upload(await campo(ARCHIVOS), plano())
}

test('CA1, CA2 y CA4: registra con un cliente del ERP y obtiene código', async () => {
  const u = abrir('/solicitudes/nueva')
  await escribirCliente(u, '20100000001')
  expect(await screen.findByText('Encontrado en el ERP.')).toBeTruthy()
  const nombre = await campo(NOMBRE)
  expect(nombre.value).toBe('Clínica Santa Lucía SAC')
  expect(nombre.readOnly).toBe(true)
  await completar(u, 'Sala de rayos X')
  await u.click(screen.getByLabelText('VRF / VRV'))
  await u.click(screen.getByLabelText('Boreal'))
  await u.click(screen.getByLabelText('Cierzo'))
  await pulsar(u, 'Registrar solicitud')
  expect(await screen.findByRole('heading', { name: 'SOL-0013 · Sala de rayos X' })).toBeTruthy()
  expect(screen.getByRole('status').textContent).toBe('SOL-0013 registrada.')
  expect(por('Sala de rayos X')).toMatchObject({
    estado: 'OPORTUNIDAD', prioridad: 'MEDIA', fecha_requerida: dia(5), tipos_oportunidad: ['VRF_VRV'], marcas: ['Boreal', 'Cierzo'],
    documentos: [{ nombre: 'Plano.pdf', origen: 'COMERCIAL' }],
  })
})

test('CA1: un cliente que no existe se registra como nuevo', async () => {
  const u = abrir('/solicitudes/nueva')
  await escribirCliente(u, '20999999991')
  expect(await screen.findByText(/se registrará como cliente nuevo/)).toBeTruthy()
  await completar(u, 'Hotel Mirador')
  await pulsar(u, 'Registrar solicitud')
  expect(await screen.findByText('Es un cliente nuevo: ingresa su nombre.')).toBeTruthy()
  await u.type(await campo(NOMBRE), 'Hotel Mirador SAC')
  await pulsar(u, 'Registrar solicitud')
  expect(await screen.findByRole('heading', { name: /SOL-0013/ })).toBeTruthy()
  expect(por('Hotel Mirador')!.cliente).toMatchObject({ numero_documento: '20999999991', nombre: 'Hotel Mirador SAC', origen: 'NUEVO' })
})

test('CA2: marca lo que falta, lleva el foco al primer error y no guarda', async () => {
  const u = abrir('/solicitudes/nueva')
  await campo(RUC)
  const antes = bd.solicitudes.length
  await pulsar(u, 'Registrar solicitud')
  expect(await screen.findAllByText('Este dato es obligatorio.')).toHaveLength(5)
  expect(screen.getByText('Adjunta al menos un archivo.')).toBeTruthy()
  expect(document.activeElement).toBe(await campo(RUC))
  expect(bd.solicitudes).toHaveLength(antes)
})

test('rechaza fechas pasadas y archivos no permitidos', async () => {
  const u = abrir('/solicitudes/nueva')
  fireEvent.change(await campo(ARCHIVOS), { target: { files: [plano('virus.exe')] } })
  expect(await screen.findByText(/virus.exe: solo se aceptan/)).toBeTruthy()
  expect(within(screen.getByRole('list', { name: 'Archivos adjuntos' })).queryAllByRole('listitem')).toHaveLength(0)
  fireEvent.change(await campo('Fecha requerida'), { target: { value: dia(-1) } })
  await pulsar(u, 'Registrar solicitud')
  expect(await screen.findByText('La fecha no puede ser anterior a hoy.')).toBeTruthy()
})

test('CA3: con un solo ingeniero activo viene preseleccionado', async () => {
  servidor.use(http.get('*/api/ingenieros', () => HttpResponse.json([{ id: 3, nombre: 'Diego Salas', rol: 'INGENIERO' }])))
  abrir('/solicitudes/nueva')
  expect((await campo('Ingeniero de Diseño')).value).toBe('3')
})

test('CA4: el descarte exige solo cliente, proyecto, descripción y motivo', async () => {
  const u = abrir('/solicitudes/nueva')
  await u.click(await campo('Descartar'))
  expect(screen.queryByLabelText('Asunto')).toBeNull()
  await escribirCliente(u, '20100000002')
  await pulsar(u, 'Registrar como descarte')
  expect(await screen.findAllByText('Este dato es obligatorio.')).toHaveLength(3)
  await u.type(await campo('Nombre del proyecto'), 'Local pequeño')
  await u.type(await campo('Requerimiento'), 'Fuera de zona')
  await u.type(await campo('Motivo del descarte'), 'No atendemos esa ciudad')
  await pulsar(u, 'Registrar como descarte')
  expect(await screen.findByRole('heading', { name: 'SOL-0013 · Local pequeño' })).toBeTruthy()
  expect(por('Local pequeño')!.estado).toBe('DESCARTADO')
  expect(screen.getByText('No atendemos esa ciudad')).toBeTruthy()
})

test('CA5: guarda un borrador incompleto, lo retoma, no duplica archivos y lo registra', async () => {
  const u = abrir('/solicitudes/nueva')
  await escribirCliente(u, '20100000003')
  await u.type(await campo('Nombre del proyecto'), 'Taller sur')
  await u.upload(await campo(ARCHIVOS), plano())
  await pulsar(u, 'Guardar borrador')
  expect(await screen.findByRole('heading', { name: 'Editar borrador' })).toBeTruthy()
  expect(por('Taller sur')).toMatchObject({ estado: 'BORRADOR', numero: null })
  await pulsar(u, 'Guardar borrador')
  await waitFor(() => expect(boton('Guardar borrador')).toHaveProperty('disabled', false))
  expect(por('Taller sur')!.documentos).toHaveLength(1)

  await u.click(screen.getByRole('link', { name: '← Volver' }))
  await u.click(await screen.findByRole('link', { name: /Taller sur/ }))
  expect((await campo('Nombre del proyecto')).value).toBe('Taller sur')
  await waitFor(() => expect(screen.getByText('Encontrado en el ERP.')).toBeTruthy())
  await u.type(await campo('Asunto'), 'Diseño')
  await u.type(await campo('Requerimiento'), 'Taller')
  await u.selectOptions(await campo('Ingeniero de Diseño'), 'Lucía Paredes')
  fireEvent.change(await campo('Fecha requerida'), { target: { value: dia(3) } })
  await pulsar(u, 'Registrar solicitud')
  expect(await screen.findByRole('heading', { name: 'SOL-0013 · Taller sur' })).toBeTruthy()
  expect(por('Taller sur')!.documentos).toHaveLength(1)
})

test('CA5: elimina un borrador solo si se confirma', async () => {
  const id = por('Laboratorio de química')!.id
  const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false)
  const u = abrir(`/solicitudes/${id}/editar`)
  await screen.findByRole('heading', { name: 'Editar borrador' })
  await pulsar(u, 'Eliminar borrador')
  expect(por('Laboratorio de química')).toBeTruthy()
  confirmar.mockReturnValue(true)
  await pulsar(u, 'Eliminar borrador')
  expect(await screen.findByRole('heading', { name: 'Solicitudes de Diseño' })).toBeTruthy()
  expect(por('Laboratorio de química')).toBeUndefined()
})

test('CA5: el borrador de otro Ejecutivo no se puede abrir', async () => {
  abrir(`/solicitudes/${por('Laboratorio de química')!.id}/editar`, BRUNO)
  expect(await screen.findByText('No existe o no puedes verla.')).toBeTruthy()
})

test('HU3 CA3: corrige una observada, cambia su archivo y la reenvía', async () => {
  const s = por('Cámara de conservación')!
  const u = abrir(`/solicitudes/${s.id}`, ANA)
  await u.click(await screen.findByRole('link', { name: 'Corregir y reenviar' }))
  expect(await screen.findByText(/Falta el plano de planta con medidas/)).toBeTruthy()
  await waitFor(() => expect(screen.getByText('Encontrado en el ERP.')).toBeTruthy())
  await pulsar(u, 'Quitar Plano_general.pdf')
  await pulsar(u, 'Quitar Especificaciones.xlsx')
  await u.upload(await campo(ARCHIVOS), plano('Planta_medidas.pdf'))
  await pulsar(u, 'Guardar y reenviar')
  expect(await screen.findByText('SOL-0009 reenviada a Ingeniería.')).toBeTruthy()
  expect(s).toMatchObject({ estado: 'OPORTUNIDAD', motivo_observacion: null, documentos: [{ nombre: 'Planta_medidas.pdf' }] })
})

test('si el reenvío falla tras guardar, avisa y al reintentar no duplica el archivo', async () => {
  const s = por('Cámara de conservación')!
  const u = abrir(`/solicitudes/${s.id}/editar`)
  await waitFor(() => expect(screen.getByText('Encontrado en el ERP.')).toBeTruthy())
  servidor.use(http.post('*/api/solicitudes/:id/acciones', () => HttpResponse.json({ codigo: 'X', mensaje: 'No disponible.' }, { status: 500 }), { once: true }))
  await u.upload(await campo(ARCHIVOS), plano('Extra.pdf'))
  await pulsar(u, 'Guardar y reenviar')
  expect(await screen.findByText('No disponible.')).toBeTruthy()
  await pulsar(u, 'Guardar y reenviar')
  expect(await screen.findByText('SOL-0009 reenviada a Ingeniería.')).toBeTruthy()
  expect(s.documentos.filter((d) => d.nombre === 'Extra.pdf')).toHaveLength(1)
})

test('quien no puede editar no ve el formulario', async () => {
  const ajena = por('Cámara de conservación')!.id
  abrir(`/solicitudes/${ajena}/editar`, BRUNO)
  expect(await screen.findByText(/No puedes editar esta solicitud/)).toBeTruthy()
})

test('el Ingeniero ve el detalle sin botón de edición', async () => {
  abrir(`/solicitudes/${por('Cámara de conservación')!.id}`, DIEGO)
  expect(await screen.findByRole('heading', { name: /SOL-0009/ })).toBeTruthy()
  expect(screen.queryByRole('link', { name: /Corregir|Editar/ })).toBeNull()
})
