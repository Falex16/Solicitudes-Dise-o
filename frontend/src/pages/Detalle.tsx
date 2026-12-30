import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import type { Esquemas } from '../api/cliente'
import { descargarDocumento, ejecutarAccion, refrescar, useSolicitud } from '../api/solicitudes'
import { Cargando, Fallo, NoDisponible, Titulo } from '../components/Estado'
import { EtiquetaEstado, Semaforo } from '../components/Etiquetas'
import { useAviso } from '../components/Marco'
import { dinero, ESTADOS, GRUPOS, MOTIVOS, PRIORIDADES, TIPOS, TIPOS_PROYECTO } from '../etiquetas'
import { ConMotivo, Cotizacion, Reasignar, Resultado, Seleccion } from './Acciones'

type Solicitud = Esquemas['Solicitud']
type Accion = Esquemas['AccionPermitida']

export function Detalle() {
  const id = Number(useParams().id)
  const consulta = useSolicitud(id)
  if (consulta.isPending) return <Cargando />
  if (consulta.isError)
    return (
      <NoDisponible>
        <Fallo error={consulta.error} reintentar={consulta.refetch} />
      </NoDisponible>
    )
  return <Contenido key={id} s={consulta.data} />
}

/** En orden: primero las principales (solo hay una por estado y rol). */
const BOTONES: [Accion, texto: string, clase?: string][] = [
  ['ATENDER', 'Atender', 'pri'],
  ['REGISTRAR_SELECCION', 'Registrar selección técnica', 'pri'],
  ['MODIFICAR_SELECCION', 'Modificar selección', 'pri'],
  ['COTIZAR', 'Cotizar y enviar', 'pri'],
  ['REGISTRAR_RESULTADO', 'Registrar resultado', 'pri'],
  ['OBSERVAR', 'Observar'],
  ['ELIMINAR_SELECCION', 'Eliminar selección', 'danger'],
  ['REASIGNAR', 'Reasignar ingeniero'],
  ['DESCARTAR', 'Descartar', 'danger'],
]

const fecha = (iso: string) => new Date(iso).toLocaleString('sv').slice(0, 16)

