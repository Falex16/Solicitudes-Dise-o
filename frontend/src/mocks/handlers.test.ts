import { expect, test } from 'vitest'
import type { Esquemas } from '../api/cliente'
import { formulario, pdf, pedir } from '../pruebas'
import { solicitudes } from './datos'

const ANA = 1, BRUNO = 2, DIEGO = 3, LUCIA = 4, CARLA = 5

const id = (numero: number | null) => solicitudes.find((s) => s.numero === numero)!.id
const NUEVA = {
  cliente_numero_documento: '20100000001', proyecto: 'Sala de espera', asunto: 'Diseño', descripcion: 'Dos ambientes',
  ingeniero_id: '3', fecha_requerida: '2099-01-15', prioridad: 'ALTA',
  tipo_proyecto: 'SUMINISTRO', tipos_oportunidad: ['VRF_VRV'], marcas: ['LG'],
}

test('solo se puede entrar con un usuario de prueba activo', async () => {
  const entrar = async (correo: string) => (await fetch('http://localhost/api/sesion', { method: 'POST', body: JSON.stringify({ correo }) })).status
  expect(await entrar('ana@frioandino.test')).toBe(200)
  expect(await entrar('raul@frioandino.test')).toBe(422)
  expect(await entrar('nadie@frioandino.test')).toBe(422)
})

test('sin sesión responde 401 y sin token CSRF, 403', async () => {
  expect((await fetch('http://localhost/api/solicitudes')).status).toBe(401)
  const r = await fetch('http://localhost/api/solicitudes', { method: 'POST', headers: { Cookie: 'SIM_SESION=sim-1' } })
  expect(r.status).toBe(403)
})

test('recorre el flujo completo, sin doble envío, y crea la revisión', async () => {
  const alta = await pedir(ANA, 'POST', '/solicitudes', formulario({ ...NUEVA, archivos: pdf() }))
  expect(alta.estado).toBe(201)
  expect(alta.cuerpo).toMatchObject({ codigo: 'SOL-0013', estado: 'OPORTUNIDAD' })
  const s = `/solicitudes/${alta.cuerpo.id}`

  expect((await pedir(DIEGO, 'POST', `${s}/acciones`, { accion: 'OBSERVAR', motivo: ' ' })).estado).toBe(422)
  expect((await pedir(DIEGO, 'POST', `${s}/acciones`, { accion: 'OBSERVAR', motivo: 'Falta plano' })).cuerpo.estado).toBe('OBSERVADO')
  expect((await pedir(ANA, 'POST', `${s}/acciones`, { accion: 'REENVIAR' })).cuerpo.estado).toBe('OPORTUNIDAD')
  expect((await pedir(DIEGO, 'POST', `${s}/acciones`, { accion: 'ATENDER' })).cuerpo.estado).toBe('TRABAJANDO')
  const seleccion = { asunto: 'Selección', descripcion: 'Tres equipos' }
  expect((await pedir(DIEGO, 'PUT', `${s}/seleccion`, formulario(seleccion))).cuerpo.campos).toHaveProperty('archivos')
  expect((await pedir(DIEGO, 'PUT', `${s}/seleccion`, formulario({ ...seleccion, archivos: pdf() }))).cuerpo.estado).toBe('ATENDIDO')

  expect((await pedir(ANA, 'PUT', `${s}/cotizacion`, formulario({ asunto: 'Cotización' }))).cuerpo.estado).toBe('ATENDIDO')
  const incompleta = await pedir(ANA, 'POST', `${s}/cotizacion/envio`)
  expect(incompleta.estado).toBe(422)
  expect(Object.keys(incompleta.cuerpo.campos).sort()).toEqual(['archivo', 'correo_destino', 'descripcion', 'moneda', 'monto_centimos'])
  await pedir(ANA, 'PUT', `${s}/cotizacion`, formulario({
    correo_destino: 'a@b.test', asunto: 'Cotización', descripcion: 'Adjunta', monto_centimos: '4850050', moneda: 'USD', archivo: pdf(),
  }))
  expect((await pedir(ANA, 'POST', `${s}/cotizacion/envio`)).cuerpo).toMatchObject({ estado: 'ENVIADO', cotizacion: { monto_centimos: 4850050 } })
  expect((await pedir(ANA, 'POST', `${s}/cotizacion/envio`)).estado).toBe(409)

  expect((await pedir(ANA, 'POST', `${s}/resultado`, { resultado: 'PERDIDO' })).estado).toBe(422)
  const r2 = await pedir(ANA, 'POST', `${s}/resultado`, { resultado: 'REVISION', comentario: 'Menos equipos' })
  expect(r2.cuerpo).toMatchObject({ codigo: 'SOL-0013-R2', estado: 'OPORTUNIDAD', seleccion: null, cotizacion: null })
  expect(r2.cuerpo.documentos).toHaveLength(1)
  const original = (await pedir(ANA, 'GET', s)).cuerpo as Esquemas['Solicitud']
  expect(original.estado).toBe('REVISION')
  expect(original.historial?.at(-1)).toMatchObject({ estado: 'REVISION', comentario: 'Menos equipos' })
})

