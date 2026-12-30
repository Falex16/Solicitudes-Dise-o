// Backend simulado según docs/contrato/openapi.yaml. Las reglas de estado y permiso están en reglas.ts.
import { delay, http, HttpResponse } from 'msw'
import type { Esquemas } from '../api/cliente'
import * as bd from './datos'
import type { Cliente, Documento, Solicitud, Usuario } from './datos'
import { accionesPermitidas, autorizar, dia, ErrorHttp, semaforo, type Accion } from './reglas'

type Campos = Record<string, string>
type Estado = Esquemas['Estado']

const PRIORIDADES = ['ALTA', 'MEDIA', 'BAJA']
const TIPOS = ['VRF_VRV', 'VENTILACION_MECANICA', 'REFRIGERACION', 'HVAC_R']
const TIPOS_PROYECTO = ['SUMINISTRO', 'SUMINISTRO_E_INSTALACION']
const MOTIVOS = ['PRECIO', 'PLAZO', 'COMPETENCIA', 'SIN_RESPUESTA', 'OTRO']
const EXTENSIONES = /\.(pdf|png|jpe?g|webp|docx?|xlsx?|pptx?)$/i
const MAX_ARCHIVO = 10 * 1024 * 1024
const MAX_PETICION = 50 * 1024 * 1024
const MAX_ARCHIVOS = 10
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const TELEFONO = /^\+?([ ()-]*\d){6,15}[ ()-]*$/
const DATOS_CLIENTE = ['nombre', 'sector', 'correo', 'telefono'] as const
const OBLIGATORIO = 'Este dato es obligatorio.'

// ---------- Infraestructura ----------

function invalido(campos: Campos): never {
  throw new ErrorHttp(422, 'Revisa los datos marcados.', campos)
}
const exigir = (campos: Campos) => {
  if (Object.keys(campos).length) invalido(campos)
}

/**
 * El simulador corre en la página, así que escribe las cookies directamente. La de sesión tiene nombre propio:
 * una HttpOnly del mismo nombre, dejada en localhost por otra aplicación o por el backend real, no se podría reemplazar.
 */
function escribirCookie(nombre: string, valor: string) {
  if (typeof document !== 'undefined') document.cookie = `${nombre}=${valor}; path=/; SameSite=Lax`
}

function responderError(e: unknown) {
  if (!(e instanceof ErrorHttp)) throw e
  const cuerpo: Esquemas['Error'] = { codigo: `ERROR_${e.estado}`, mensaje: e.message, campos: e.campos }
  return HttpResponse.json(cuerpo, { status: e.estado })
}

interface Contexto {
  request: Request
  params: Record<string, string>
  usuario: Usuario
  /** Vacío si la petición no es un formulario. */
  fd: FormData
}

/** Ruta con sesión, CSRF y bloqueo de escritura para GERENCIA. */
function ruta(
  metodo: 'get' | 'post' | 'put' | 'delete',
  camino: string,
  atender: (c: Contexto) => unknown,
  estado = 200,
) {
  return http[metodo](`*/api${camino}`, async ({ request, params, cookies }) => {
    await delay()
    try {
      const u = bd.USUARIOS.find((x) => x.activo && cookies.SIM_SESION === `sim-${x.id}`)
      if (!u) throw new ErrorHttp(401, 'No hay una sesión abierta. Recarga la página.')
      if (metodo !== 'get') {
        if (!cookies['XSRF-TOKEN'] || request.headers.get('X-XSRF-TOKEN') !== cookies['XSRF-TOKEN'])
          throw new ErrorHttp(403, 'La petición no trae un token CSRF válido.')
        if (u.rol === 'GERENCIA') throw new ErrorHttp(403, 'Gerencia solo puede consultar.')
      }
      const fd = request.headers.get('Content-Type')?.startsWith('multipart/') ? await request.formData() : new FormData()
      if ([...fd.values()].reduce((n, v) => n + (typeof v === 'string' ? 0 : v.size), 0) > MAX_PETICION)
        throw new ErrorHttp(413, 'El envío supera 50 MB en total. Adjunta los archivos en partes.')
      const r = await atender({ request, params: params as Record<string, string>, usuario: bd.publico(u), fd })
      if (r instanceof Response) return r
      return r === undefined
        ? new HttpResponse(null, { status: 204 })
        : HttpResponse.json(r as Record<string, unknown>, { status: estado })
    } catch (e) {
      return responderError(e)
    }
  })
}