function Contenido({ s }: { s: Solicitud }) {
  const [abierta, setAbierta] = useState<Accion>()
  const avisar = useAviso()
  const navegar = useNavigate()
  const qc = useQueryClient()
  const puede = (a: Accion) => s.acciones_permitidas?.includes(a)

  // Al cambiar de estado desaparece el botón que se usó: el foco pasa al contenido en lugar de perderse.
  const anterior = useRef(s.estado)
  useEffect(() => {
    if (anterior.current !== s.estado && document.activeElement === document.body) document.querySelector('main')?.focus()
    anterior.current = s.estado
  }, [s.estado])

  function listo(aviso: string, r: Solicitud) {
    setAbierta(undefined)
    avisar(aviso)
    if (r.id !== s.id) navegar(`/solicitudes/${r.id}`)
  }
  const directa = useMutation({
    mutationFn: (accion: 'ATENDER' | 'ELIMINAR_SELECCION') => ejecutarAccion(s.id, { accion }),
    onSuccess: (r, accion) => {
      qc.setQueryData(['solicitud', r.id], r)
      avisar(accion === 'ATENDER' ? `Empezaste a atender ${r.codigo}.` : 'Selección técnica eliminada.')
    },
    onSettled: () => refrescar(qc),
  })
  function pulsar(a: Accion) {
    directa.reset()
    if (a === 'ATENDER') directa.mutate(a)
    else if (a === 'ELIMINAR_SELECCION') {
      const que = s.cotizacion ? 'la selección técnica, la cotización guardada y sus archivos' : 'la selección técnica y sus archivos'
      if (confirm(`¿Eliminar ${que}? No se puede deshacer.`)) directa.mutate(a)
    } else setAbierta(a)
  }
  const formulario = { s, listo, cerrar: () => setAbierta(undefined) }

  const datos = {
    Cliente: `${s.cliente_nombre} (${s.cliente?.numero_documento})`,
    Contacto: [s.cliente?.correo, s.cliente?.telefono].filter(Boolean).join(' · '),
    Sector: s.cliente?.sector,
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
  const c = s.cotizacion
  return (
    <>
      <header>
        <Link className="btn" to="/">
          ← Volver
        </Link>
        <Titulo>{[s.codigo ?? 'Borrador', s.proyecto].filter(Boolean).join(' · ')}</Titulo>
        <EtiquetaEstado estado={s.estado} />
        <Semaforo {...s} />
        {puede('EDITAR') && (
          <Link className={`btn${puede('REENVIAR') ? ' pri' : ''}`} to={`/solicitudes/${s.id}/editar`}>
            {puede('REENVIAR') ? 'Corregir y reenviar' : 'Editar'}
          </Link>
        )}
        {BOTONES.filter(([a]) => puede(a)).map(([a, texto, clase = '']) => (
          <button key={a} className={`btn ${clase}`} disabled={directa.isPending} onClick={() => pulsar(a)}>
            {texto}
          </button>
        ))}
      </header>
      {directa.isError && (
        <p className="error aparte" role="alert">
          {directa.error.message}
        </p>
      )}
      {s.estado !== 'BORRADOR' && <Avance s={s} />}
      {s.estado === 'OBSERVADO' && (
        <div className="card warn">
          <b>Observado por Ingeniería:</b> {s.motivo_observacion}
        </div>
      )}
      <div className="two">
        <div>
          <Tarjeta titulo="Datos de la solicitud">
            <Datos valores={datos} />
          </Tarjeta>
          <Tarjeta titulo="Archivos de Comercial">
            <Archivos s={s} origen="COMERCIAL" vacio="Sin archivos." />
          </Tarjeta>
          <Tarjeta titulo="Selección técnica">
            {s.seleccion ? (
              <>
                <Datos valores={{ Asunto: s.seleccion.asunto, Descripción: s.seleccion.descripcion }} />
                <Archivos s={s} origen="INGENIERIA" />
              </>
            ) : (
              <p className="empty">Ingeniería todavía no la registra.</p>
            )}
          </Tarjeta>
          <Tarjeta titulo="Cotización">
            {c ? (
              <>
                <Datos
                  valores={{
                    Código: c.codigo,
                    Monto: c.monto_centimos && <b>{dinero(c.monto_centimos, c.moneda)}</b>,
                    'Correo del cliente': c.correo_destino,
                    Asunto: c.asunto,
                    Mensaje: c.descripcion,
                    Envío: c.fecha_envio ? fecha(c.fecha_envio) : <span className="tag warn">Guardada, sin enviar</span>,
                  }}
                />
                <Archivos s={s} origen="COTIZACION" />
              </>
            ) : (
              <p className="empty">Aún sin cotización.</p>
            )}
          </Tarjeta>
        </div>
        <div>
          {!!s.revisiones?.length && (
            <Tarjeta titulo="Revisiones">
              {s.revisiones.map((r) => (
                <div className="file" key={r.id}>
                  <Link className="btn" to={`/solicitudes/${r.id}`} aria-current={r.id === s.id ? 'page' : undefined}>
                    {r.codigo}
                  </Link>
                  <EtiquetaEstado estado={r.estado} />
                </div>
              ))}
            </Tarjeta>
          )}
          <Tarjeta titulo="Historial">
            <ol className="time">
              {s.historial?.map((h, i) => (
                <li key={i}>
                  <b>{ESTADOS[h.estado!]}</b>
                  <div className="small mut">
                    {fecha(h.fecha_hora!)} · {h.usuario}
                  </div>
                  {h.motivo && <div className="small">{MOTIVOS[h.motivo as Esquemas['Motivo']] ?? h.motivo}</div>}
                  {h.comentario && <div className="small">{h.comentario}</div>}
                </li>
              ))}
            </ol>
            {!s.historial?.length && <p className="empty">Sin movimientos.</p>}
          </Tarjeta>
        </div>
      </div>
      {(abierta === 'OBSERVAR' || abierta === 'DESCARTAR') && <ConMotivo {...formulario} accion={abierta} />}
      {abierta === 'REASIGNAR' && <Reasignar {...formulario} />}
      {(abierta === 'REGISTRAR_SELECCION' || abierta === 'MODIFICAR_SELECCION') && <Seleccion {...formulario} />}
      {abierta === 'COTIZAR' && <Cotizacion {...formulario} />}
      {abierta === 'REGISTRAR_RESULTADO' && <Resultado {...formulario} />}
    </>
  )
}

const PASOS = ['OPORTUNIDAD', 'TRABAJANDO', 'ATENDIDO', 'ENVIADO'] as const

function Avance({ s }: { s: Solicitud }) {
  const cerrada = (GRUPOS.cerradas as string[]).includes(s.estado)
  const actual = cerrada ? PASOS.length : Math.max(0, PASOS.findIndex((p) => p === s.estado))
  // Una descartada no pasó por todo: solo se marcan los pasos que están en el historial.
  const hecho = (k: number) => k < actual && s.historial?.some((h) => h.estado === PASOS[k])
  return (
    <ol className="steps" aria-label="Avance">
      {[...PASOS.map((p) => ESTADOS[p]), 'Cierre'].map((t, k) => (
        <li key={t} className={k === actual ? 'now' : hecho(k) ? 'done' : ''} aria-current={k === actual ? 'step' : undefined}>
          {t}
          {hecho(k) && <span className="oculto"> (completado)</span>}
        </li>
      ))}
    </ol>
  )
}

const Tarjeta = ({ titulo, children }: { titulo: string; children: ReactNode }) => (
  <section className="card" aria-label={titulo}>
    <h2>{titulo}</h2>
    {children}
  </section>
)

const Datos = ({ valores }: { valores: Record<string, ReactNode> }) => (
  <dl>
    {Object.entries(valores).map(([k, valor]) =>
      valor ? (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{valor}</dd>
        </div>
      ) : null,
    )}
  </dl>
)

/** Los que el navegador sabe mostrar; el resto se descarga. */
const TIPO_VISTA: Record<string, string> = {
  pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp',
}
const tipoVista = (nombre: string) => TIPO_VISTA[nombre.split('.').pop()!.toLowerCase()]

function Archivos({ s, origen, vacio }: { s: Solicitud; origen: string; vacio?: string }) {
  const avisar = useAviso()
  const abrir = useMutation({
    mutationFn: async ({ id, nombre }: { id: number; nombre: string }) => {
      const tipo = tipoVista(nombre)
      const contenido = await descargarDocumento(id)
      const enlace = document.createElement('a')
      enlace.href = URL.createObjectURL(new Blob([contenido], { type: tipo }))
      if (tipo) enlace.target = '_blank'
      else enlace.download = nombre
      enlace.click()
      setTimeout(() => URL.revokeObjectURL(enlace.href), 60_000)
    },
    onError: (e) => avisar(e.message),
  })
  const archivos = s.documentos?.filter((d) => d.origen === origen) ?? []
  if (!archivos.length) return vacio ? <p className="empty">{vacio}</p> : null
  return (
    <div className="archivos">
      {archivos.map((d) => {
        const texto = tipoVista(d.nombre!) ? 'Vista previa' : 'Descargar'
        return (
          <div className="file" key={d.id}>
            <span>{d.nombre}</span>
            <button
              className="btn small"
              aria-label={`${texto}: ${d.nombre}`}
              disabled={abrir.isPending}
              onClick={() => abrir.mutate({ id: d.id!, nombre: d.nombre! })}
            >
              {texto}
            </button>
          </div>
        )
      })}
    </div>
  )
}
