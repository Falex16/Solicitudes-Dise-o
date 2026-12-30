// SPEC §4: cada operación, desde cada estado y con cada usuario. La tabla se escribe aquí a mano, sin usar reglas.ts.
import { expect, test } from 'vitest'
import type { Esquemas } from '../api/cliente'
import { formulario, pdf, pedir } from '../pruebas'
import * as bd from './datos'

type Estado = Esquemas['Estado']
const USUARIOS = { ANA: 1, BRUNO: 2, DIEGO: 3, LUCIA: 4, CARLA: 5 }
const { ANA, DIEGO, CARLA } = USUARIOS
const ESTADOS: Estado[] = [
  'BORRADOR', 'OPORTUNIDAD', 'OBSERVADO', 'TRABAJANDO', 'ATENDIDO', 'ENVIADO', 'ADJUDICADO', 'PERDIDO', 'DESCARTADO', 'REVISION',
]

const accion = (cuerpo: object) => (u: number, s: string) => pedir(u, 'POST', `${s}/acciones`, cuerpo)
const resultado = (cuerpo: object) => (u: number, s: string) => pedir(u, 'POST', `${s}/resultado`, cuerpo)
const documento = (origen: string) => (u: number, camino: string) => {
  const s = bd.solicitudes.find((x) => camino.endsWith(`/${x.id}`))!
  s.documentos.push(bd.documento('otro.pdf', origen as 'COMERCIAL'))
  return pedir(u, 'DELETE', `/documentos/${s.documentos.at(-1)!.id}`)
}
const EDICION = {
  cliente_numero_documento: '20100000001', proyecto: 'P', asunto: 'A', descripcion: 'D', ingeniero_id: '3', fecha_requerida: '2099-01-15',
  prioridad: 'ALTA', tipo_proyecto: 'SUMINISTRO', tipos_oportunidad: ['VRF_VRV'], marcas: ['LG'],
}
const ABIERTAS = ['OPORTUNIDAD', 'OBSERVADO', 'TRABAJANDO', 'ATENDIDO', 'ENVIADO']
const mismo = (...estados: string[]) => Object.fromEntries(estados.map((e) => [e, e]))
const hacia = (destino: string, ...estados: string[]) => Object.fromEntries(estados.map((e) => [e, destino]))

/** Operación, quién puede, desde → hacia, y la acción que debe anunciar `acciones_permitidas`. */
const TABLA: [string, number, Record<string, string>, (u: number, s: string) => ReturnType<typeof pedir>, string[]][] = [
  ['editar o registrar un borrador', ANA, { BORRADOR: 'OPORTUNIDAD', ...mismo('OPORTUNIDAD', 'OBSERVADO') }, (u, s) => pedir(u, 'PUT', s, formulario(EDICION)), ['EDITAR']],
  ['eliminar borrador', ANA, { BORRADOR: 'BORRADOR' }, (u, s) => pedir(u, 'DELETE', s), ['ELIMINAR_BORRADOR']],
  ['atender', DIEGO, hacia('TRABAJANDO', 'OPORTUNIDAD'), accion({ accion: 'ATENDER' }), ['ATENDER']],
  ['observar', DIEGO, hacia('OBSERVADO', 'OPORTUNIDAD', 'TRABAJANDO'), accion({ accion: 'OBSERVAR', motivo: 'M' }), ['OBSERVAR']],
  ['reenviar', ANA, hacia('OPORTUNIDAD', 'OBSERVADO'), accion({ accion: 'REENVIAR' }), ['REENVIAR']],
  ['guardar selección', DIEGO, hacia('ATENDIDO', 'TRABAJANDO', 'ATENDIDO'), (u, s) => pedir(u, 'PUT', `${s}/seleccion`, formulario({ asunto: 'A', descripcion: 'D' })), ['REGISTRAR_SELECCION', 'MODIFICAR_SELECCION']],
  ['eliminar selección', DIEGO, hacia('TRABAJANDO', 'ATENDIDO'), accion({ accion: 'ELIMINAR_SELECCION' }), ['ELIMINAR_SELECCION']],
  ['guardar cotización', ANA, mismo('ATENDIDO'), (u, s) => pedir(u, 'PUT', `${s}/cotizacion`, formulario({ asunto: 'A' })), ['COTIZAR']],
  ['enviar cotización', ANA, hacia('ENVIADO', 'ATENDIDO'), (u, s) => pedir(u, 'POST', `${s}/cotizacion/envio`), ['COTIZAR']],
  ['adjudicar', ANA, hacia('ADJUDICADO', 'ENVIADO'), resultado({ resultado: 'ADJUDICADO' }), ['REGISTRAR_RESULTADO']],
  ['perder', ANA, hacia('PERDIDO', 'ENVIADO'), resultado({ resultado: 'PERDIDO', motivo: 'PRECIO' }), ['REGISTRAR_RESULTADO']],
  ['revisar', ANA, hacia('REVISION', 'ENVIADO'), resultado({ resultado: 'REVISION' }), ['REGISTRAR_RESULTADO']],
  ['descartar', ANA, hacia('DESCARTADO', ...ABIERTAS), accion({ accion: 'DESCARTAR', motivo: 'M' }), ['DESCARTAR']],
  ['reasignar', ANA, mismo(...ABIERTAS), accion({ accion: 'REASIGNAR', ingeniero_id: 4 }), ['REASIGNAR']],
  ['quitar archivo de Comercial', ANA, mismo('BORRADOR', 'OPORTUNIDAD', 'OBSERVADO'), documento('COMERCIAL'), ['EDITAR']],
  ['quitar archivo de Ingeniería', DIEGO, mismo('ATENDIDO'), documento('INGENIERIA'), ['MODIFICAR_SELECCION']],
  ['quitar archivo de cotización', ANA, mismo('ATENDIDO'), documento('COTIZACION'), ['COTIZAR']],
]