// ---------- Lectura ----------

const codigo = (s: Solicitud) =>
  s.numero === null ? null : `SOL-${String(s.numero).padStart(4, '0')}${s.revision > 1 ? `-R${s.revision}` : ''}`

const resumen = (s: Solicitud): Esquemas['SolicitudResumen'] => ({
  id: s.id,
  codigo: codigo(s),
  proyecto: s.proyecto,
  cliente_nombre: s.cliente.nombre,
  tipos_oportunidad: s.tipos_oportunidad,
  estado: s.estado,
  prioridad: s.prioridad,
  fecha_requerida: s.fecha_requerida,
  semaforo: semaforo(s),
  ingeniero: s.ingeniero,
})

const detalle = (s: Solicitud, u: Usuario): Esquemas['Solicitud'] => ({
  ...resumen(s),
  cliente: s.cliente,
  ejecutivo: s.ejecutivo,
  asunto: s.asunto,
  descripcion: s.descripcion,
  observaciones: s.observaciones,
  tipo_proyecto: s.tipo_proyecto,
  marcas: s.marcas,
  motivo_observacion: s.motivo_observacion,
  seleccion: s.seleccion,
  cotizacion: s.cotizacion,
  documentos: s.documentos.map(({ id, nombre, origen }) => ({ id, nombre, origen })),
  historial: s.historial,
  revisiones: s.numero === null ? [] : familia(s).map(resumen),
  acciones_permitidas: accionesPermitidas(s, u),
})

const familia = (s: Solicitud) =>
  bd.solicitudes.filter((x) => x.numero === s.numero).sort((a, b) => a.revision - b.revision)

const visible = (s: Solicitud, u: Usuario) => s.estado !== 'BORRADOR' || s.ejecutivo.id === u.id
const noExiste = () => new ErrorHttp(404, 'No existe o no puedes verla.')

function buscar(id: string) {
  const s = bd.solicitudes.find((x) => x.id === Number(id))
  if (!s) throw noExiste()
  return s
}

function listar({ request, usuario: u }: Contexto) {
  const p = new URL(request.url).searchParams
  const q = (p.get('q') ?? '').trim().toLowerCase()
  const tipo = p.get('tipo') as Esquemas['TipoOportunidad'] | null
  const estados = p.getAll('estado')
  const alcance = p.get('alcance') ?? (u.rol === 'GERENCIA' ? 'TODAS' : 'MIAS')
  return bd.solicitudes
    .filter(
      (s) =>
        visible(s, u) &&
        (estados.length ? estados.includes(s.estado) : s.estado !== 'BORRADOR') &&
        (alcance === 'TODAS' || s.ejecutivo.id === u.id || s.ingeniero?.id === u.id) &&
        (!tipo || s.tipos_oportunidad?.includes(tipo)) &&
        [codigo(s), s.cliente.nombre, s.proyecto].some((t) => t?.toLowerCase().includes(q)),
    )
    .map(resumen)
}

// ---------- Escritura ----------

function mover(s: Solicitud, u: Usuario, estado: Estado, motivo: string | null = null, comentario: string | null = null) {
  s.estado = estado
  s.historial.push({ estado, usuario: u.nombre, fecha_hora: new Date().toISOString(), motivo, comentario })
}
/** Deja constancia de un cambio que no mueve el estado. */
const anotar = (s: Solicitud, u: Usuario, texto: string) => mover(s, u, s.estado, texto)

/** El navegador envía los saltos de línea como \r\n: se cuentan como uno, igual que en la pantalla. */
const texto = (fd: FormData, k: string) => String(fd.get(k) ?? '').replaceAll('\r\n', '\n').trim()

function largo(campos: Campos, valores: Record<string, string>, limites: Record<string, number>) {
  for (const [k, max] of Object.entries(limites))
    if ((valores[k] ?? '').length > max) campos[k] = `Máximo ${max} caracteres.`
}

