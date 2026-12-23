import type { Esquemas } from '../api/cliente'
import { ESTADOS } from '../etiquetas'

const COLOR: Partial<Record<Esquemas['Estado'], string>> = {
  ADJUDICADO: 'ok',
  PERDIDO: 'bad',
  DESCARTADO: 'bad',
  OBSERVADO: 'warn',
  BORRADOR: '',
}

export const EtiquetaEstado = ({ estado }: { estado: Esquemas['Estado'] }) => (
  <span className={`tag ${COLOR[estado] ?? 'info'}`}>{ESTADOS[estado]}</span>
)

/** El servidor decide el color; aquí solo se cuentan los días. Las cerradas no tienen semáforo. */
export function Semaforo({ semaforo, fecha_requerida }: Pick<Esquemas['SolicitudResumen'], 'semaforo' | 'fecha_requerida'>) {
  if (!semaforo || !fecha_requerida) return null
  const hoy = new Date().toLocaleDateString('sv')
  const dias = Math.abs(Date.parse(fecha_requerida) - Date.parse(hoy)) / 864e5
  if (semaforo === 'VENCIDA') return <span className="tag bad">Vencida hace {dias} d</span>
  if (semaforo === 'POR_VENCER') return <span className="tag warn">Por vencer: {dias} d</span>
  return <span className="tag ok">A tiempo: {dias} d</span>
}
