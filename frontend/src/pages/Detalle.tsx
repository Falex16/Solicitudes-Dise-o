import { Link, useParams } from 'react-router'
import { useSolicitud } from '../api/solicitudes'
import { Cargando, Fallo } from '../components/Estado'
import { EtiquetaEstado, Semaforo } from '../components/Etiquetas'
import { ESTADOS, PRIORIDADES, TIPOS, TIPOS_PROYECTO } from '../etiquetas'

/** Fase 3: datos, archivos, historial y acceso a la edición. El resto llega en la fase 4. */
export function Detalle() {
  const consulta = useSolicitud(Number(useParams().id))
  if (consulta.isPending) return <Cargando />
  if (consulta.isError) return <Fallo error={consulta.error} reintentar={consulta.refetch} />
  const s = consulta.data
  const datos = {
    Cliente: `${s.cliente_nombre} (${s.cliente?.numero_documento})`,
    'Tipo de oportunidad': s.tipos_oportunidad?.map((t) => TIPOS[t]).join(', '),
    'Tipo de proyecto': s.tipo_proyecto && TIPOS_PROYECTO[s.tipo_proyecto],
    Marcas: s.marcas?.join(', '),
    Prioridad: s.prioridad && PRIORIDADES[s.prioridad],
    'Fecha requerida': s.fecha_requerida,
    Ejecutivo: s.ejecutivo?.nombre,
    Ingeniero: s.ingeniero?.nombre,
    Asunto: s.asunto,
    Requerimiento: s.descripcion,
    Observaciones: s.observaciones,
  }
  const archivos = s.documentos?.filter((d) => d.origen === 'COMERCIAL') ?? []
  return (
    <>
      <header>
        <Link className="btn" to="/">
          ← Volver
        </Link>
        <h1>{[s.codigo ?? 'Borrador', s.proyecto].filter(Boolean).join(' · ')}</h1>
        <EtiquetaEstado estado={s.estado} />
        <Semaforo {...s} />
        {s.acciones_permitidas?.includes('EDITAR') && (
          <Link className={`btn${s.estado === 'OBSERVADO' ? ' pri' : ''}`} to={`/solicitudes/${s.id}/editar`}>
            {s.estado === 'OBSERVADO' ? 'Corregir y reenviar' : 'Editar'}
          </Link>
        )}
      </header>
      {s.estado === 'OBSERVADO' && (
        <div className="card warn">
          <b>Observado por Ingeniería:</b> {s.motivo_observacion}
        </div>
      )}
      <div className="two">
        <div>
          <section className="card">
            <h2>Datos de la solicitud</h2>
            <dl>
              {Object.entries(datos).map(([k, valor]) =>
                valor ? (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{valor}</dd>
                  </div>
                ) : null,
              )}
            </dl>
          </section>
          <section className="card">
            <h2>Archivos de Comercial</h2>
            {archivos.map((d) => (
              <div className="file" key={d.id}>
                {d.nombre}
              </div>
            ))}
            {!archivos.length && <p className="empty">Sin archivos.</p>}
          </section>
        </div>
        <section className="card">
          <h2>Historial</h2>
          <ol className="time">
            {s.historial?.map((h, i) => (
              <li key={i}>
                <b>{ESTADOS[h.estado!]}</b>
                <div className="small mut">
                  {new Date(h.fecha_hora!).toLocaleString('sv').slice(0, 16)} · {h.usuario}
                </div>
                {h.motivo && <div className="small">{h.motivo}</div>}
                {h.comentario && <div className="small">{h.comentario}</div>}
              </li>
            ))}
          </ol>
        </section>
      </div>
    </>
  )
}
