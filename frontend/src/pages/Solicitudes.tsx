import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import type { Esquemas } from '../api/cliente'
import { useSesion } from '../api/sesion'
import { useSolicitudes, type Filtros } from '../api/solicitudes'
import { Cargando, Fallo, Titulo } from '../components/Estado'
import { EtiquetaEstado, Semaforo } from '../components/Etiquetas'
import { ESTADOS, GRUPOS, PRIORIDADES, TIPOS, type Grupo } from '../etiquetas'

type Resumen = Esquemas['SolicitudResumen']

const ESPERAN: Record<Esquemas['Rol'], Esquemas['Estado'][]> = {
  EJECUTIVO: ['OBSERVADO', 'ATENDIDO'],
  INGENIERO: ['OPORTUNIDAD', 'TRABAJANDO'],
  GERENCIA: [],
}

/** Un borrador se abre para seguir completándolo. */
const enlace = (s: Resumen) => `/solicitudes/${s.id}${s.estado === 'BORRADOR' ? '/editar' : ''}`

const nombresTipos = (s: Resumen) => (s.tipos_oportunidad ?? []).map((t) => TIPOS[t])

// Estado y prioridad se ordenan por su posición, no alfabéticamente. Lo vacío va al final.
const posicion = (o: object, clave?: string) => (clave ? String(Object.keys(o).indexOf(clave)) : undefined)
const COLUMNAS: Record<string, { titulo: string; valor: (s: Resumen) => string | null | undefined }> = {
  codigo: { titulo: 'Código', valor: (s) => s.codigo },
  cliente: { titulo: 'Cliente', valor: (s) => s.cliente_nombre },
  proyecto: { titulo: 'Proyecto', valor: (s) => s.proyecto },
  tipo: { titulo: 'Tipo', valor: (s) => nombresTipos(s).join(', ') },
  estado: { titulo: 'Estado', valor: (s) => posicion(ESTADOS, s.estado) },
  prioridad: { titulo: 'Prioridad', valor: (s) => posicion(PRIORIDADES, s.prioridad) },
  fecha: { titulo: 'Fecha requerida', valor: (s) => s.fecha_requerida },
  ingeniero: { titulo: 'Ingeniero', valor: (s) => s.ingeniero?.nombre },
}

function ordenar(solicitudes: Resumen[], columna: string, descendente: boolean) {
  const { valor } = COLUMNAS[columna]
  return [...solicitudes].sort((a, b) => {
    const x = valor(a), y = valor(b)
    if (!x || !y) return Number(!x) - Number(!y)
    return x.localeCompare(y, 'es') * (descendente ? -1 : 1)
  })
}

