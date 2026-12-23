import { useState } from 'react'
import type { Esquemas } from '../api/cliente'
import {
  ejecutarAccion, eliminarDocumento, enviarCotizacion, guardarCotizacion, guardarSeleccion, registrarResultado, useIngenieros,
} from '../api/solicitudes'
import { Adjuntos } from '../components/Adjuntos'
import { Campo } from '../components/Campo'
import { Dialogo } from '../components/Dialogo'
import { CORREO, OBLIGATORIO, type Errores } from '../components/formulario'
import { aCentimos, dinero, ESTADOS, MOTIVOS } from '../etiquetas'

type Solicitud = Esquemas['Solicitud']
interface Props {
  s: Solicitud
  cerrar: () => void
  /** Cierra y avisa; recibe la solicitud que queda a la vista. */
  listo: (aviso: string, s: Solicitud) => void
}

const faltantes = (valores: Record<string, string>): Errores =>
  Object.fromEntries(Object.entries(valores).flatMap(([k, v]) => (v.trim() ? [] : [[k, OBLIGATORIO]])))

/** Archivos ya guardados de un origen, los nuevos y los que se quitarán al guardar. */
function useAdjuntos(s: Solicitud, origen: string) {
  const [nuevos, setNuevos] = useState<File[]>([])
  const [quitados, setQuitados] = useState<number[]>([])
  const guardados = (s.documentos ?? []).filter((d) => d.origen === origen && !quitados.includes(d.id!))
  return {
    nuevos,
    setNuevos,
    guardados,
    alQuitar: (id: number) => setQuitados((q) => [...q, id]),
    hay: guardados.length + nuevos.length > 0,
    huella: [nuevos.map((a) => a.name), quitados],
    async quitar() {
      for (const id of quitados) await eliminarDocumento(id)
      setQuitados([])
    },
    /** Ya están en el servidor: un reintento no debe duplicarlos. */
    subidos: () => setNuevos((n) => n.filter((a) => !nuevos.includes(a))),
  }
}

const MOTIVO = {
  OBSERVAR: { titulo: 'Observar solicitud', campo: '¿Qué falta?', boton: 'Observar', aviso: 'devuelta a Comercial.', ayuda: undefined },
  DESCARTAR: { titulo: 'Descartar solicitud', campo: 'Motivo', boton: 'Descartar', aviso: 'descartada.', ayuda: 'La solicitud se cierra y no se puede reabrir.' },
}

export function ConMotivo({ s, cerrar, listo, accion }: Props & { accion: keyof typeof MOTIVO }) {
  const [motivo, setMotivo] = useState('')
  const t = MOTIVO[accion]
  return (
    <Dialogo
      titulo={t.titulo}
      valores={motivo}
      botones={[t.boton]}
      validar={() => faltantes({ motivo })}
      ejecutar={() => ejecutarAccion(s.id, { accion, motivo })}
      alTerminar={(r) => listo(`${r.codigo} ${t.aviso}`, r)}
      cerrar={cerrar}
    >
      {({ errores, marcar }) => (
        <Campo titulo={t.campo} ayuda={t.ayuda} error={errores.motivo}>
          {(a) => <textarea {...a} rows={3} value={motivo} onChange={(e) => (setMotivo(e.target.value), marcar('motivo'))} />}
        </Campo>
      )}
    </Dialogo>
  )
}

export function Reasignar({ s, cerrar, listo }: Props) {
  const [id, setId] = useState('')
  const ingenieros = useIngenieros()
  const otros = ingenieros.data?.filter((i) => i.id !== s.ingeniero?.id)
  return (
    <Dialogo
      titulo="Reasignar ingeniero"
      valores={id}
      botones={['Reasignar']}
      validar={() => faltantes({ ingeniero_id: id })}
      ejecutar={() => ejecutarAccion(s.id, { accion: 'REASIGNAR', ingeniero_id: Number(id) })}
      alTerminar={(r) => listo(`${r.codigo} reasignada a ${r.ingeniero?.nombre}.`, r)}
      cerrar={cerrar}
    >
      {({ errores, marcar }) => (
        <Campo
          titulo="Nuevo responsable"
          error={errores.ingeniero_id}
          ayuda={
            ingenieros.isError ? 'No se pudo cargar la lista de ingenieros. Cierra y vuelve a intentarlo.'
            : otros?.length === 0 ? 'No hay otro ingeniero activo.'
            : `Responsable actual: ${s.ingeniero?.nombre}.`
          }
        >
          {(a) => (
            <select {...a} value={id} onChange={(e) => (setId(e.target.value), marcar('ingeniero_id'))}>
              <option value="">Elige un ingeniero</option>
              {otros?.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.nombre}
                </option>
              ))}
            </select>
          )}
        </Campo>
      )}
    </Dialogo>
  )
}