/** Los archivos vacíos que envía un formulario sin selección se ignoran. */
function leerArchivos(fd: FormData, k: string, campos: Campos) {
  const archivos = fd.getAll(k).filter((a): a is File => typeof a !== 'string' && (a.size > 0 || a.name !== ''))
  if (archivos.some((a) => !EXTENSIONES.test(a.name))) campos[k] = 'Solo se aceptan PDF, imágenes y archivos de Office.'
  else if (archivos.some((a) => a.size > MAX_ARCHIVO)) campos[k] = 'Cada archivo puede pesar hasta 10 MB.'
  else if (archivos.some((a) => a.name.length > 255)) campos[k] = 'El nombre de cada archivo puede tener hasta 255 caracteres.'
  else if (archivos.length > MAX_ARCHIVOS) campos[k] = `Máximo ${MAX_ARCHIVOS} archivos por envío.`
  return archivos
}
const adjuntar = (s: Solicitud, archivos: File[], origen: Documento['origen']) =>
  s.documentos.push(...archivos.map((a) => bd.documento(a.name, origen, a)))
const contar = (s: Solicitud | undefined, origen: Documento['origen']) =>
  s?.documentos.filter((d) => d.origen === origen).length ?? 0

/** Date.parse acepta días que no existen, como 2026-02-30, y los pasa al mes siguiente. */
const esFecha = (f: string) => !Number.isNaN(Date.parse(f)) && new Date(f).toISOString().startsWith(f)

const ingenieroActivo = (id: unknown) => {
  const i = bd.USUARIOS.find((x) => x.id === Number(id) && x.rol === 'INGENIERO' && x.activo)
  return i && bd.publico(i)
}