export function Solicitudes() {
  const rol = useSesion().data!.rol
  // Los filtros viven en la URL: se conservan al volver del detalle y al recargar.
  const [params, setParams] = useSearchParams()
  function cambiar(cambios: Record<string, string>) {
    const nuevos = new URLSearchParams(params)
    for (const [k, v] of Object.entries(cambios)) {
      if (v) nuevos.set(k, v)
      else nuevos.delete(k)
    }
    setParams(nuevos, { replace: true })
  }

  const enLista = params.get('vista') === 'lista'
  const ver = params.get('ver')
  const grupo: Grupo = ver === 'cerradas' || (ver === 'borradores' && rol === 'EJECUTIVO') ? ver : 'abiertas'
  const tipo = params.get('tipo') ?? ''
  const todas = params.get('alcance') === 'TODAS'
  const orden = params.get('orden') ?? ''
  const columna = orden in COLUMNAS ? orden : 'fecha'
  const descendente = params.get('sentido') === 'desc'

  const consulta = useSolicitudes({
    grupo,
    q: params.get('q') || undefined,
    tipo: tipo in TIPOS ? (tipo as Filtros['tipo']) : undefined,
    alcance: todas ? 'TODAS' : undefined,
  })
  const filas = consulta.data && ordenar(consulta.data, columna, descendente)

  return (
    <>
      <header>
        <Titulo>Solicitudes de Diseño</Titulo>
        <div className="seg" role="group" aria-label="Vista">
          <button aria-pressed={!enLista} onClick={() => cambiar({ vista: '' })}>
            Tablero
          </button>
          <button aria-pressed={enLista} onClick={() => cambiar({ vista: 'lista' })}>
            Lista
          </button>
        </div>
        {rol === 'EJECUTIVO' && (
          <Link className="btn pri" to="/solicitudes/nueva">
            + Nueva solicitud
          </Link>
        )}
      </header>
      <Resumenes rol={rol} />
      <div className="filters" role="search">
        <Buscador valor={params.get('q') ?? ''} alBuscar={(q) => cambiar({ q })} />
        <select aria-label="Tipo de oportunidad" value={tipo} onChange={(e) => cambiar({ tipo: e.target.value })}>
          <option value="">Todos los tipos</option>
          {Object.entries(TIPOS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        {rol !== 'GERENCIA' && (
          <select
            aria-label="Responsable"
            value={todas ? 'TODAS' : ''}
            onChange={(e) => cambiar({ alcance: e.target.value })}
          >
            <option value="">Mis solicitudes</option>
            <option value="TODAS">Todas</option>
          </select>
        )}
        <label className="btn">
          <input
            type="checkbox"
            checked={grupo === 'cerradas'}
            onChange={(e) => cambiar({ ver: e.target.checked ? 'cerradas' : '' })}
          />{' '}
          Ver cerradas
        </label>
        {rol === 'EJECUTIVO' && (
          <label className="btn">
            <input
              type="checkbox"
              checked={grupo === 'borradores'}
              onChange={(e) => cambiar({ ver: e.target.checked ? 'borradores' : '' })}
            />{' '}
            Mis borradores
          </label>
        )}
      </div>
      {consulta.isPending ? (
        <Cargando />
      ) : consulta.isError ? (
        <Fallo error={consulta.error} reintentar={consulta.refetch} />
      ) : (
        <div aria-busy={consulta.isPlaceholderData}>
          <p className="oculto" role="status">
            {filas!.length} solicitudes
          </p>
          {enLista ? (
            <Lista
              filas={filas!}
              columna={columna}
              descendente={descendente}
              alOrdenar={(c) => cambiar({ orden: c, sentido: c === columna && !descendente ? 'desc' : '' })}
            />
          ) : (
            <Tablero filas={filas!} grupo={grupo} />
          )}
        </div>
      )}
    </>
  )
}

/** Pendientes del usuario y vencidas, sin que influyan los filtros. */
function Resumenes({ rol }: { rol: Esquemas['Rol'] }) {
  const { data } = useSolicitudes({ grupo: 'abiertas' })
  if (!data) return <p className="mut">&nbsp;</p>
  const pendientes = data.filter((s) => ESPERAN[rol].includes(s.estado)).length
  const vencidas = data.filter((s) => s.semaforo === 'VENCIDA').length
  return (
    <p className="mut">
      {rol === 'GERENCIA' ? (
        'Vista de consulta.'
      ) : (
        <>
          Tienes <b>{pendientes}</b> {pendientes === 1 ? 'solicitud' : 'solicitudes'} esperando una acción tuya.
        </>
      )}{' '}
      {vencidas > 0 && (
        <span className="tag bad">
          {vencidas} {vencidas === 1 ? 'vencida' : 'vencidas'}
        </span>
      )}
    </p>
  )
}

/** Consulta al dejar de escribir y se actualiza si la búsqueda cambia desde fuera (atrás, menú). */
function Buscador({ valor, alBuscar }: { valor: string; alBuscar: (q: string) => void }) {
  const [texto, setTexto] = useState(valor)
  const enviado = useRef(valor)
  useEffect(() => {
    if (valor === enviado.current) return
    enviado.current = valor
    setTexto(valor)
  }, [valor])
  // Sin dependencias a propósito: cada render reprograma el envío con los filtros vigentes.
  useEffect(() => {
    if (texto === enviado.current) return
    const espera = setTimeout(() => {
      enviado.current = texto
      alBuscar(texto)
    }, 300)
    return () => clearTimeout(espera)
  })
  return (
    <input
      type="search"
      aria-label="Buscar"
      placeholder="Buscar código, cliente o proyecto"
      size={34}
      value={texto}
      onChange={(e) => setTexto(e.target.value)}
    />
  )
}

function Tablero({ filas, grupo }: { filas: Resumen[]; grupo: Grupo }) {
  return (
    <div className="board">
      {GRUPOS[grupo].map((estado) => {
        const propias = filas.filter((s) => s.estado === estado)
        return (
          <section className="col" key={estado} aria-label={ESTADOS[estado]}>
            <h2>
              <span>{ESTADOS[estado]}</span>
              <span>{propias.length}</span>
            </h2>
            {propias.map((s) => (
              <Link className="tile" key={s.id} to={enlace(s)} draggable={false}>
                <span className="small mut">{s.codigo ?? 'Sin código'}</span>
                <strong>{s.proyecto ?? 'Sin nombre'}</strong>
                <span className="small">{s.cliente_nombre}</span>
                <br />
                {nombresTipos(s).map((t) => (
                  <span className="tag" key={t}>
                    {t}
                  </span>
                ))}
                {s.prioridad && <span className="tag">{PRIORIDADES[s.prioridad]}</span>}
                <Semaforo {...s} />
                <div className="small mut">{s.ingeniero?.nombre}</div>
              </Link>
            ))}
            {!propias.length && <p className="empty">Sin solicitudes</p>}
          </section>
        )
      })}
    </div>
  )
}

function Lista(p: { filas: Resumen[]; columna: string; descendente: boolean; alOrdenar: (columna: string) => void }) {
  if (!p.filas.length) return <div className="card empty">No hay solicitudes con esos filtros.</div>
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {Object.entries(COLUMNAS).map(([clave, { titulo }]) => {
              const activa = clave === p.columna
              return (
                <th key={clave} aria-sort={activa ? (p.descendente ? 'descending' : 'ascending') : undefined}>
                  <button onClick={() => p.alOrdenar(clave)}>
                    {titulo}
                    {activa && <span aria-hidden="true">{p.descendente ? ' ↑' : ' ↓'}</span>}
                  </button>
                </th>
              )
            })}
            <th>
              <span className="oculto">Abrir</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {p.filas.map((s) => (
            <tr key={s.id}>
              <td>{s.codigo ?? 'Sin código'}</td>
              <td>{s.cliente_nombre}</td>
              <td>{s.proyecto ?? 'Sin nombre'}</td>
              <td>{nombresTipos(s).join(', ')}</td>
              <td>
                <EtiquetaEstado estado={s.estado} />
              </td>
              <td>{s.prioridad && PRIORIDADES[s.prioridad]}</td>
              <td>
                {s.fecha_requerida} <Semaforo {...s} />
              </td>
              <td>{s.ingeniero?.nombre}</td>
              <td>
                <Link className="btn" to={enlace(s)} aria-label={`Ver ${s.codigo ?? s.proyecto ?? 'borrador'}`}>
                  Ver
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