test('403 para Gerencia, otro ejecutivo y otro ingeniero, antes que el 409', async () => {
  const camino = `/solicitudes/${id(5)}/acciones`
  for (const u of [CARLA, BRUNO, LUCIA]) expect((await pedir(u, 'POST', camino, { accion: 'ATENDER' })).estado).toBe(403)
  expect((await pedir(DIEGO, 'POST', camino, { accion: 'ATENDER' })).estado).toBe(409)
})

test('registrar como descarte exige solo cliente, proyecto, descripción y motivo', async () => {
  const minimo = { cliente_numero_documento: '20100000001', evaluacion: 'DESCARTAR' }
  const falta = await pedir(ANA, 'POST', '/solicitudes', formulario(minimo))
  expect(Object.keys(falta.cuerpo.campos).sort()).toEqual(['descripcion', 'motivo_descarte', 'proyecto'])
  const ok = await pedir(ANA, 'POST', '/solicitudes', formulario({ ...minimo, proyecto: 'P', descripcion: 'D', motivo_descarte: 'Sin presupuesto' }))
  expect(ok.cuerpo).toMatchObject({ codigo: 'SOL-0013', estado: 'DESCARTADO' })
  expect(ok.cuerpo.historial[0].motivo).toBe('Sin presupuesto')
})

test('el borrador solo lo ve y lo elimina su dueño', async () => {
  const b = `/solicitudes/${id(null)}`
  expect((await pedir(BRUNO, 'GET', b)).estado).toBe(404)
  expect((await pedir(BRUNO, 'DELETE', b)).estado).toBe(403)
  expect((await pedir(ANA, 'DELETE', `/solicitudes/${id(12)}`)).estado).toBe(409)
  expect((await pedir(ANA, 'DELETE', b)).estado).toBe(204)
  expect((await pedir(ANA, 'GET', b)).estado).toBe(404)
})

test('cada rol ve por defecto lo suyo', async () => {
  const contar = async (u: number, q = '') => (await pedir(u, 'GET', '/solicitudes' + q)).cuerpo.length
  expect(await contar(BRUNO)).toBe(1)
  expect(await contar(LUCIA)).toBe(1)
  expect(await contar(CARLA)).toBe(13)
  expect(await contar(BRUNO, '?alcance=TODAS')).toBe(13)
  expect(await contar(ANA, '?estado=BORRADOR')).toBe(1)
})

const registrar = (valores: Parameters<typeof formulario>[0]) => pedir(ANA, 'POST', '/solicitudes', formulario(valores))
const campos = async (valores: Parameters<typeof formulario>[0]) => Object.keys((await registrar(valores)).cuerpo.campos ?? {}).sort()

test('registrar exige todo menos observaciones; el borrador, solo el cliente', async () => {
  const nuevo = { cliente_numero_documento: '20999999991' }
  expect(await campos(nuevo)).toEqual([
    'archivos', 'asunto', 'cliente_correo', 'cliente_nombre', 'cliente_sector', 'cliente_telefono', 'descripcion', 'fecha_requerida',
    'ingeniero_id', 'marcas', 'prioridad', 'proyecto', 'tipo_proyecto', 'tipos_oportunidad',
  ])
  expect((await registrar({ ...nuevo, cliente_nombre: 'Hotel Mirador SAC', borrador: 'true' })).estado).toBe(201)
})