function guardarSolicitud({ fd, usuario: u }: Contexto, previa?: Solicitud) {
  const v = Object.fromEntries(
    ['cliente_numero_documento', 'cliente_nombre', 'cliente_sector', 'cliente_correo', 'cliente_telefono', 'proyecto', 'asunto',
      'descripcion', 'observaciones', 'tipo_proyecto', 'ingeniero_id', 'fecha_requerida', 'prioridad', 'evaluacion', 'motivo_descarte',
    ].map((k) => [k, texto(fd, k)]),
  )
  const tipos = [...new Set(fd.getAll('tipos_oportunidad').map(String))]
  const marcas = [...new Set(fd.getAll('marcas').map(String).filter(Boolean))]
  const borrador = fd.get('borrador') === 'true'
  const porRegistrar = !previa || previa.estado === 'BORRADOR'
  const descartar = v.evaluacion === 'DESCARTAR' && !borrador
  const campos: Campos = {}
  const archivos = leerArchivos(fd, 'archivos', campos)
  const cliente = bd.clientes.find((c) => c.numero_documento === v.cliente_numero_documento)

  // El nombre de un cliente del ERP no se cambia; los demás datos se pueden corregir.
  const editables = DATOS_CLIENTE.filter((k) => k !== 'nombre' || cliente?.origen !== 'ERP')

  largo(campos, v, {
    proyecto: 150, asunto: 150, descripcion: 4000, observaciones: 2000, motivo_descarte: 1000,
    cliente_correo: 254, cliente_telefono: 30, ...(editables.includes('nombre') && { cliente_nombre: 200 }),
  })
  if (!/^(\d{8}|\d{11})$/.test(v.cliente_numero_documento))
    campos.cliente_numero_documento = 'Ingresa un DNI (8 dígitos) o un RUC (11 dígitos).'
  else if (previa && previa.revision > 1 && v.cliente_numero_documento !== previa.cliente.numero_documento)
    campos.cliente_numero_documento = 'El cliente de una revisión no se puede cambiar.'
  else if (!cliente && !v.cliente_nombre) campos.cliente_nombre = 'Es un cliente nuevo: ingresa su nombre.'
  const enviado = (k: (typeof DATOS_CLIENTE)[number]) => (editables.includes(k) ? v[`cliente_${k}`] : '')
  if (enviado('correo') && !CORREO.test(enviado('correo'))) campos.cliente_correo = 'Ingresa un correo válido.'
  if (enviado('telefono') && !TELEFONO.test(enviado('telefono'))) campos.cliente_telefono = 'Ingresa un teléfono válido, de 6 a 15 dígitos.'
  if (enviado('sector') && !bd.SECTORES.includes(enviado('sector'))) campos.cliente_sector = 'Elige un sector de la lista.'
  if (v.prioridad && !PRIORIDADES.includes(v.prioridad)) campos.prioridad = 'Elige una prioridad válida.'
  if (v.tipo_proyecto && !TIPOS_PROYECTO.includes(v.tipo_proyecto)) campos.tipo_proyecto = 'Elige un tipo válido.'
  if (tipos.some((t) => !TIPOS.includes(t))) campos.tipos_oportunidad = 'Elige tipos válidos.'
  if (marcas.some((m) => !bd.MARCAS.find((x) => x.nombre === m)?.tipos_oportunidad.some((t) => tipos.includes(t))))
    campos.marcas = 'Elige marcas que correspondan a los tipos de oportunidad.'
  if (v.evaluacion && !['OPORTUNIDAD', 'DESCARTAR'].includes(v.evaluacion)) campos.evaluacion = 'Elige una evaluación válida.'
  if (v.ingeniero_id && !ingenieroActivo(v.ingeniero_id)) campos.ingeniero_id = 'Elige un ingeniero activo.'
  if (v.fecha_requerida) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v.fecha_requerida) || !esFecha(v.fecha_requerida))
      campos.fecha_requerida = 'Ingresa una fecha válida.'
    // Una solicitud ya registrada puede conservar su fecha aunque haya vencido.
    else if (!borrador && !descartar && v.fecha_requerida < dia() && (porRegistrar || v.fecha_requerida !== previa.fecha_requerida))
      campos.fecha_requerida = 'La fecha no puede ser anterior a hoy.'
  }
  if (!porRegistrar && borrador) campos.borrador = 'Una solicitud registrada no puede volver a borrador.'
  if (!porRegistrar && v.evaluacion === 'DESCARTAR') campos.evaluacion = 'Usa la acción Descartar.'
  if (!borrador) {
    const obligatorios = descartar
      ? ['proyecto', 'descripcion', 'motivo_descarte']
      : ['proyecto', 'tipo_proyecto', 'asunto', 'descripcion', 'ingeniero_id', 'fecha_requerida', 'prioridad']
    for (const k of obligatorios) if (!v[k]) campos[k] = OBLIGATORIO
    if (!descartar) {
      for (const k of DATOS_CLIENTE) if (!cliente?.[k] && !v[`cliente_${k}`]) campos[`cliente_${k}`] ??= OBLIGATORIO
      if (!tipos.length) campos.tipos_oportunidad = OBLIGATORIO
      if (!marcas.length) campos.marcas = OBLIGATORIO
      if (!archivos.length && !contar(previa, 'COMERCIAL')) campos.archivos ??= 'Adjunta al menos un archivo.'
    }
  }
  exigir(campos)

  const final: Cliente = cliente ?? { numero_documento: v.cliente_numero_documento, nombre: '', origen: 'NUEVO' }
  if (!cliente) bd.clientes.push(final)
  // Un dato vacío no borra el que ya se tenía.
  for (const k of editables) if (enviado(k)) final[k] = enviado(k)

  const s: Solicitud =
    previa ?? { id: bd.nuevoId(), numero: null, revision: 1, estado: 'BORRADOR', cliente: final, ejecutivo: u, documentos: [], historial: [] }
  const ingeniero = v.ingeniero_id ? ingenieroActivo(v.ingeniero_id) : undefined
  const cambios = [
    'Datos modificados',
    s.cliente !== final && `Cliente cambiado a ${final.nombre}`,
    ingeniero?.id !== s.ingeniero?.id && `Reasignado a ${ingeniero?.nombre}`,
  ]
  Object.assign(s, {
    cliente: final,
    proyecto: v.proyecto || undefined,
    asunto: v.asunto || undefined,
    descripcion: v.descripcion || undefined,
    observaciones: v.observaciones || undefined,
    tipo_proyecto: v.tipo_proyecto || undefined,
    tipos_oportunidad: tipos,
    marcas,
    ingeniero,
    fecha_requerida: v.fecha_requerida || undefined,
    prioridad: v.prioridad || undefined,
  })
  adjuntar(s, archivos, 'COMERCIAL')
  if (!previa) bd.solicitudes.unshift(s)
  if (!porRegistrar) anotar(s, u, cambios.filter(Boolean).join('. '))
  else if (!borrador) {
    s.numero = Math.max(0, ...bd.solicitudes.map((x) => x.numero ?? 0)) + 1
    mover(s, u, descartar ? 'DESCARTADO' : 'OPORTUNIDAD', descartar ? v.motivo_descarte : null)
  }
  return detalle(s, u)
}

