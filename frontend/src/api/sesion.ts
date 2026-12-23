import { QueryClient, useQuery } from '@tanstack/react-query'
import { api, datos } from './cliente'

export const crearQueryClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } })

/** Usuario actual según el servidor. */
export const useSesion = () =>
  useQuery({ queryKey: ['sesion'], staleTime: Infinity, queryFn: () => datos(api.GET('/sesion')) })
