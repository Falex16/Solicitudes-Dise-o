import { expect, test } from 'vitest'
import type { Esquemas } from '../api/cliente'
import { solicitudes } from './datos'

const ANA = 1, BRUNO = 2, DIEGO = 3, LUCIA = 4, CARLA = 5

async function pedir(usuario: number, metodo: string, camino: string, cuerpo?: object) {
  const esFormulario = cuerpo instanceof FormData
  const r = await fetch('http://localhost/api' + camino, {
    method: metodo,
    headers: {
      Cookie: `JSESSIONID=sim-${usuario}; XSRF-TOKEN=t`,
      'X-XSRF-TOKEN': 't',
      ...(cuerpo && !esFormulario ? { 'Content-Type': 'application/json' } : {}),
    },
    body: esFormulario ? cuerpo : cuerpo && JSON.stringify(cuerpo),
  })
  const t = await r.text()
  return { estado: r.status, cuerpo: t ? JSON.parse(t) : undefined }
}

function formulario(valores: Record<string, string | File>) {
  const fd = new FormData()
  for (const [k, v] of Object.entries(valores)) fd.append(k, v)
  return fd
}
const pdf = () => new File(['x'], 'archivo.pdf')
const id = (numero: number | null) => solicitudes.find((s) => s.numero === numero)!.id
const NUEVA = {
  cliente_numero_documento: '20100000001', proyecto: 'Sala de espera', asunto: 'Diseño', descripcion: 'Dos ambientes',
  ingeniero_id: '3', fecha_requerida: '2099-01-15', prioridad: 'ALTA',
}

test('solo se puede entrar con un usuario de prueba activo', async () => {
  const entrar = async (correo: string) => (await fetch('http://localhost/api/sesion', { method: 'POST', body: JSON.stringify({ correo }) })).status
  expect(await entrar('ana@frioandino.test')).toBe(200)
  expect(await entrar('raul@frioandino.test')).toBe(422)
  expect(await entrar('nadie@frioandino.test')).toBe(422)
})

test('sin sesión responde 401 y sin token CSRF, 403', async () => {
  expect((await fetch('http://localhost/api/solicitudes')).status).toBe(401)
  const r = await fetch('http://localhost/api/solicitudes', { method: 'POST', headers: { Cookie: 'JSESSIONID=sim-1' } })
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
