import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, Navigate, Outlet, useLocation, useOutletContext } from 'react-router'
import { useSesion } from '../api/sesion'
import { Cargando, Fallo } from './Estado'

/** Exige sesión y muestra el menú que corresponde al rol. `pie` se muestra bajo el menú. */
export function Marco({ pie }: { pie?: ReactNode }) {
  const sesion = useSesion()
  const [aviso, setAviso] = useState('')
  const { pathname } = useLocation()
  const contenido = useRef<HTMLElement>(null)
  const anterior = useRef(pathname)
  // Al cambiar de pantalla, el foco pasa al contenido; si no, quedaría en un enlace que ya no existe.
  useEffect(() => {
    if (anterior.current !== pathname) contenido.current?.focus()
    anterior.current = pathname
  }, [pathname])
  useEffect(() => {
    if (!aviso) return
    const espera = setTimeout(() => setAviso(''), 4000)
    return () => clearTimeout(espera)
  }, [aviso])
  if (sesion.isPending) return <Cargando />
  if (sesion.isError) return <Fallo error={sesion.error} reintentar={sesion.refetch} />
  // El detalle y la edición pertenecen a "Solicitudes de Diseño", como en el prototipo.
  const enlace = (a: string, texto: string, activo: boolean) => (
    <Link to={a} className={activo ? 'on' : ''} aria-current={!activo ? undefined : pathname === a ? 'page' : 'true'}>
      {texto}
    </Link>
  )
  return (
    <div className="app">
      <aside>
        <p className="brand">
          Frío<b>Andino</b>
        </p>
        <nav aria-label="Principal">
          {enlace('/', 'Solicitudes de Diseño', pathname !== '/solicitudes/nueva')}
          {sesion.data.rol === 'EJECUTIVO' && enlace('/solicitudes/nueva', 'Nueva solicitud', pathname === '/solicitudes/nueva')}
        </nav>
        {pie}
      </aside>
      <main ref={contenido} tabIndex={-1}>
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