const ACCIONES: Esquemas['Accion']['accion'][] = ['ATENDER', 'OBSERVAR', 'REENVIAR', 'ELIMINAR_SELECCION', 'DESCARTAR', 'REASIGNAR']

async function ejecutarAccion({ request, params, usuario: u }: Contexto) {
  const s = buscar(params.id)
  const cuerpo = (await request.json()) as Partial<Esquemas['Accion']>
  const { accion } = cuerpo
  if (!accion || !ACCIONES.includes(accion)) invalido({ accion: 'Acción desconocida.' })
  autorizar(s, u, accion)
  const motivo = cuerpo.motivo?.trim() ?? ''
  if ((accion === 'OBSERVAR' || accion === 'DESCARTAR') && !motivo) invalido({ motivo: 'Escribe el motivo.' })
  const campos: Campos = {}
  largo(campos, { motivo }, { motivo: 1000 })
  exigir(campos)
  switch (accion) {
    case 'ATENDER':
      mover(s, u, 'TRABAJANDO')
      break
    case 'OBSERVAR':
      s.motivo_observacion = motivo
      mover(s, u, 'OBSERVADO', motivo)
      break
    case 'REENVIAR':
      s.motivo_observacion = null
      mover(s, u, 'OPORTUNIDAD')
      break
    case 'ELIMINAR_SELECCION':
      // La cotización guardada se basaba en esta selección: no debe poder enviarse después.
      mover(s, u, 'TRABAJANDO', s.cotizacion ? 'Selección técnica y cotización guardada eliminadas' : 'Selección técnica eliminada')
      s.seleccion = null
      s.cotizacion = null
      s.documentos = s.documentos.filter((d) => d.origen === 'COMERCIAL')
      break
    case 'DESCARTAR':
      mover(s, u, 'DESCARTADO', motivo)
      break
    case 'REASIGNAR': {
      const i = ingenieroActivo(cuerpo.ingeniero_id)
      if (!i) invalido({ ingeniero_id: 'Elige un ingeniero activo.' })
      if (i.id === s.ingeniero?.id) invalido({ ingeniero_id: 'Ya es el responsable.' })
      s.ingeniero = i
      anotar(s, u, `Reasignado a ${i.nombre}`)
    }
  }
  return detalle(s, u)
}

function guardarSeleccion({ fd, params, usuario: u }: Contexto) {
  const s = buscar(params.id)
  const nueva = s.estado !== 'ATENDIDO'
  autorizar(s, u, nueva ? 'REGISTRAR_SELECCION' : 'MODIFICAR_SELECCION')
  const v = { asunto: texto(fd, 'asunto'), descripcion: texto(fd, 'descripcion') }
  const campos: Campos = {}
  const archivos = leerArchivos(fd, 'archivos', campos)
  largo(campos, v, { asunto: 150, descripcion: 4000 })
  if (!v.asunto) campos.asunto = OBLIGATORIO
  if (!v.descripcion) campos.descripcion = OBLIGATORIO
  if (!archivos.length && !contar(s, 'INGENIERIA')) campos.archivos ??= 'Adjunta al menos un archivo.'
  exigir(campos)
  s.seleccion = v
  adjuntar(s, archivos, 'INGENIERIA')
  if (nueva) mover(s, u, 'ATENDIDO')
  else anotar(s, u, 'Selección técnica modificada')
  return detalle(s, u)
}

