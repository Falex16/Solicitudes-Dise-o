import createClient from 'openapi-fetch'
import type { components, paths } from './esquema'

export type Esquemas = components['schemas']

export class ErrorApi extends Error {
  constructor(
    readonly estado: number,
    mensaje: string,
    readonly campos: Record<string, string> = {},
  ) {
    super(mensaje)
  }
}

const cookie = (nombre: string) =>
  document.cookie.split('; ').find((c) => c.startsWith(nombre + '='))?.slice(nombre.length + 1)

export const api = createClient<paths>({
  baseUrl: location.origin + '/api',
  // Se resuelve en cada llamada para que MSW pueda interceptarla en las pruebas.
  fetch: (peticion) => fetch(peticion),
})

api.use({
  onRequest({ request }) {
    if (request.method !== 'GET') request.headers.set('X-XSRF-TOKEN', cookie('XSRF-TOKEN') ?? '')
    return request
  },
  onError: () => new ErrorApi(0, 'No se pudo conectar con el servidor. Inténtalo de nuevo.'),
})

/** Devuelve los datos de la respuesta o lanza ErrorApi. */
export async function datos<T>(
  llamada: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  const { data, error, response } = await llamada
  if (response.ok) return data as T
  const e = (typeof error === 'object' ? error : null) as Esquemas['Error'] | null
  throw new ErrorApi(response.status, e?.mensaje ?? 'Ocurrió un error inesperado.', e?.campos)
}
