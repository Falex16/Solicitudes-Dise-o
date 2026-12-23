import { MutationCache, QueryCache, QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, datos, ErrorApi, type Esquemas } from './cliente'

type Usuario = Esquemas['Usuario']
const CLAVE = ['sesion']

/** Al cambiar de usuario se borra todo lo consultado por el anterior. */
function cambiarSesion(qc: QueryClient, usuario: Usuario | null) {
  qc.setQueryData(CLAVE, usuario)
  qc.removeQueries({ predicate: (q) => q.queryKey[0] !== CLAVE[0] })
}

export function crearQueryClient() {
  const alFallar = (error: Error) => {
    if (error instanceof ErrorApi && error.estado === 401) cambiarSesion(qc, null)
  }
  const qc: QueryClient = new QueryClient({
    queryCache: new QueryCache({ onError: alFallar }),
    mutationCache: new MutationCache({ onError: alFallar }),
    defaultOptions: { queries: { retry: false } },
  })
  return qc
}

export const useSesion = () =>
  useQuery({
    queryKey: CLAVE,
    staleTime: Infinity,
    queryFn: () =>
      datos(api.GET('/sesion')).catch((e) => {
        if (e instanceof ErrorApi && e.estado === 401) return null
        throw e
      }),
  })

export function useIngresar() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: Esquemas['Credenciales']) => cambiarSesion(qc, await datos(api.POST('/sesion', { body }))),
  })
}

export function useSalir() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      await datos(api.DELETE('/sesion'))
      cambiarSesion(qc, null)
    },
  })
}
