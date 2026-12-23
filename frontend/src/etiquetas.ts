import type { Esquemas } from './api/cliente'

type Estado = Esquemas['Estado']

// Los objetos siguen el orden del flujo y de importancia: la lista ordena con él.
export const ESTADOS: Record<Estado, string> = {
  BORRADOR: 'Borrador',
  OPORTUNIDAD: 'Oportunidad',
  OBSERVADO: 'Observado',
  TRABAJANDO: 'Trabajando',
  ATENDIDO: 'Atendido',
  ENVIADO: 'Enviado',
  ADJUDICADO: 'Adjudicado',
  PERDIDO: 'Perdido',
  REVISION: 'Revisión',
  DESCARTADO: 'Descartado',
}
export const PRIORIDADES: Record<Esquemas['Prioridad'], string> = { ALTA: 'Alta', MEDIA: 'Media', BAJA: 'Baja' }
export const TIPOS: Record<Esquemas['TipoOportunidad'], string> = {
  VRF_VRV: 'VRF / VRV',
  VENTILACION_MECANICA: 'Ventilación Mecánica',
  REFRIGERACION: 'Refrigeración',
  OTROS: 'Otros',
}

export const GRUPOS = {
  abiertas: ['OPORTUNIDAD', 'OBSERVADO', 'TRABAJANDO', 'ATENDIDO', 'ENVIADO'],
  cerradas: ['ADJUDICADO', 'PERDIDO', 'REVISION', 'DESCARTADO'],
  borradores: ['BORRADOR'],
} satisfies Record<string, Estado[]>
export type Grupo = keyof typeof GRUPOS