/** Copia de SOL-0005, que es de Ana y Diego y tiene selección, cotización y archivos: sirve para cualquier estado. */
function preparar(estado: Estado) {
  const s = structuredClone(bd.solicitudes.find((x) => x.numero === 5)!)
  bd.solicitudes.push(Object.assign(s, { id: bd.nuevoId(), estado }))
  s.documentos.forEach((d) => (d.id = bd.nuevoId()))
  return s
}

const CASOS = ESTADOS.flatMap((estado) => Object.entries(USUARIOS).map(([nombre, usuario]) => ({ estado, nombre, usuario })))

test.each(TABLA)('%s: 403 a quien no le toca, 409 fuera de su estado y solo entonces procede', async (_, quien, caminos, ejecutar, anunciadas) => {
  await Promise.all(CASOS.map(async ({ estado, nombre, usuario }) => {
    const s = preparar(estado)
    const caso = `${estado} · ${nombre}`
    const camino = `/solicitudes/${s.id}`
    const pasos = s.historial.length
    const permitido = usuario === quien && estado in caminos
    const visto = await pedir(usuario, 'GET', camino)
    const r = await ejecutar(usuario, camino)
    if (permitido) expect([200, 204], caso).toContain(r.estado)
    else expect(r.estado, caso).toBe(usuario === quien ? 409 : 403)
    expect(s.estado, caso).toBe(permitido ? caminos[estado] : estado)
    // Lo rechazado no deja rastro; todo cambio de una solicitud registrada, sí.
    if (!permitido) expect(s.historial.length, caso).toBe(pasos)
    else if (estado !== 'BORRADOR') {
      expect(s.historial.length, caso).toBe(pasos + 1)
      expect(s.historial.at(-1), caso).toMatchObject({ estado: s.estado, usuario: quien === ANA ? 'Ana Torres' : 'Diego Salas' })
    }
    // La interfaz dibuja sus botones con esta lista: debe coincidir con lo que el servidor acepta.
    if (visto.estado === 200) expect(visto.cuerpo.acciones_permitidas.some((a: string) => anunciadas.includes(a)), caso).toBe(permitido)
    else expect([visto.estado, estado], caso).toEqual([404, 'BORRADOR'])
  }))
})

test('Gerencia recibe 403 en toda escritura, también al registrar; el Ingeniero no registra', async () => {
  for (const u of [CARLA, DIEGO]) expect((await pedir(u, 'POST', '/solicitudes', formulario(EDICION))).estado).toBe(403)
  expect((await pedir(CARLA, 'POST', '/solicitudes/99999/acciones', { accion: 'ATENDER' })).estado).toBe(403)
})

test('el orden es 403, 409 y 422', async () => {
  const s = preparar('ADJUDICADO')
  const sinMotivo = (u: number) => pedir(u, 'POST', `/solicitudes/${s.id}/acciones`, { accion: 'DESCARTAR' })
  expect([(await sinMotivo(CARLA)).estado, (await sinMotivo(ANA)).estado]).toEqual([403, 409])
  s.estado = 'ENVIADO'
  expect((await sinMotivo(ANA)).estado).toBe(422)
})

