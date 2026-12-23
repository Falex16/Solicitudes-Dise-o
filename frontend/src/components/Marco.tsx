import { Navigate, NavLink, Outlet } from 'react-router-dom'
import type { Esquemas } from '../api/cliente'
import { useSalir, useSesion } from '../api/sesion'
import { Cargando, Fallo } from './Estado'

const ROLES: Record<Esquemas['Rol'], string> = {
  EJECUTIVO: 'Ejecutivo Comercial',
  INGENIERO: 'Ingeniero de Diseño',
  GERENCIA: 'Gerencia',
}

const enlace = ({ isActive }: { isActive: boolean }) => (isActive ? 'on' : '')

/** Exige sesión y muestra el menú que corresponde al rol. */
export function Marco() {
  const sesion = useSesion()
  const salir = useSalir()
  if (sesion.isPending) return <Cargando />
  if (sesion.isError) return <Fallo error={sesion.error} reintentar={sesion.refetch} />
  if (!sesion.data) return <Navigate to="/ingreso" replace />
  const { nombre, rol } = sesion.data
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
          {rol === 'EJECUTIVO' && (
            <NavLink to="/solicitudes/nueva" className={enlace}>
              Nueva solicitud
            </NavLink>
          )}
        </nav>
        <p className="sesion small">
          <strong>{nombre}</strong>
          {ROLES[rol]}
        </p>
        <button className="salir" onClick={() => salir.mutate()} disabled={salir.isPending}>
          Cerrar sesión
        </button>
        {salir.isError && (
          <p className="error small" role="alert">
            {salir.error.message}
          </p>
        )}
      </aside>
      <main>
        <Outlet />
      </main>
    </div>
  )
}

/** Rutas de registro y edición: solo EJECUTIVO. El servidor también lo valida. */
export function SoloEjecutivo() {
  const { data } = useSesion()
  return data?.rol === 'EJECUTIVO' ? <Outlet /> : <Navigate to="/" replace />
}
