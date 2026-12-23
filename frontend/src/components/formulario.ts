import { useEffect, useRef, useState } from 'react'

export type Errores = Record<string, string>
export const OBLIGATORIO = 'Este dato es obligatorio.'
export const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Errores por campo. Al validar, el foco va al primero; al corregir un campo, su error se quita sin mover el foco. */
export function useErrores() {
  const formulario = useRef<HTMLFormElement>(null)
  const [errores, setErrores] = useState<Errores>({})
  const [intento, setIntento] = useState(0)
  useEffect(() => {
    formulario.current?.querySelector<HTMLElement>('[aria-invalid]')?.focus()
  }, [intento])
  return {
    formulario,
    errores,
    /** Hay errores tras intentar enviar; los de elegir un archivo se muestran solo en su campo. */
    porRevisar: intento > 0 && Object.keys(errores).length > 0,
    mostrar(e: Errores) {
      setErrores(e)
      setIntento((n) => n + 1)
    },
    /** Cambia el error de un campo, o lo quita si no hay mensaje. */
    marcar: (clave: string, mensaje?: string) =>
      setErrores((e) => ({ ...Object.fromEntries(Object.entries(e).filter(([k]) => k !== clave)), ...(mensaje && { [clave]: mensaje }) })),
  }
}
