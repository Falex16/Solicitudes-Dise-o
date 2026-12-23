import { useId, type ReactNode } from 'react'

interface Accesibles {
  id: string
  required: boolean
  'aria-invalid'?: true
  'aria-describedby'?: string
}

/** Etiqueta, control, ayuda y error de un campo, enlazados para lectores de pantalla. */
export function Campo(p: {
  titulo: string
  error?: string
  ayuda?: ReactNode
  opcional?: boolean
  ancho?: boolean
  children: (props: Accesibles) => ReactNode
}) {
  const id = useId()
  const notas = [p.ayuda && `${id}-ayuda`, p.error && `${id}-error`].filter(Boolean).join(' ')
  return (
    <div className={`field${p.ancho ? ' full' : ''}`}>
      <label htmlFor={id}>
        {p.titulo}
        {p.opcional && <span className="mut"> (opcional)</span>}
      </label>
      {p.children({ id, required: !p.opcional, 'aria-invalid': p.error ? true : undefined, 'aria-describedby': notas || undefined })}
      {p.ayuda && (
        <span id={`${id}-ayuda`} className="small mut" aria-live="polite">
          {p.ayuda}
        </span>
      )}
      {p.error && (
        <span id={`${id}-error`} className="small malo">
          {p.error}
        </span>
      )}
    </div>
  )
}

/** Grupo de casillas de selección múltiple. */
export function Casillas<T extends string>(p: {
  titulo: string
  opciones: Record<T, string>
  valor: T[]
  opcional?: boolean
  /** Se muestra cuando no hay opciones. */
  vacio?: string
  error?: string
  alCambiar: (valor: T[]) => void
}) {
  const id = useId()
  return (
    <fieldset className="field" aria-describedby={p.error && id}>
      <legend>
        {p.titulo}
        {p.opcional && <span className="mut"> (opcional)</span>}
      </legend>
      <div className={`casillas${p.error ? ' mal' : ''}`}>
        {!Object.keys(p.opciones).length && <span className="small mut">{p.vacio}</span>}
        {(Object.entries(p.opciones) as [T, string][]).map(([k, texto]) => (
          <label key={k}>
            <input
              type="checkbox"
              aria-invalid={p.error ? true : undefined}
              checked={p.valor.includes(k)}
              onChange={(e) => p.alCambiar(e.target.checked ? [...p.valor, k] : p.valor.filter((x) => x !== k))}
            />{' '}
            {texto}
          </label>
        ))}
      </div>
      {p.error && (
        <span id={id} className="small malo">
          {p.error}
        </span>
      )}
    </fieldset>
  )
}