export function Seleccion({ s, cerrar, listo }: Props) {
  const [v, setV] = useState({ asunto: s.seleccion?.asunto ?? '', descripcion: s.seleccion?.descripcion ?? '' })
  const [nueva] = useState(!s.seleccion)
  const { hay, huella, quitar, subidos, ...adjuntos } = useAdjuntos(s, 'INGENIERIA')
  return (
    <Dialogo
      titulo={nueva ? 'Registrar selección técnica' : 'Modificar selección técnica'}
      valores={[v, huella]}
      botones={[nueva ? 'Registrar selección' : 'Guardar cambios']}
      validar={() => ({ ...faltantes(v), ...(!hay && { archivos: 'Adjunta al menos un archivo.' }) })}
      ejecutar={async () => {
        const r = await guardarSeleccion(s.id, { ...v, archivos: adjuntos.nuevos })
        subidos()
        await quitar() // después: el servidor no permite quedarse sin archivos
        return r
      }}
      alTerminar={(r) => listo(nueva ? `${r.codigo} atendida.` : 'Selección técnica modificada.', r)}
      cerrar={cerrar}
    >
      {({ errores, marcar }) => (
        <>
          <Campo titulo="Asunto" error={errores.asunto}>
            {(a) => (
              <input {...a} maxLength={150} value={v.asunto} onChange={(e) => (setV({ ...v, asunto: e.target.value }), marcar('asunto'))} />
            )}
          </Campo>
          <Campo titulo="Descripción técnica" error={errores.descripcion}>
            {(a) => (
              <textarea
                {...a}
                rows={4}
                maxLength={4000}
                value={v.descripcion}
                onChange={(e) => (setV({ ...v, descripcion: e.target.value }), marcar('descripcion'))}
              />
            )}
          </Campo>
          <Adjuntos titulo="Archivos" error={errores.archivos} marcar={(m) => marcar('archivos', m)} {...adjuntos} />
        </>
      )}
    </Dialogo>
  )
}

export function Cotizacion({ s, cerrar, listo }: Props) {
  const c = s.cotizacion
  const [v, setV] = useState({
    correo_destino: c ? (c.correo_destino ?? '') : (s.cliente?.correo ?? ''),
    moneda: c?.moneda ?? '',
    monto_centimos: c?.monto_centimos ? (c.monto_centimos / 100).toFixed(2) : '',
    asunto: c?.asunto ?? '',
    descripcion: c?.descripcion ?? '',
  })
  const { hay, huella, quitar, subidos, ...adjuntos } = useAdjuntos(s, 'COTIZACION')
  const centimos = aCentimos(v.monto_centimos)

  function validar(enviar: boolean) {
    const e: Errores = enviar ? { ...faltantes(v), ...(!hay && { archivo: 'Adjunta la cotización.' }) } : {}
    if (v.correo_destino.trim() && !CORREO.test(v.correo_destino.trim())) e.correo_destino = 'Ingresa un correo válido.'
    if (v.monto_centimos.trim() && !centimos)
      e.monto_centimos = 'Ingresa un monto mayor que cero, sin separador de miles y con 2 decimales como máximo.'
    return e
  }
  return (
    <Dialogo
      titulo="Cotizar y enviar"
      valores={[v, huella]}
      botones={['Guardar y enviar', 'Guardar sin enviar']}
      validar={(modo) => validar(modo === 'principal')}
      confirmar={(modo) =>
        modo === 'principal' ? `¿Enviar la cotización de ${dinero(centimos!, v.moneda)} a ${v.correo_destino.trim()}? Solo se puede enviar una vez.` : undefined
      }
      ejecutar={async (modo) => {
        await quitar() // antes: el archivo nuevo reemplaza al guardado
        const r = await guardarCotizacion(s.id, {
          ...v,
          moneda: (v.moneda || undefined) as Esquemas['Moneda'] | undefined,
          monto_centimos: centimos ?? undefined,
          archivo: adjuntos.nuevos[0],
        })
        subidos()
        return modo === 'principal' ? enviarCotizacion(s.id) : r
      }}
      alTerminar={(r, modo) => listo(modo === 'principal' ? `Cotización ${r.cotizacion?.codigo} enviada (simulado).` : 'Cotización guardada sin enviar.', r)}
      cerrar={cerrar}
    >
      {({ errores, marcar }) => {
        const poner = (k: keyof typeof v, valor: string) => {
          setV({ ...v, [k]: valor })
          marcar(k)
        }
        return (
          <>
            <Campo titulo="Correo del cliente" error={errores.correo_destino}>
              {(a) => <input {...a} type="email" value={v.correo_destino} onChange={(e) => poner('correo_destino', e.target.value)} />}
            </Campo>
            <div className="grid">
              <Campo titulo="Moneda" error={errores.moneda}>
                {(a) => (
                  <select {...a} value={v.moneda} onChange={(e) => poner('moneda', e.target.value)}>
                    <option value="">Elige una moneda</option>
                    <option>PEN</option>
                    <option>USD</option>
                  </select>
                )}
              </Campo>
              <Campo titulo="Monto" error={errores.monto_centimos} ayuda={centimos ? dinero(centimos, v.moneda) : 'Ejemplo: 48500.50'}>
                {(a) => <input {...a} inputMode="decimal" value={v.monto_centimos} onChange={(e) => poner('monto_centimos', e.target.value)} />}
              </Campo>
            </div>
            <Campo titulo="Asunto" error={errores.asunto}>
              {(a) => <input {...a} maxLength={150} value={v.asunto} onChange={(e) => poner('asunto', e.target.value)} />}
            </Campo>
            <Campo titulo="Mensaje" error={errores.descripcion}>
              {(a) => (
                <textarea {...a} rows={3} maxLength={4000} value={v.descripcion} onChange={(e) => poner('descripcion', e.target.value)} />
              )}
            </Campo>
            <Adjuntos titulo="Archivo de cotización" uno error={errores.archivo} marcar={(m) => marcar('archivo', m)} {...adjuntos} />
          </>
        )
      }}
    </Dialogo>
  )
}