const largo = 'x'.repeat(4001)
const grande = () => new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'plano.pdf')
test.each<[string, Estado, number, string, string, () => object, string[]]>([
  ['acción desconocida', 'OPORTUNIDAD', DIEGO, 'POST', '/acciones', () => ({ accion: 'BORRAR' }), ['accion']],
  ['observar sin motivo', 'OPORTUNIDAD', DIEGO, 'POST', '/acciones', () => ({ accion: 'OBSERVAR', motivo: '  ' }), ['motivo']],
  ['descartar sin motivo', 'ENVIADO', ANA, 'POST', '/acciones', () => ({ accion: 'DESCARTAR' }), ['motivo']],
  ['motivo muy largo', 'OPORTUNIDAD', DIEGO, 'POST', '/acciones', () => ({ accion: 'OBSERVAR', motivo: largo }), ['motivo']],
  ['reasignar al mismo', 'ENVIADO', ANA, 'POST', '/acciones', () => ({ accion: 'REASIGNAR', ingeniero_id: 3 }), ['ingeniero_id']],
  ['reasignar a quien no es ingeniero', 'ENVIADO', ANA, 'POST', '/acciones', () => ({ accion: 'REASIGNAR', ingeniero_id: 2 }), ['ingeniero_id']],
  ['selección vacía', 'TRABAJANDO', DIEGO, 'PUT', '/seleccion', () => formulario({}), ['asunto', 'descripcion']],
  ['selección muy larga', 'TRABAJANDO', DIEGO, 'PUT', '/seleccion', () => formulario({ asunto: largo, descripcion: largo }), ['asunto', 'descripcion']],
  ['archivo no permitido', 'TRABAJANDO', DIEGO, 'PUT', '/seleccion', () => formulario({ asunto: 'A', descripcion: 'D', archivos: new File(['x'], 'virus.exe') }), ['archivos']],
  ['archivo de más de 10 MB', 'TRABAJANDO', DIEGO, 'PUT', '/seleccion', () => formulario({ asunto: 'A', descripcion: 'D', archivos: grande() }), ['archivos']],
  ['cotización con datos inválidos', 'ATENDIDO', ANA, 'PUT', '/cotizacion', () => formulario({ correo_destino: 'x', monto_centimos: '0', moneda: 'EUR' }), ['correo_destino', 'moneda', 'monto_centimos']],
  ['monto con decimales de céntimo', 'ATENDIDO', ANA, 'PUT', '/cotizacion', () => formulario({ monto_centimos: '10.5' }), ['monto_centimos']],
  ['resultado desconocido', 'ENVIADO', ANA, 'POST', '/resultado', () => ({ resultado: 'ENVIADO' }), ['resultado']],
  ['pérdida sin motivo', 'ENVIADO', ANA, 'POST', '/resultado', () => ({ resultado: 'PERDIDO' }), ['motivo']],
  ['comentario muy largo', 'ENVIADO', ANA, 'POST', '/resultado', () => ({ resultado: 'ADJUDICADO', comentario: largo }), ['comentario']],
])('422 y sin cambios: %s', async (_, estado, usuario, metodo, camino, cuerpo, campos) => {
  const s = preparar(estado)
  const antes = JSON.stringify(s)
  const r = await pedir(usuario, metodo, `/solicitudes/${s.id}${camino}`, cuerpo())
  expect([r.estado, Object.keys(r.cuerpo.campos ?? {}).sort()]).toEqual([422, campos])
  expect(JSON.stringify(s)).toBe(antes)
})

test('dos envíos a la vez: solo uno procede', async () => {
  const s = preparar('ATENDIDO')
  const enviar = () => pedir(ANA, 'POST', `/solicitudes/${s.id}/cotizacion/envio`)
  const pasos = s.historial.length
  expect((await Promise.all([enviar(), enviar()])).map((r) => r.estado).sort()).toEqual([200, 409])
  expect(s.historial.length).toBe(pasos + 1)
  // Tampoco se puede cambiar lo ya enviado.
  expect((await pedir(ANA, 'PUT', `/solicitudes/${s.id}/cotizacion`, formulario({ archivo: pdf() }))).estado).toBe(409)
})
