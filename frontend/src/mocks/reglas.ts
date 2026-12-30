// Reglas de SPEC §4: quién puede hacer cada acción y desde qué estados.
import type { Esquemas } from '../api/cliente'

type Estado = Esquemas['Estado']
export type Accion = Esquemas['AccionPermitida']
type Usuario = Esquemas['Usuario']
type ConDuenos = { estado: Estado; fecha_requerida?: string; ejecutivo: Usuario; ingeniero?: Usuario }

export class ErrorHttp extends Error {
  constructor(
    readonly estado: 401 | 403 | 404 | 409 | 413 | 422,
    mensaje: string,
    readonly campos?: Record<string, string>,
  ) {
    super(mensaje)
  }
}

const ABIERTAS: Estado[] = ['OPORTUNIDAD', 'OBSERVADO', 'TRABAJANDO', 'ATENDIDO', 'ENVIADO']

const TABLA: Record<Accion, { rol: Esquemas['Rol']; desde: Estado[] }> = {
  EDITAR: { rol: 'EJECUTIVO', desde: ['BORRADOR', 'OPORTUNIDAD', 'OBSERVADO'] },
  ELIMINAR_BORRADOR: { rol: 'EJECUTIVO', desde: ['BORRADOR'] },
  ATENDER: { rol: 'INGENIERO', desde: ['OPORTUNIDAD'] },
  OBSERVAR: { rol: 'INGENIERO', desde: ['OPORTUNIDAD', 'TRABAJANDO'] },
  REENVIAR: { rol: 'EJECUTIVO', desde: ['OBSERVADO'] },
  REGISTRAR_SELECCION: { rol: 'INGENIERO', desde: ['TRABAJANDO'] },
  MODIFICAR_SELECCION: { rol: 'INGENIERO', desde: ['ATENDIDO'] },
  ELIMINAR_SELECCION: { rol: 'INGENIERO', desde: ['ATENDIDO'] },
  COTIZAR: { rol: 'EJECUTIVO', desde: ['ATENDIDO'] },
  REGISTRAR_RESULTADO: { rol: 'EJECUTIVO', desde: ['ENVIADO'] },
  DESCARTAR: { rol: 'EJECUTIVO', desde: ABIERTAS },
  REASIGNAR: { rol: 'EJECUTIVO', desde: ABIERTAS },
}

const esSuya = (s: ConDuenos, u: Usuario, rol: Esquemas['Rol']) =>
  u.rol === rol && (rol === 'EJECUTIVO' ? s.ejecutivo : s.ingeniero)?.id === u.id

/** 403 si no le corresponde; 409 si el estado no lo permite. En ese orden. */
export function autorizar(s: ConDuenos, u: Usuario, accion: Accion) {
  const { rol, desde } = TABLA[accion]
  if (!esSuya(s, u, rol)) throw new ErrorHttp(403, 'No tienes permiso para esta acción.')
  if (!desde.includes(s.estado)) throw new ErrorHttp(409, `La acción no está permitida en estado ${s.estado}.`)
}

export const accionesPermitidas = (s: ConDuenos, u: Usuario) =>
  (Object.keys(TABLA) as Accion[]).filter((a) => esSuya(s, u, TABLA[a].rol) && TABLA[a].desde.includes(s.estado))

/** Fecha local YYYY-MM-DD, a n días de hoy. */
export function dia(n = 0) {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return d.toLocaleDateString('sv')
}

export function semaforo(s: Pick<ConDuenos, 'estado' | 'fecha_requerida'>): Esquemas['Semaforo'] | undefined {
  if (!ABIERTAS.includes(s.estado) || !s.fecha_requerida) return undefined
  if (s.fecha_requerida < dia()) return 'VENCIDA'
  return s.fecha_requerida <= dia(2) ? 'POR_VENCER' : 'A_TIEMPO'
}