const RESULTADOS = ['ADJUDICADO', 'PERDIDO', 'REVISION'] as const

export function Resultado({ s, cerrar, listo }: Props) {
  const [v, setV] = useState({ resultado: '', motivo: '', comentario: '' })
  const perdido = v.resultado === 'PERDIDO'
  return (
    <Dialogo
      titulo="Resultado comercial"
      valores={v}
      botones={['Registrar resultado']}
      validar={() => faltantes({ resultado: v.resultado, ...(perdido && { motivo: v.motivo }) })}
      ejecutar={() =>
        registrarResultado(s.id, {
          resultado: v.resultado as (typeof RESULTADOS)[number],
          motivo: perdido ? (v.motivo as Esquemas['Motivo']) : undefined,
          comentario: v.comentario || undefined,
        })
      }
      alTerminar={(r) => listo(v.resultado === 'REVISION' ? `Se creó la revisión ${r.codigo}.` : `Resultado registrado: ${ESTADOS[r.estado]}.`, r)}
      cerrar={cerrar}
    >
      {({ errores, marcar }) => (
        <>
          <Campo
            titulo="Resultado"
            error={errores.resultado}
            ayuda={v.resultado === 'REVISION' ? 'Esta solicitud se cierra y se crea una nueva revisión con sus datos y archivos.' : undefined}
          >
            {(a) => (
              <select {...a} value={v.resultado} onChange={(e) => (setV({ ...v, resultado: e.target.value }), marcar('resultado'))}>
                <option value="">Elige un resultado</option>
                {RESULTADOS.map((r) => (
                  <option key={r} value={r}>
                    {ESTADOS[r]}
                  </option>
                ))}
              </select>
            )}
          </Campo>
          {perdido && (
            <Campo titulo="Motivo de la pérdida" error={errores.motivo}>
              {(a) => (
                <select {...a} value={v.motivo} onChange={(e) => (setV({ ...v, motivo: e.target.value }), marcar('motivo'))}>
                  <option value="">Elige un motivo</option>
                  {Object.entries(MOTIVOS).map(([k, t]) => (
                    <option key={k} value={k}>
                      {t}
                    </option>
                  ))}
                </select>
              )}
            </Campo>
          )}
          <Campo titulo="Comentario" opcional error={errores.comentario}>
            {(a) => (
              <textarea {...a} rows={3} maxLength={1000} value={v.comentario} onChange={(e) => setV({ ...v, comentario: e.target.value })} />
            )}
          </Campo>
        </>
      )}
    </Dialogo>
  )
}
