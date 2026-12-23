import type { FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { useIngresar, useSesion } from '../api/sesion'
import { Cargando } from '../components/Estado'

export function Ingreso() {
  const sesion = useSesion()
  const ingresar = useIngresar()
  if (sesion.isPending) return <Cargando />
  if (sesion.data) return <Navigate to="/" replace />

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    ingresar.mutate({ correo: String(fd.get('correo')), clave: String(fd.get('clave')) })
  }

  return (
    <main className="login">
      <form className="card" onSubmit={enviar}>
        <div className="brand" style={{ color: 'var(--ink)', margin: 0 }}>
          Frío<b>Andino</b>
        </div>
        <h1 className="mut">Control de Solicitudes de Diseño</h1>
        <label className="field">
          Correo
          <input name="correo" type="email" autoComplete="username" required />
        </label>
        <label className="field">
          Clave
          <input name="clave" type="password" autoComplete="current-password" required />
        </label>
        {ingresar.isError && (
          <p className="error" role="alert">
            {ingresar.error.message}
          </p>
        )}
        <button className="btn pri" disabled={ingresar.isPending}>
          {ingresar.isPending ? 'Ingresando…' : 'Ingresar'}
        </button>
      </form>
    </main>
  )
}