function guardarCotizacion({ fd, params, usuario: u }: Contexto) {
  const s = buscar(params.id)
  autorizar(s, u, 'COTIZAR')
  const v = Object.fromEntries(['correo_destino', 'asunto', 'descripcion', 'monto_centimos', 'moneda'].map((k) => [k, texto(fd, k)]))
  const campos: Campos = {}
  const [archivo] = leerArchivos(fd, 'archivo', campos)
  largo(campos, v, { asunto: 150, descripcion: 4000, correo_destino: 254 })
  if (v.correo_destino && !CORREO.test(v.correo_destino)) campos.correo_destino = 'Ingresa un correo válido.'
  if (v.monto_centimos && !(/^\d+$/.test(v.monto_centimos) && Number.isSafeInteger(Number(v.monto_centimos)) && Number(v.monto_centimos) > 0))
    campos.monto_centimos = 'Ingresa un monto mayor que cero.'
  if (v.moneda && !['PEN', 'USD'].includes(v.moneda)) campos.moneda = 'Elige PEN o USD.'
  exigir(campos)
  s.cotizacion = {
    codigo: codigo(s)!.replace('SOL', 'COT'),
    correo_destino: v.correo_destino || undefined,
    asunto: v.asunto || undefined,
    descripcion: v.descripcion || undefined,
    monto_centimos: v.monto_centimos ? Number(v.monto_centimos) : undefined,
    moneda: (v.moneda || undefined) as Esquemas['Moneda'] | undefined,
    fecha_envio: null,
  }
  if (archivo) {
    s.documentos = s.documentos.filter((d) => d.origen !== 'COTIZACION')
    adjuntar(s, [archivo], 'COTIZACION')
  }
  anotar(s, u, 'Cotización guardada')
  return detalle(s, u)
}

function enviarCotizacion({ params, usuario: u }: Contexto) {
  const s = buscar(params.id)
  autorizar(s, u, 'COTIZAR')
  const campos: Campos = {}
  for (const k of ['correo_destino', 'asunto', 'descripcion', 'monto_centimos', 'moneda'] as const)
    if (!s.cotizacion?.[k]) campos[k] = OBLIGATORIO
  if (!contar(s, 'COTIZACION')) campos.archivo = 'Adjunta la cotización.'
  exigir(campos)
  s.cotizacion!.fecha_envio = new Date().toISOString()
  mover(s, u, 'ENVIADO')
  return detalle(s, u)
}

async function registrarResultado({ request, params, usuario: u }: Contexto) {
  const s = buscar(params.id)
  autorizar(s, u, 'REGISTRAR_RESULTADO')
  const { resultado, motivo, comentario } = (await request.json()) as { resultado?: Estado; motivo?: string; comentario?: string }
  const campos: Campos = {}
  if (!resultado || !['ADJUDICADO', 'PERDIDO', 'REVISION'].includes(resultado)) invalido({ resultado: 'Elige un resultado.' })
  if (resultado === 'PERDIDO' && !MOTIVOS.includes(motivo ?? '')) campos.motivo = 'Elige el motivo de la pérdida.'
  largo(campos, { comentario: comentario ?? '' }, { comentario: 1000 })
  exigir(campos)
  mover(s, u, resultado, resultado === 'PERDIDO' ? motivo : null, comentario?.trim() || null)
  if (resultado !== 'REVISION') return detalle(s, u)

  const revision = Math.max(...familia(s).map((x) => x.revision)) + 1
  const nueva: Solicitud = {
    ...s,
    id: bd.nuevoId(),
    revision,
    motivo_observacion: null,
    seleccion: null,
    cotizacion: null,
    documentos: s.documentos.filter((d) => d.origen === 'COMERCIAL').map((d) => bd.documento(d.nombre, d.origen, d.contenido)),
    historial: [],
  }
  bd.solicitudes.unshift(nueva)
  mover(nueva, u, 'OPORTUNIDAD', `Revisión de ${codigo(s)}`)
  return detalle(nueva, u)
}

// ---------- Archivos ----------

