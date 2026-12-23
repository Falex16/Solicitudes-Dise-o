import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ErrorApi, type Esquemas } from '../api/cliente'
import {
  DOCUMENTO, ejecutarAccion, eliminarBorrador, eliminarDocumento, guardarSolicitud, refrescar, useCliente, useIngenieros, useMarcas,
  useSectores, useSolicitud, type SolicitudNueva,
} from '../api/solicitudes'
import { Campo, Casillas } from '../components/Campo'
import { Cargando, Fallo } from '../components/Estado'
import { useAviso } from '../components/Marco'
import { descartarCambios, useAvisoSalida } from '../components/salida'
import { hoy, PRIORIDADES, TIPOS, TIPOS_PROYECTO } from '../etiquetas'

type Solicitud = Esquemas['Solicitud']
type DatoCliente = 'nombre' | 'sector' | 'correo' | 'telefono'
const DATOS_CLIENTE: DatoCliente[] = ['nombre', 'sector', 'correo', 'telefono']
type Errores = Record<string, string>
/** borrador y registrar: antes de tener código. guardar y reenviar: después. */
type Modo = 'borrador' | 'registrar' | 'guardar' | 'reenviar'

const EXTENSIONES = ['.pdf', '.png', '.jpg', '.jpeg', '.webp', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx']
const MAX_ARCHIVO = 10 * 1024 * 1024
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const TELEFONO = /^\+?([ ()-]*\d){6,15}[ ()-]*$/
const OBLIGATORIO = 'Este dato es obligatorio.'

export const Registro = () => <Preparar />

export function Edicion() {
  const id = Number(useParams().id)
  const consulta = useSolicitud(id)
  if (consulta.isPending) return <Cargando />
  if (consulta.isError) return <Fallo error={consulta.error} reintentar={consulta.refetch} />
  if (!consulta.data.acciones_permitidas?.includes('EDITAR'))
    return (
      <div className="card empty" role="alert">
        <p>No puedes editar esta solicitud: no es tuya o su estado ya no lo permite.</p>
        <Link className="btn" to={`/solicitudes/${id}`}>
          Ver la solicitud
        </Link>
      </div>
    )
  return <Preparar key={id} solicitud={consulta.data} />
}

function Preparar({ solicitud }: { solicitud?: Solicitud }) {
  const ingenieros = useIngenieros()
  const marcas = useMarcas()
  const sectores = useSectores()
  const catalogos = [ingenieros, marcas, sectores]
  const fallida = catalogos.find((c) => c.isError)
  if (fallida) return <Fallo error={fallida.error!} reintentar={() => catalogos.forEach((c) => c.refetch())} />
  if (!ingenieros.data || !marcas.data || !sectores.data) return <Cargando />
  return <Formulario solicitud={solicitud} ingenieros={ingenieros.data} marcas={marcas.data} sectores={sectores.data} />
}

const inicial = (s?: Solicitud) => ({
  numero: s?.cliente?.numero_documento ?? '',
  proyecto: s?.proyecto ?? '',
  asunto: s?.asunto ?? '',
  descripcion: s?.descripcion ?? '',
  observaciones: s?.observaciones ?? '',
  tipo_proyecto: s?.tipo_proyecto ?? '',
  tipos: s?.tipos_oportunidad ?? [],
  marcas: s?.marcas ?? [],
  ingeniero: s?.ingeniero ? String(s.ingeniero.id) : '',
  fecha: s?.fecha_requerida ?? '',
  prioridad: s ? (s.prioridad ?? '') : 'MEDIA',
  motivo: '',
})
type Valores = ReturnType<typeof inicial>

/** Resumen de lo escrito, para saber si hay cambios sin guardar. */
const huella = (v: Valores, cliente: object, descartar: boolean, nuevos: File[], quitados: number[]) =>
  JSON.stringify([v, cliente, descartar, nuevos.map((a) => a.name), quitados])

function Formulario(p: { solicitud?: Solicitud; ingenieros: Esquemas['Usuario'][]; marcas: Esquemas['Marca'][]; sectores: string[] }) {
  const { solicitud } = p
  const estado = solicitud?.estado
  const sinRegistrar = !estado || estado === 'BORRADOR'
  const navegar = useNavigate()
  const avisar = useAviso()
  const qc = useQueryClient()
  const formulario = useRef<HTMLFormElement>(null)

  const [v, setV] = useState(() => inicial(solicitud))
  // Lo que el usuario escribió sobre el cliente; lo demás se completa con la búsqueda.
  const [datosCliente, setDatosCliente] = useState<Partial<Record<DatoCliente, string>>>({})
  const [descartar, setDescartar] = useState(false)
  const [nuevos, setNuevos] = useState<File[]>([])
  const [quitados, setQuitados] = useState<number[]>([])
  const [errores, setErrores] = useState<Errores>({})
  const actual = huella(v, datosCliente, descartar, nuevos, quitados)
  const [guardado, setGuardado] = useState(actual)
  useAvisoSalida(actual !== guardado)

  const busqueda = useCliente(v.numero)
  const cliente = busqueda.data
  const delErp = cliente?.origen === 'ERP'
  /** Lo que ya tiene el ERP no se edita; lo que le falta se puede completar. */
  const fijo = (k: DatoCliente) => delErp && !!cliente[k]
  const datoCliente = (k: DatoCliente) => (fijo(k) ? undefined : datosCliente[k]) ?? cliente?.[k] ?? ''
  const marcasDe = (tipos: Valores['tipos']) => p.marcas.filter((m) => m.tipos_oportunidad.some((t) => tipos.includes(t))).map((m) => m.nombre)
  // HU1 CA3: con un solo ingeniero activo, ya viene elegido.
  const ingeniero = v.ingeniero || (p.ingenieros.length === 1 ? String(p.ingenieros[0].id) : '')
  const adjuntos = (solicitud?.documentos ?? []).filter((d) => d.origen === 'COMERCIAL' && !quitados.includes(d.id!))

  const limpiar = (clave: string) => setErrores((e) => Object.fromEntries(Object.entries(e).filter(([k]) => k !== clave)))
  function poner(cambio: Partial<Valores>, clave: string) {
    setV((previo) => ({ ...previo, ...cambio }))
    limpiar(clave)
  }

  useEffect(() => {
    if (Object.keys(errores).length) formulario.current?.querySelector<HTMLElement>('[aria-invalid]')?.focus()
    // Solo al validar: al corregir un campo no se mueve el foco.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [errores.intento])

  function validar(modo: Modo) {
    const e: Errores = {}
    if (!DOCUMENTO.test(v.numero)) e.cliente_numero_documento = 'Ingresa un DNI (8 dígitos) o un RUC (11 dígitos).'
    else if (busqueda.isPending || busqueda.isError) e.cliente_numero_documento = 'Todavía no se pudo comprobar el cliente.'
    else if (!datoCliente('nombre').trim()) e.cliente_nombre = 'Es un cliente nuevo: ingresa su nombre.'
    const correo = datoCliente('correo').trim()
    const telefono = datoCliente('telefono').trim()
    if (correo && !fijo('correo') && !CORREO.test(correo)) e.cliente_correo = 'Ingresa un correo válido.'
    if (telefono && !fijo('telefono') && !TELEFONO.test(telefono)) e.cliente_telefono = 'Ingresa un teléfono válido, de 6 a 15 dígitos.'
    if (modo === 'borrador') return e
    const obligatorios = descartar
      ? { proyecto: v.proyecto, descripcion: v.descripcion, motivo_descarte: v.motivo }
      : { proyecto: v.proyecto, tipo_proyecto: v.tipo_proyecto, asunto: v.asunto, descripcion: v.descripcion, ingeniero_id: ingeniero, fecha_requerida: v.fecha, prioridad: v.prioridad }
    for (const [k, valor] of Object.entries(obligatorios)) if (!valor.trim()) e[k] = OBLIGATORIO
    if (!descartar) {
      for (const k of DATOS_CLIENTE) if (!datoCliente(k).trim()) e[`cliente_${k}`] ??= OBLIGATORIO
      if (!v.tipos.length) e.tipos_oportunidad = OBLIGATORIO
      if (!v.marcas.length) e.marcas = OBLIGATORIO
      if (v.fecha && v.fecha < hoy() && (sinRegistrar || v.fecha !== solicitud?.fecha_requerida)) e.fecha_requerida = 'La fecha no puede ser anterior a hoy.'
      if (!adjuntos.length && !nuevos.length) e.archivos = 'Adjunta al menos un archivo.'
    }
    return e
  }

  function cuerpo(modo: Modo): SolicitudNueva {
    return {
      borrador: modo === 'borrador',
      cliente_numero_documento: v.numero,
      ...Object.fromEntries(DATOS_CLIENTE.filter((k) => !fijo(k)).map((k) => [`cliente_${k}`, datoCliente(k)])),
      proyecto: v.proyecto,
      descripcion: v.descripcion,
      observaciones: v.observaciones,
      tipo_proyecto: (v.tipo_proyecto || undefined) as SolicitudNueva['tipo_proyecto'],
      tipos_oportunidad: v.tipos,
      marcas: v.marcas,
      // Al descartar no se piden ni se envían los demás datos.
      ...(descartar
        ? { evaluacion: 'DESCARTAR', motivo_descarte: v.motivo }
        : {
            asunto: v.asunto,
            ingeniero_id: ingeniero ? Number(ingeniero) : undefined,
            fecha_requerida: v.fecha,
            prioridad: (v.prioridad || undefined) as SolicitudNueva['prioridad'],
            archivos: nuevos,
          }),
    }
  }

  const guardar = useMutation({
    mutationFn: async (modo: Modo) => {
      const quitar = async () => {
        for (const id of quitados) await eliminarDocumento(id)
        setQuitados([])
      }
      // En un borrador se quita antes, porque al registrarlo podría quedar cerrado. En una
      // registrada se quita después: el servidor no permite dejarla sin archivos.
      if (sinRegistrar) await quitar()
      let guardada = await guardarSolicitud(cuerpo(modo), solicitud?.id)
      // Ya están en el servidor: un reintento no debe duplicarlos.
      setNuevos((n) => n.filter((a) => !nuevos.includes(a)))
      if (!sinRegistrar) await quitar()
      if (modo === 'reenviar') guardada = await ejecutarAccion(guardada.id, { accion: 'REENVIAR' })
      return guardada
    },
    onSuccess: (guardada, modo) => {
      if (modo === 'borrador') {
        avisar('Borrador guardado.')
        if (solicitud) return
      }
      descartarCambios()
      if (modo === 'borrador') return navegar(`/solicitudes/${guardada.id}/editar`, { replace: true })
      avisar({ registrar: `${guardada.codigo} registrada.`, guardar: 'Cambios guardados.', reenviar: `${guardada.codigo} reenviada a Ingeniería.` }[modo])
      navegar(`/solicitudes/${guardada.id}`, { replace: true })
    },
    onError: (e) => mostrar(e instanceof ErrorApi ? e.campos : {}),
    onSettled: () => refrescar(qc),
  })

  const eliminar = useMutation({
    mutationFn: () => eliminarBorrador(solicitud!.id),
    onSuccess: () => {
      descartarCambios()
      avisar('Borrador eliminado.')
      navegar('/?ver=borradores', { replace: true })
      return qc.invalidateQueries({ queryKey: ['solicitudes'] })
    },
  })
  const ocupado = guardar.isPending || eliminar.isPending

  /** `intento` cambia en cada validación para llevar el foco al primer error. */
  const mostrar = (e: Errores) => setErrores(Object.keys(e).length ? { ...e, intento: String(Date.now()) } : {})

  function enviar(modo: Modo) {
    if (ocupado) return
    const e = validar(modo)
    mostrar(e)
    guardar.reset()
    if (Object.keys(e).length) return
    const enviado = huella(v, datosCliente, descartar, [], [])
    guardar.mutate(modo, { onSuccess: () => setGuardado(enviado) })
  }
  const principal: Modo = sinRegistrar ? 'registrar' : estado === 'OBSERVADO' ? 'reenviar' : 'guardar'
  const TEXTO: Record<Modo, string> = {
    borrador: 'Guardar borrador',
    registrar: descartar ? 'Registrar como descarte' : 'Registrar solicitud',
    guardar: 'Guardar cambios',
    reenviar: 'Guardar y reenviar',
  }

  function elegirArchivos(lista: FileList | null) {
    const archivos = [...(lista ?? [])]
    const malos = archivos.flatMap((a) =>
      !EXTENSIONES.some((x) => a.name.toLowerCase().endsWith(x)) ? `${a.name}: solo se aceptan PDF, imágenes y archivos de Office.`
      : a.size > MAX_ARCHIVO ? `${a.name}: pesa más de 10 MB.`
      : [])
    limpiar('archivos')
    if (malos.length) setErrores((e) => ({ ...e, archivos: malos.join(' ') }))
    setNuevos((n) => [...n, ...archivos.filter((a) => !malos.some((m) => m.startsWith(`${a.name}:`)))])
  }

  const ayudaCliente = !DOCUMENTO.test(v.numero) ? 'Se buscará en el ERP (simulado).'
    : busqueda.isPending ? 'Buscando…'
    : busqueda.isError ? 'No se pudo buscar el cliente.'
    : delErp ? (DATOS_CLIENTE.every(fijo) ? 'Encontrado en el ERP.' : 'Encontrado en el ERP. Completa los datos que le faltan.')
    : cliente ? 'Cliente ya registrado: puedes corregir sus datos.'
    : 'No existe en el ERP: se registrará como cliente nuevo.'
  function ponerCliente(k: DatoCliente, valor: string) {
    setDatosCliente((d) => ({ ...d, [k]: valor }))
    limpiar(`cliente_${k}`)
  }
  const campoCliente = (k: DatoCliente, titulo: string, tipo = 'text') => (
    <Campo titulo={titulo} opcional={descartar && k !== 'nombre'} error={errores[`cliente_${k}`]}>
      {(a) => (
        <input
          {...a}
          type={tipo}
          readOnly={fijo(k)}
          value={datoCliente(k)}
          onChange={(e) => ponerCliente(k, e.target.value)}
        />
      )}
    </Campo>
  )

  const titulo = !estado ? 'Nueva solicitud' : estado === 'BORRADOR' ? 'Editar borrador' : `${estado === 'OBSERVADO' ? 'Corregir' : 'Editar'} ${solicitud.codigo}`
  return (
    <>
      <header>
        <Link className="btn" to={!estado ? '/' : estado === 'BORRADOR' ? '/?ver=borradores' : `/solicitudes/${solicitud.id}`}>
          ← Volver
        </Link>
        <h1>{titulo}</h1>
      </header>
      {estado === 'OBSERVADO' && (
        <div className="card warn">
          <b>Observado por Ingeniería:</b> {solicitud?.motivo_observacion}
        </div>
      )}
      <form
        ref={formulario}
        className="card grid"
        noValidate
        aria-label={titulo}
        onSubmit={(e: FormEvent) => {
          e.preventDefault()
          enviar(principal)
        }}
      >
        {sinRegistrar && (
          <fieldset className="field full">
            <legend>Evaluación</legend>
            <div className="casillas">
              <label>
                <input type="radio" name="evaluacion" checked={!descartar} onChange={() => setDescartar(false)} /> Es una oportunidad
              </label>
              <label>
                <input type="radio" name="evaluacion" checked={descartar} onChange={() => setDescartar(true)} /> Descartar
              </label>
            </div>
          </fieldset>
        )}
        <Campo
          titulo="RUC o DNI del cliente"
          error={errores.cliente_numero_documento}
          ayuda={
            <>
              {ayudaCliente}{' '}
              {busqueda.isError && (
                <button type="button" className="enlace" onClick={() => busqueda.refetch()}>
                  Reintentar
                </button>
              )}
            </>
          }
        >
          {(a) => (
            <input
              {...a}
              inputMode="numeric"
              maxLength={11}
              placeholder="Prueba 20100000001"
              value={v.numero}
              onChange={(e) => {
                poner({ numero: e.target.value.trim() }, 'cliente_numero_documento')
                setDatosCliente({})
              }}
            />
          )}
        </Campo>
        {campoCliente('nombre', 'Razón social o nombre')}
        {fijo('sector') ? (
          campoCliente('sector', 'Sector')
        ) : (
          <Campo titulo="Sector" opcional={descartar} error={errores.cliente_sector}>
            {(a) => (
              <select {...a} value={datoCliente('sector')} onChange={(e) => ponerCliente('sector', e.target.value)}>
                <option value="">Elige un sector</option>
                {p.sectores.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            )}
          </Campo>
        )}
        {campoCliente('correo', 'Correo del cliente', 'email')}
        {campoCliente('telefono', 'Teléfono', 'tel')}
        <Campo titulo="Tipo de proyecto" opcional={descartar} error={errores.tipo_proyecto}>
          {(a) => (
            <select
              {...a}
              value={v.tipo_proyecto}
              onChange={(e) => poner({ tipo_proyecto: e.target.value as Valores['tipo_proyecto'] }, 'tipo_proyecto')}
            >
              <option value="">Elige un tipo</option>
              {Object.entries(TIPOS_PROYECTO).map(([k, t]) => (
                <option key={k} value={k}>
                  {t}
                </option>
              ))}
            </select>
          )}
        </Campo>
        <Campo titulo="Nombre del proyecto" ancho error={errores.proyecto}>
          {(a) => (
            <input {...a} maxLength={150} value={v.proyecto} onChange={(e) => poner({ proyecto: e.target.value }, 'proyecto')} />
          )}
        </Campo>
        <Casillas
          titulo="Tipo de oportunidad"
          opciones={TIPOS}
          opcional={descartar}
          valor={v.tipos}
          error={errores.tipos_oportunidad}
          alCambiar={(tipos) => poner({ tipos, marcas: v.marcas.filter((m) => marcasDe(tipos).includes(m)) }, 'tipos_oportunidad')}
        />
        <Casillas
          titulo="Marcas"
          opciones={Object.fromEntries(marcasDe(v.tipos).map((m) => [m, m]))}
          opcional={descartar}
          vacio="Primero elige el tipo de oportunidad."
          valor={v.marcas}
          error={errores.marcas}
          alCambiar={(marcas) => poner({ marcas }, 'marcas')}
        />
        {!descartar && (
          <>
            <Campo titulo="Ingeniero de Diseño" error={errores.ingeniero_id}>
              {(a) => (
                <select {...a} value={ingeniero} onChange={(e) => poner({ ingeniero: e.target.value }, 'ingeniero_id')}>
                  <option value="">Elige un ingeniero</option>
                  {p.ingenieros.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.nombre}
                    </option>
                  ))}
                </select>
              )}
            </Campo>
            <Campo titulo="Fecha requerida" error={errores.fecha_requerida}>
              {(a) => (
                <input {...a} type="date" min={hoy()} value={v.fecha} onChange={(e) => poner({ fecha: e.target.value }, 'fecha_requerida')} />
              )}
            </Campo>
            <Campo titulo="Prioridad" error={errores.prioridad}>
              {(a) => (
                <select
                  {...a}
                  value={v.prioridad}
                  onChange={(e) => poner({ prioridad: e.target.value as Valores['prioridad'] }, 'prioridad')}
                >
                  <option value="">Elige una prioridad</option>
                  {Object.entries(PRIORIDADES).map(([k, t]) => (
                    <option key={k} value={k}>
                      {t}
                    </option>
                  ))}
                </select>
              )}
            </Campo>
            <Campo titulo="Asunto" error={errores.asunto}>
              {(a) => <input {...a} maxLength={150} value={v.asunto} onChange={(e) => poner({ asunto: e.target.value }, 'asunto')} />}
            </Campo>
          </>
        )}
        <Campo titulo="Requerimiento" ancho error={errores.descripcion}>
          {(a) => (
            <textarea
              {...a}
              rows={4}
              maxLength={4000}
              value={v.descripcion}
              onChange={(e) => poner({ descripcion: e.target.value }, 'descripcion')}
            />
          )}
        </Campo>
        <Campo titulo="Observaciones" opcional ancho error={errores.observaciones}>
          {(a) => (
            <textarea
              {...a}
              rows={2}
              maxLength={2000}
              value={v.observaciones}
              onChange={(e) => poner({ observaciones: e.target.value }, 'observaciones')}
            />
          )}
        </Campo>
        {descartar ? (
          <Campo titulo="Motivo del descarte" ancho error={errores.motivo_descarte}>
            {(a) => (
              <textarea {...a} rows={3} value={v.motivo} onChange={(e) => poner({ motivo: e.target.value }, 'motivo_descarte')} />
            )}
          </Campo>
        ) : (
          <div className="full">
            <Campo titulo="Archivos (planos, especificaciones)" error={errores.archivos} ayuda="PDF, imágenes u Office; hasta 10 MB cada uno.">
              {(a) => (
                <span className="drop">
                  <input
                    {...a}
                    type="file"
                    multiple
                    accept={EXTENSIONES.join()}
                    onChange={(e) => {
                      elegirArchivos(e.target.files)
                      e.target.value = ''
                    }}
                  />
                </span>
              )}
            </Campo>
            <ul className="archivos" aria-label="Archivos adjuntos">
              {adjuntos.map((d) => (
                <Archivo key={d.id} nombre={d.nombre!} alQuitar={() => setQuitados((q) => [...q, d.id!])} />
              ))}
              {nuevos.map((a, i) => (
                <Archivo key={`${a.name}-${i}`} nombre={a.name} alQuitar={() => setNuevos((n) => n.filter((x) => x !== a))} />
              ))}
            </ul>
          </div>
        )}
        <div className="full">
          {(guardar.isError || eliminar.isError || Object.keys(errores).some((k) => k !== 'archivos')) && (
            <p className="error" role="alert">
              {(guardar.error ?? eliminar.error)?.message ?? 'Revisa los datos marcados.'}
            </p>
          )}
          <div className="botones">
            <button className="btn pri" disabled={ocupado}>
              {guardar.isPending ? 'Guardando…' : TEXTO[principal]}
            </button>
            {/* El contrato no guarda la evaluación en un borrador, así que un descarte solo se registra. */}
            {((sinRegistrar && !descartar) || principal === 'reenviar') && (
              <button type="button" className="btn" disabled={ocupado} onClick={() => enviar(sinRegistrar ? 'borrador' : 'guardar')}>
                {TEXTO[sinRegistrar ? 'borrador' : 'guardar']}
              </button>
            )}
            {estado === 'BORRADOR' && (
              <button
                type="button"
                className="btn danger"
                disabled={ocupado}
                onClick={() => confirm('¿Eliminar este borrador? No se puede deshacer.') && eliminar.mutate()}
              >
                Eliminar borrador
              </button>
            )}
          </div>
        </div>
      </form>
    </>
  )
}

const Archivo = ({ nombre, alQuitar }: { nombre: string; alQuitar: () => void }) => (
  <li className="file">
    <span>{nombre}</span>
    <button type="button" className="btn small" aria-label={`Quitar ${nombre}`} onClick={alQuitar}>
      Quitar
    </button>
  </li>
)
