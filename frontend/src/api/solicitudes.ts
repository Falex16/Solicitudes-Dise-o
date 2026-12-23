import { useQuery, type QueryClient } from '@tanstack/react-query'
import { GRUPOS, type Grupo } from '../etiquetas'
import { api, datos, ErrorApi, type Esquemas } from './cliente'
import type { paths } from './esquema'

export interface Filtros {
  grupo: Grupo
  q?: string
  tipo?: Esquemas['TipoOportunidad']
  /** Sin valor, el servidor aplica el alcance propio del rol. */
  alcance?: 'MIAS' | 'TODAS'
}

export const useSolicitudes = ({ grupo, ...query }: Filtros) =>
  useQuery({
    queryKey: ['solicitudes', grupo, query] as const,
    queryFn: () => datos(api.GET('/solicitudes', { params: { query: { ...query, estado: GRUPOS[grupo] } } })),
    // Al buscar o filtrar se mantiene lo anterior; al cambiar de grupo no, porque cambian las columnas.
    placeholderData: (previo, consulta) => (consulta?.queryKey[1] === grupo ? previo : undefined),
  })

export const useSolicitud = (id: number) =>
  useQuery({
    queryKey: ['solicitud', id],
    queryFn: () => datos(api.GET('/solicitudes/{id}', { params: { path: { id } } })),
  })

export const useIngenieros = () =>
  useQuery({ queryKey: ['ingenieros'], queryFn: () => datos(api.GET('/ingenieros')) })

export const useMarcas = () => useQuery({ queryKey: ['marcas'], queryFn: () => datos(api.GET('/marcas')) })

export const useSectores = () => useQuery({ queryKey: ['sectores'], queryFn: () => datos(api.GET('/sectores')) })

export const DOCUMENTO = /^(\d{8}|\d{11})$/

/** Busca al cliente cuando el DNI o RUC está completo. `null` significa que no existe. */
export const useCliente = (numero: string) =>
  useQuery({
    queryKey: ['cliente', numero],
    enabled: DOCUMENTO.test(numero),
    queryFn: () =>
      datos(api.GET('/clientes/{numero_documento}', { params: { path: { numero_documento: numero } } })).catch((e) => {
        if (e instanceof ErrorApi && e.estado === 404) return null
        throw e
      }),
  })

/** Tras una escritura vuelve a pedir todo, salvo la sesión. */
export const refrescar = (qc: QueryClient) => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'sesion' })

export type SolicitudNueva = Omit<Esquemas['SolicitudNueva'], 'archivos'> & { archivos?: File[] }

/** Convierte a multipart; omite lo vacío y repite la clave en las listas. */
function aFormData(valores: object) {
  const fd = new FormData()
  for (const [clave, valor] of Object.entries(valores))
    for (const v of Array.isArray(valor) ? valor : [valor])
      if (v !== undefined && v !== '') fd.append(clave, v instanceof File ? v : String(v))
  return fd
}

export function guardarSolicitud(valores: SolicitudNueva, id?: number) {
  // Los tipos generados describen los archivos como texto binario; aquí viajan como File.
  const opciones = { body: valores as unknown as Esquemas['SolicitudNueva'], bodySerializer: aFormData }
  return datos(
    id === undefined
      ? api.POST('/solicitudes', opciones)
      : api.PUT('/solicitudes/{id}', { ...opciones, params: { path: { id } } }),
  )
}

export const eliminarBorrador = (id: number) => datos(api.DELETE('/solicitudes/{id}', { params: { path: { id } } }))

export const eliminarDocumento = (id: number) => datos(api.DELETE('/documentos/{id}', { params: { path: { id } } }))

export const ejecutarAccion = (id: number, body: Esquemas['Accion']) =>
  datos(api.POST('/solicitudes/{id}/acciones', { params: { path: { id } }, body }))

type Archivos<T> = Omit<T, 'archivos'> & { archivos?: File[] }
type CuerpoSeleccion = NonNullable<paths['/solicitudes/{id}/seleccion']['put']['requestBody']>['content']['multipart/form-data']
type CuerpoCotizacion = NonNullable<paths['/solicitudes/{id}/cotizacion']['put']['requestBody']>['content']['multipart/form-data']
type CuerpoResultado = paths['/solicitudes/{id}/resultado']['post']['requestBody']['content']['application/json']

export const guardarSeleccion = (id: number, valores: Archivos<CuerpoSeleccion>) =>
  datos(
    api.PUT('/solicitudes/{id}/seleccion', {
      params: { path: { id } },
      body: valores as unknown as CuerpoSeleccion,
      bodySerializer: aFormData,
    }),
  )

export const guardarCotizacion = (id: number, valores: Omit<CuerpoCotizacion, 'archivo'> & { archivo?: File }) =>
  datos(
    api.PUT('/solicitudes/{id}/cotizacion', {
      params: { path: { id } },
      body: valores as unknown as CuerpoCotizacion,
      bodySerializer: aFormData,
    }),
  )

export const enviarCotizacion = (id: number) => datos(api.POST('/solicitudes/{id}/cotizacion/envio', { params: { path: { id } } }))

/** Con REVISION devuelve la nueva revisión. */
export const registrarResultado = (id: number, body: CuerpoResultado) =>
  datos(api.POST('/solicitudes/{id}/resultado', { params: { path: { id } }, body }))

export const descargarDocumento = (id: number) => datos(api.GET('/documentos/{id}', { params: { path: { id } }, parseAs: 'blob' }))
