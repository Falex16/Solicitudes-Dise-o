// Datos ficticios en memoria: al recargar la página se reinician.
import type { Esquemas } from '../api/cliente'
import excel from './Especificaciones.xlsx?inline'
import { dia } from './reglas'

type Detalle = Esquemas['Solicitud']
export type Usuario = Esquemas['Usuario']
export type Cliente = Esquemas['Cliente']
type Origen = 'COMERCIAL' | 'INGENIERIA' | 'COTIZACION'

export interface Documento {
  id: number
  nombre: string
  origen: Origen
  contenido: Blob
}

export interface Solicitud
  extends Pick<
    Detalle,
    | 'id' | 'estado' | 'proyecto' | 'asunto' | 'descripcion' | 'observaciones' | 'tipo_proyecto' | 'tipos_oportunidad'
    | 'marcas' | 'prioridad' | 'fecha_requerida' | 'ingeniero' | 'motivo_observacion' | 'seleccion' | 'cotizacion'
  > {
  /** null mientras es borrador */
  numero: number | null
  revision: number
  cliente: Cliente
  ejecutivo: Usuario
  documentos: Documento[]
  historial: NonNullable<Detalle['historial']>
}

export const USUARIOS: (Usuario & { correo: string; activo: boolean })[] = [
  { id: 1, nombre: 'Ana Torres', rol: 'EJECUTIVO', correo: 'ana@frioandino.test', activo: true },
  { id: 2, nombre: 'Bruno Quispe', rol: 'EJECUTIVO', correo: 'bruno@frioandino.test', activo: true },
  { id: 3, nombre: 'Diego Salas', rol: 'INGENIERO', correo: 'diego@frioandino.test', activo: true },
  { id: 4, nombre: 'Lucía Paredes', rol: 'INGENIERO', correo: 'lucia@frioandino.test', activo: true },
  { id: 5, nombre: 'Carla Montes', rol: 'GERENCIA', correo: 'carla@frioandino.test', activo: true },
  { id: 6, nombre: 'Raúl Vega', rol: 'INGENIERO', correo: 'raul@frioandino.test', activo: false },
]

export const publico = ({ id, nombre, rol }: Usuario): Usuario => ({ id, nombre, rol })
const [ana, bruno, diego, lucia] = USUARIOS.map(publico)

export const SECTORES = [
  'Administrador', 'Alimentos', 'Arquitectura', 'Automotriz', 'Banco', 'Cliente Final', 'Constructora', 'Educación', 'Horeca',
  'Industria', 'Ingeniería', 'Inmobiliaria', 'Instalador', 'Mina', 'Retail', 'Salud', 'Transporte',
]
/** HVAC-R admite todas las marcas. */
export const MARCAS: Esquemas['Marca'][] = [
  { nombre: 'LG', tipos_oportunidad: ['VRF_VRV', 'HVAC_R'] },
  { nombre: 'Midea', tipos_oportunidad: ['VRF_VRV', 'HVAC_R'] },
  { nombre: 'Daikin', tipos_oportunidad: ['VRF_VRV', 'HVAC_R'] },
  { nombre: 'S&P', tipos_oportunidad: ['VENTILACION_MECANICA', 'HVAC_R'] },
  { nombre: 'Elgin', tipos_oportunidad: ['REFRIGERACION', 'HVAC_R'] },
  { nombre: 'Copeland', tipos_oportunidad: ['REFRIGERACION', 'HVAC_R'] },
]

export let clientes: Cliente[]
export let solicitudes: Solicitud[]
let ultimoId: number
export const nuevoId = () => ++ultimoId

/** Contenido de los archivos de ejemplo: un PDF mínimo que el navegador puede abrir. */
const PDF = `%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 420 200]/Contents 4 0 R/Resources<</Font<</F 5 0 R>>>>>>endobj
4 0 obj<</Length 58>>stream
BT /F 18 Tf 40 100 Td (Archivo ficticio de prueba) Tj ET  
endstream endobj
5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj
trailer<</Root 1 0 R>>
%%EOF`
/** El mismo libro de Excel que usa el backend en su demostración. */
const EXCEL = Uint8Array.from(atob(excel.split(',')[1]), (c) => c.charCodeAt(0))

export const documento = (nombre: string, origen: Origen, contenido = new Blob([nombre.endsWith('.xlsx') ? EXCEL : PDF])): Documento => ({
  id: nuevoId(),
  nombre,
  origen,
  contenido,
})

const CAMINO: Esquemas['Estado'][] = ['OPORTUNIDAD', 'TRABAJANDO', 'ATENDIDO', 'ENVIADO']

