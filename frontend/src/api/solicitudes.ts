import { useQuery } from '@tanstack/react-query'
import { GRUPOS, type Grupo } from '../etiquetas'
import { api, datos, type Esquemas } from './cliente'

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