test('valida correo, teléfono y sector, también en un borrador', async () => {
  const malo = { cliente_numero_documento: '20999999991', cliente_nombre: 'N', cliente_correo: 'sin-arroba', cliente_telefono: '12ab', cliente_sector: 'Otro' }
  expect(await campos({ ...malo, borrador: 'true' })).toEqual(['cliente_correo', 'cliente_sector', 'cliente_telefono'])
})

test('las marcas deben corresponder a los tipos elegidos', async () => {
  const con = (tipos_oportunidad: string[], marcas: string[]) => campos({ ...NUEVA, archivos: pdf(), tipos_oportunidad, marcas })
  expect(await con(['VRF_VRV'], ['LG', 'S&P'])).toEqual(['marcas'])
  expect(await con(['REFRIGERACION'], ['Daikin'])).toEqual(['marcas'])
  expect(await con(['VRF_VRV', 'VENTILACION_MECANICA'], ['LG', 'S&P'])).toEqual([])
  expect(await con(['HVAC_R'], ['LG', 'Midea', 'Daikin', 'S&P', 'Elgin', 'Copeland'])).toEqual([])
  expect(await con(['OTROS'], ['LG'])).toEqual(['marcas', 'tipos_oportunidad'])
})

test('completa y corrige los datos de un cliente existente, pero no su nombre', async () => {
  const incompleto = { ...NUEVA, archivos: pdf(), cliente_numero_documento: '20100000005' }
  expect(await campos(incompleto)).toEqual(['cliente_sector', 'cliente_telefono'])
  const ok = await registrar({ ...incompleto, cliente_nombre: 'Otro nombre', cliente_sector: 'Horeca', cliente_correo: 'obras@costaserena.test', cliente_telefono: '01 555 0105' })
  expect(ok.cuerpo.cliente).toMatchObject({ nombre: 'Hotel Costa Serena SAC', sector: 'Horeca', correo: 'obras@costaserena.test', telefono: '01 555 0105' })
  // Un dato vacío no borra el guardado.
  expect((await registrar({ ...incompleto, archivos: pdf() })).cuerpo.cliente.telefono).toBe('01 555 0105')
})

test('el nombre se corrige en un cliente de origen NUEVO; vacío no lo borra', async () => {
  const nuevo = { cliente_numero_documento: '20999999991', borrador: 'true' }
  const b = (await registrar({ ...nuevo, cliente_nombre: 'Hotel Mirdor SAC' })).cuerpo
  const corregir = (cliente_nombre: string) => pedir(ANA, 'PUT', `/solicitudes/${b.id}`, formulario({ ...nuevo, cliente_nombre }))
  expect((await corregir('Hotel Mirador SAC')).cuerpo.cliente).toMatchObject({ nombre: 'Hotel Mirador SAC', origen: 'NUEVO' })
  expect((await corregir('')).cuerpo.cliente.nombre).toBe('Hotel Mirador SAC')
  expect(Object.keys((await corregir('x'.repeat(201))).cuerpo.campos)).toEqual(['cliente_nombre'])
})

test('cambiar de ingeniero al editar queda en el historial con su nombre', async () => {
  const editar = async (ingeniero_id: string) =>
    (await pedir(ANA, 'PUT', `/solicitudes/${id(12)}`, formulario({ ...NUEVA, ingeniero_id }))).cuerpo.historial.at(-1).motivo
  expect(await editar('3')).toBe('Datos modificados')
  expect(await editar('4')).toBe('Datos modificados. Reasignado a Lucía Paredes')
})

test('una registrada puede cambiar de cliente, con constancia; una revisión no', async () => {
  const editar = (s: number, cliente_numero_documento: string) => pedir(ANA, 'PUT', `/solicitudes/${s}`, formulario({ ...NUEVA, cliente_numero_documento }))
  const r = (await editar(id(12), '20100000002')).cuerpo
  expect(r.cliente_nombre).toBe('Supermercados El Valle SA')
  expect(r.historial.at(-1).motivo).toBe('Datos modificados. Cliente cambiado a Supermercados El Valle SA')
  const r2 = solicitudes.find((s) => s.numero === 2 && s.revision === 2)!.id
  expect(Object.keys((await editar(r2, '20100000002')).cuerpo.campos)).toEqual(['cliente_numero_documento'])
  expect((await editar(r2, '20100000001')).estado).toBe(200)
})

