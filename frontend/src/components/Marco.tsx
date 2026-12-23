import { useEffect, useState, type ReactNode } from 'react'
import { Navigate, NavLink, Outlet, useOutletContext } from 'react-router'
import { useSesion } from '../api/sesion'
import { Cargando, Fallo } from './Estado'

const enlace = ({ isActive }: { isActive: boolean }) => (isActive ? 'on' : '')

/** Exige sesión y muestra el menú que corresponde al rol. `pie` se muestra bajo el menú. */
export function Marco({ pie }: { pie?: ReactNode }) {
  const sesion = useSesion()
  const [aviso, setAviso] = useState('')
  useEffect(() => {
    if (!aviso) return
    const espera = setTimeout(() => setAviso(''), 4000)
    return () => clearTimeout(espera)
  }, [aviso])
  if (sesion.isPending) return <Cargando />
  if (sesion.isError) return <Fallo error={sesion.error} reintentar={sesion.refetch} />
  return (
    <div className="app">
      <aside>
        <p className="brand">
          Frío<b>Andino</b>
        </p>
        <nav aria-label="Principal">
          <NavLink to="/" end className={enlace}>
            Solicitudes de Diseño
          </NavLink>
          {sesion.data.rol === 'EJECUTIVO' && (
            <NavLink to="/solicitudes/nueva" className={enlace}>
              Nueva solicitud
            </NavLink>
          )}
        </nav>
        {pie}
      </aside>
      <main>
        <Outlet context={setAviso} />
      </main>
      <div id="toast" role="status">
        {aviso}
      </div>
    </div>
  )
}

/** Devuelve la función que muestra un aviso breve; sigue visible al cambiar de pantalla. */
export const useAviso = () => useOutletContext<(texto: string) => void>()

/** Rutas de registro y edición: solo EJECUTIVO. El servidor también lo valida. */
export function SoloEjecutivo() {
  const { data } = useSesion()
  const aviso = useAviso()
  return data?.rol === 'EJECUTIVO' ? <Outlet context={aviso} /> : <Navigate to="/" replace />
}