function semilla(
  numero: number | null,
  cliente: Cliente,
  proyecto: string,
  tipo: Esquemas['TipoOportunidad'],
  estado: Esquemas['Estado'],
  prioridad: Esquemas['Prioridad'],
  vence: number,
  extra: Partial<Solicitud> & { motivo?: string; comentario?: string; monto?: number; moneda?: Esquemas['Moneda'] } = {},
): Solicitud {
  const { motivo, comentario, monto = 2730000, moneda = 'PEN', ...resto } = extra
  const ejecutivo = resto.ejecutivo ?? ana
  const ingeniero = resto.ingeniero ?? diego
  const avance = CAMINO.indexOf(estado)
  // Las cerradas pasaron por todo el camino, salvo la descartada y la observada, que solo pasaron por OPORTUNIDAD.
  const previos =
    estado === 'BORRADOR' ? [] : avance >= 0 ? CAMINO.slice(0, avance + 1) : ['OBSERVADO', 'DESCARTADO'].includes(estado) ? CAMINO.slice(0, 1) : CAMINO
  const pasos = avance >= 0 || estado === 'BORRADOR' ? previos : [...previos, estado]
  const historial = pasos.map((e, i) => ({
    estado: e,
    usuario: ['TRABAJANDO', 'ATENDIDO', 'OBSERVADO'].includes(e) ? ingeniero.nombre : ejecutivo.nombre,
    fecha_hora: new Date(`${dia(i - pasos.length - 1)}T09:30:00`).toISOString(),
    motivo: e === estado ? (motivo ?? null) : null,
    comentario: e === estado ? (comentario ?? null) : null,
  }))
  const atendida = pasos.includes('ATENDIDO')
  const enviada = historial.find((h) => h.estado === 'ENVIADO')
  return {
    id: nuevoId(),
    numero,
    revision: 1,
    estado,
    cliente,
    proyecto,
    asunto: `Diseño para ${proyecto.toLowerCase()}`,
    descripcion: 'Climatización de ambientes según planos adjuntos.',
    tipo_proyecto: 'SUMINISTRO_E_INSTALACION',
    tipos_oportunidad: [tipo],
    marcas: [MARCAS.find((m) => m.tipos_oportunidad.includes(tipo))!.nombre],
    prioridad,
    fecha_requerida: dia(vence),
    ejecutivo,
    ingeniero,
    motivo_observacion: estado === 'OBSERVADO' ? motivo : null,
    seleccion: atendida ? { asunto: 'Selección de equipos', descripcion: 'Equipos dimensionados según la carga térmica calculada.' } : null,
    cotizacion: enviada
      ? {
          codigo: `COT-${String(numero).padStart(4, '0')}`,
          correo_destino: cliente.correo,
          asunto: `Cotización: ${proyecto}`,
          descripcion: 'Adjuntamos la cotización solicitada.',
          monto_centimos: monto,
          moneda,
          fecha_envio: enviada.fecha_hora,
        }
      : null,
    documentos: [
      documento('Plano_general.pdf', 'COMERCIAL'),
      documento('Especificaciones.xlsx', 'COMERCIAL'),
      ...(atendida ? [documento('Seleccion_tecnica.pdf', 'INGENIERIA')] : []),
      ...(enviada ? [documento('Cotizacion.pdf', 'COTIZACION')] : []),
    ],
    historial,
    ...resto,
  }
}

export function reiniciar() {
  ultimoId = 0
  const cli = (n: number, nombre: string, sector: string, correo: string): Cliente => ({
    numero_documento: `2010000000${n}`,
    nombre,
    sector,
    correo,
    telefono: `01 555 010${n}`,
    origen: 'ERP',
  })
  clientes = [
    cli(1, 'Clínica Santa Lucía SAC', 'Salud', 'compras@santalucia.test'),
    cli(2, 'Supermercados El Valle SA', 'Retail', 'proyectos@elvalle.test'),
    cli(3, 'Constructora Horizonte SAC', 'Constructora', 'obras@horizonte.test'),
    cli(4, 'Universidad del Pacífico Sur', 'Educación', 'infraestructura@pacificosur.test'),
    // Le faltan datos en el ERP, para probar que se pueden completar.
    { numero_documento: '20100000005', nombre: 'Hotel Costa Serena SAC', correo: 'compras@costaserena.test', origen: 'ERP' },
  ]
  const [clinica, valle, horizonte, universidad] = clientes
  solicitudes = [
    semilla(12, clinica, 'Climatización de quirófanos', 'VRF_VRV', 'OPORTUNIDAD', 'ALTA', 3),
    semilla(11, universidad, 'Aulas pabellón C', 'VRF_VRV', 'OPORTUNIDAD', 'MEDIA', 9),
    semilla(10, valle, 'Tienda Los Olivos', 'HVAC_R', 'OPORTUNIDAD', 'BAJA', 15, { ejecutivo: bruno, ingeniero: lucia }),
    semilla(9, valle, 'Cámara de conservación', 'REFRIGERACION', 'OBSERVADO', 'ALTA', 1, { motivo: 'Falta el plano de planta con medidas.' }),
    semilla(8, valle, 'Sala de procesos', 'REFRIGERACION', 'TRABAJANDO', 'MEDIA', 2),
    semilla(7, horizonte, 'Extracción de sótanos', 'VENTILACION_MECANICA', 'TRABAJANDO', 'ALTA', -1),
    semilla(6, clinica, 'Ala de hospitalización', 'VRF_VRV', 'ATENDIDO', 'MEDIA', 5),
    semilla(5, universidad, 'Auditorio central', 'VRF_VRV', 'ENVIADO', 'BAJA', 12, { monto: 4850000, moneda: 'USD' }),
    semilla(4, horizonte, 'Oficinas torre B', 'VENTILACION_MECANICA', 'ADJUDICADO', 'MEDIA', -8),
    semilla(3, valle, 'Almacén de lácteos', 'REFRIGERACION', 'PERDIDO', 'MEDIA', -12, { motivo: 'PRECIO', comentario: 'El cliente eligió una oferta menor.' }),
    semilla(2, clinica, 'Farmacia central', 'VRF_VRV', 'REVISION', 'ALTA', -5, { comentario: 'Pide reducir el número de equipos.' }),
    semilla(2, clinica, 'Farmacia central', 'VRF_VRV', 'OPORTUNIDAD', 'ALTA', 6, { revision: 2, motivo: 'Revisión de SOL-0002' }),
    semilla(1, horizonte, 'Caseta de ventas', 'HVAC_R', 'DESCARTADO', 'BAJA', -20, { motivo: 'El cliente canceló el proyecto.' }),
    semilla(null, universidad, 'Laboratorio de química', 'VENTILACION_MECANICA', 'BORRADOR', 'MEDIA', 20),
  ]
}
reiniciar()