test('cuenta los saltos de línea como la pantalla, quita repetidos y rechaza fechas que no existen', async () => {
  const lleno = { ...NUEVA, archivos: pdf() }
  const ok = await registrar({ ...lleno, descripcion: `${'x'.repeat(1999)}\n${'x'.repeat(2000)}`, marcas: ['LG', 'LG'] })
  expect([ok.estado, ok.cuerpo.descripcion.length, ok.cuerpo.marcas]).toEqual([201, 4000, ['LG']])
  expect(await campos({ ...lleno, fecha_requerida: '2099-02-30' })).toEqual(['fecha_requerida'])
})

test('eliminar la selección borra también la cotización guardada y su archivo', async () => {
  const s = `/solicitudes/${id(6)}`
  await pedir(ANA, 'PUT', `${s}/cotizacion`, formulario({
    correo_destino: 'a@b.test', asunto: 'C', descripcion: 'D', monto_centimos: '100', moneda: 'PEN', archivo: pdf(),
  }))
  const r = (await pedir(DIEGO, 'POST', `${s}/acciones`, { accion: 'ELIMINAR_SELECCION' })).cuerpo as Esquemas['Solicitud']
  expect(r).toMatchObject({ estado: 'TRABAJANDO', seleccion: null, cotizacion: null })
  expect(r.documentos!.every((d) => d.origen === 'COMERCIAL')).toBe(true)
  expect(r.historial!.at(-1)!.motivo).toBe('Selección técnica y cotización guardada eliminadas')
  // Con una selección nueva, lo anterior ya no se puede enviar.
  await pedir(DIEGO, 'PUT', `${s}/seleccion`, formulario({ asunto: 'A', descripcion: 'D', archivos: pdf() }))
  expect((await pedir(ANA, 'POST', `${s}/cotizacion/envio`)).estado).toBe(422)
})

test('límites de longitud y de archivos', async () => {
  const lleno = { ...NUEVA, archivos: pdf() }
  expect(await campos({ ...lleno, cliente_correo: `${'a'.repeat(250)}@b.test`, cliente_telefono: `123456${' '.repeat(25)}7` })).toEqual(['cliente_correo', 'cliente_telefono'])
  expect(await campos({ ...lleno, evaluacion: 'DESCARTAR', motivo_descarte: 'x'.repeat(1001) })).toEqual(['motivo_descarte'])
  expect(await campos({ ...lleno, archivos: new File(['x'], `${'a'.repeat(252)}.pdf`) })).toEqual(['archivos'])
  const con = (n: number) => {
    const fd = formulario(NUEVA)
    for (let i = 0; i < n; i++) fd.append('archivos', pdf())
    return pedir(ANA, 'POST', '/solicitudes', fd)
  }
  expect((await con(11)).cuerpo.campos).toHaveProperty('archivos')
  expect((await con(10)).estado).toBe(201)
})

test('más de 50 MB en total responde 413 y no guarda', async () => {
  const antes = solicitudes.length
  const r = await registrar({ ...NUEVA, archivos: new File([new Uint8Array(50 * 1024 * 1024 + 1)], 'plano.pdf') })
  expect([r.estado, r.cuerpo.codigo]).toEqual([413, 'ERROR_413'])
  expect(solicitudes).toHaveLength(antes)
})

const descargar = async (documento: number) => {
  const r = await fetch(`http://localhost/api/documentos/${documento}`, { headers: { Cookie: `SIM_SESION=sim-${ANA}` } })
  return new Uint8Array(await r.arrayBuffer())
}

test('el contenido de los archivos de ejemplo corresponde a su extensión', async () => {
  const FIRMA: Record<string, string> = { pdf: '%PDF', xlsx: 'PK\x03\x04' }
  for (const d of solicitudes.flatMap((s) => s.documentos)) {
    const inicio = String.fromCharCode(...(await descargar(d.id)).slice(0, 4))
    expect(inicio, d.nombre).toBe(FIRMA[d.nombre.split('.').pop()!])
  }
})

test('un archivo subido se descarga idéntico, byte por byte', async () => {
  const original = Uint8Array.from({ length: 70_000 }, (_, i) => (i * 31 + (i >> 8)) % 256)
  const { cuerpo } = await pedir(ANA, 'POST', '/solicitudes', formulario({ ...NUEVA, archivos: new File([original], 'Medidas.xlsx') }))
  expect(await descargar(cuerpo.documentos[0].id)).toEqual(original)
})