function buscarDocumento(id: string) {
  for (const s of bd.solicitudes) {
    const d = s.documentos.find((x) => x.id === Number(id))
    if (d) return { s, d }
  }
  throw noExiste()
}

const ACCION_POR_ORIGEN: Record<Documento['origen'], Accion> = {
  COMERCIAL: 'EDITAR',
  INGENIERIA: 'MODIFICAR_SELECCION',
  COTIZACION: 'COTIZAR',
}

function eliminarDocumento({ params, usuario: u }: Contexto) {
  const { s, d } = buscarDocumento(params.id)
  autorizar(s, u, ACCION_POR_ORIGEN[d.origen])
  if (s.estado !== 'BORRADOR' && d.origen !== 'COTIZACION' && contar(s, d.origen) === 1)
    throw new ErrorHttp(409, 'Es el único archivo: adjunta otro antes de eliminarlo.')
  s.documentos = s.documentos.filter((x) => x !== d)
  if (s.estado !== 'BORRADOR') anotar(s, u, `Archivo eliminado: ${d.nombre}`)
}

// ---------- Rutas ----------

export const handlers = [
  // Solo modo demostración (ADR-0002).
  http.post('*/api/sesion', async ({ request }) => {
    await delay()
    const { correo } = (await request.json()) as Partial<Esquemas['UsuarioDemo']>
    const u = bd.USUARIOS.find((x) => x.activo && x.correo === correo)
    if (!u) return responderError(new ErrorHttp(422, 'El usuario de prueba no existe.', { correo: 'Elige un usuario de prueba.' }))
    escribirCookie('SIM_SESION', `sim-${u.id}`)
    escribirCookie('XSRF-TOKEN', crypto.randomUUID())
    return HttpResponse.json(bd.publico(u))
  }),
  ruta('get', '/sesion', ({ usuario }) => usuario),

  ruta('get', '/ingenieros', () => bd.USUARIOS.filter((u) => u.rol === 'INGENIERO' && u.activo).map(bd.publico)),
  ruta('get', '/marcas', () => bd.MARCAS),
  ruta('get', '/sectores', () => bd.SECTORES),
  ruta('get', '/clientes/:numero', ({ params }) => {
    const c = bd.clientes.find((x) => x.numero_documento === params.numero)
    if (!c) throw new ErrorHttp(404, 'El cliente no existe en el ERP.')
    return c
  }),

  ruta('get', '/solicitudes', listar),
  ruta(
    'post',
    '/solicitudes',
    (c) => {
      if (c.usuario.rol !== 'EJECUTIVO') throw new ErrorHttp(403, 'Solo un Ejecutivo Comercial puede registrar solicitudes.')
      return guardarSolicitud(c)
    },
    201,
  ),
  ruta('get', '/solicitudes/:id', ({ params, usuario }) => {
    const s = buscar(params.id)
    if (!visible(s, usuario)) throw noExiste()
    return detalle(s, usuario)
  }),
  ruta('put', '/solicitudes/:id', (c) => {
    const s = buscar(c.params.id)
    autorizar(s, c.usuario, 'EDITAR')
    return guardarSolicitud(c, s)
  }),
  ruta('delete', '/solicitudes/:id', ({ params, usuario }) => {
    const s = buscar(params.id)
    autorizar(s, usuario, 'ELIMINAR_BORRADOR')
    bd.solicitudes.splice(bd.solicitudes.indexOf(s), 1)
  }),
  ruta('post', '/solicitudes/:id/acciones', ejecutarAccion),
  ruta('put', '/solicitudes/:id/seleccion', guardarSeleccion),
  ruta('put', '/solicitudes/:id/cotizacion', guardarCotizacion),
  ruta('post', '/solicitudes/:id/cotizacion/envio', enviarCotizacion),
  ruta('post', '/solicitudes/:id/resultado', registrarResultado),

  ruta('get', '/documentos/:id', ({ params, usuario }) => {
    const { s, d } = buscarDocumento(params.id)
    if (!visible(s, usuario)) throw noExiste()
    return new HttpResponse(d.contenido, { headers: { 'Content-Type': 'application/octet-stream' } })
  }),
  ruta('delete', '/documentos/:id', eliminarDocumento),
]
