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
  HVAC_R: 'HVAC-R',
}
export const TIPOS_PROYECTO: Record<Esquemas['TipoProyecto'], string> = {
  SUMINISTRO: 'Suministro',
  SUMINISTRO_E_INSTALACION: 'Suministro e instalación',
}

/** Fecha local de hoy, YYYY-MM-DD. */
export const hoy = () => new Date().toLocaleDateString('sv')

export const GRUPOS = {
  abiertas: ['OPORTUNIDAD', 'OBSERVADO', 'TRABAJANDO', 'ATENDIDO', 'ENVIADO'],
  cerradas: ['ADJUDICADO', 'PERDIDO', 'REVISION', 'DESCARTADO'],
  borradores: ['BORRADOR'],
} satisfies Record<string, Estado[]>
export type Grupo = keyof typeof GRUPOS

export const MOTIVOS: Record<Esquemas['Motivo'], string> = {
  PRECIO: 'Precio',
  PLAZO: 'Plazo',
  COMPETENCIA: 'Competencia',
  SIN_RESPUESTA: 'Sin respuesta',
  OTRO: 'Otro',
}

/** 4850000 y USD → "USD 48 500.00" */
export const dinero = (centimos: number, moneda = '') =>
  `${moneda} ${(centimos / 100).toFixed(2).replace(/\B(?=(\d{3})+\.)/g, ' ')}`.trim()

/** "48500.5" o "48500,5" → 4850050. Sin separador de miles; `null` si no es un monto mayor que cero. */
export function aCentimos(texto: string) {
  const [, entero, decimal = ''] = /^(\d{1,11})(?:[.,](\d{1,2}))?$/.exec(texto.trim()) ?? []
  return Number(entero + decimal.padEnd(2, '0')) || null
}
