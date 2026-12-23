import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ErrorApi, type Esquemas } from '../api/cliente'
import { refrescar } from '../api/solicitudes'
import { useErrores, type Errores } from './formulario'
import { confirmarSalida, descartarCambios, useAvisoSalida } from './salida'

/** `secundario` es el segundo botón, por ejemplo "Guardar sin enviar". */
export type Modo = 'principal' | 'secundario'

/** Formulario de una acción, en una ventana sobre el detalle. */
export function Dialogo(p: {
  titulo: string
  /** Lo que el usuario puede cambiar; sirve para avisar si cierra sin guardar. */
  valores: unknown
  /** Por defecto, "Confirmar". */
  botones?: [principal: string, secundario?: string]
  validar: (modo: Modo) => Errores
  /** Pregunta final antes de enviar, si hace falta. */
  confirmar?: (modo: Modo) => string | undefined
  ejecutar: (modo: Modo) => Promise<Esquemas['Solicitud']>
  alTerminar: (s: Esquemas['Solicitud'], modo: Modo) => void
  cerrar: () => void
  children: (c: Pick<ReturnType<typeof useErrores>, 'errores' | 'marcar'>) => ReactNode
}) {
  const id = useId()
  const [principal, secundario] = p.botones ?? ['Confirmar']
  const ventana = useRef<HTMLDialogElement>(null)
  const qc = useQueryClient()
  const { formulario, errores, porRevisar, mostrar, marcar } = useErrores()
  const actual = JSON.stringify(p.valores)
  const [inicial] = useState(actual)
  useAvisoSalida(actual !== inicial)

  useLayoutEffect(() => {
    const v = ventana.current!
    v.showModal()
    return () => v.close() // devuelve el foco al botón que la abrió
  }, [])

  const envio = useMutation({
    mutationFn: p.ejecutar,
    onSuccess: (s, modo) => {
      descartarCambios()
      qc.setQueryData(['solicitud', s.id], s)
      p.alTerminar(s, modo)
    },
    onError: (e) => mostrar(e instanceof ErrorApi ? e.campos : {}),
    onSettled: () => refrescar(qc),
  })

  function enviar(modo: Modo) {
    if (envio.isPending) return
    const e = p.validar(modo)
    mostrar(e)
    envio.reset()
    if (Object.keys(e).length) return
    const pregunta = p.confirmar?.(modo)
    if (!pregunta || confirm(pregunta)) envio.mutate(modo)
  }
  const salir = () => {
    if (!envio.isPending && confirmarSalida()) p.cerrar()
  }

  return (
    <dialog
      ref={ventana}
      aria-labelledby={id}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        e.preventDefault() // sin esto, un segundo Escape cierra la ventana sin avisar
        salir()
      }}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return // el selector de archivos también emite "cancel"
        e.preventDefault()
        salir()
      }}
    >
      <form
        ref={formulario}
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          enviar('principal')
        }}
      >
        <h2 id={id}>{p.titulo}</h2>
        <div className="campos">
          {p.children({ errores, marcar })}
          {(envio.isError || porRevisar) && (
            <p className="error" role="alert">
              {envio.error?.message ?? 'Revisa los datos marcados.'}
            </p>
          )}
          <div className="botones">
            <button className="btn pri" disabled={envio.isPending}>
              {envio.isPending ? 'Guardando…' : principal}
            </button>
            {secundario && (
              <button type="button" className="btn" disabled={envio.isPending} onClick={() => enviar('secundario')}>
                {secundario}
              </button>
            )}
            <button type="button" className="btn" disabled={envio.isPending} onClick={salir}>
              Cancelar
            </button>
          </div>
        </div>
      </form>
    </dialog>
  )
}
