import { useEffect, type ReactNode } from 'react'
import { Link } from 'react-router'

/** Título de la pantalla y de la pestaña del navegador. */
export function Titulo({ children }: { children: string }) {
  useEffect(() => {
    document.title = `${children} · FríoAndino`
  }, [children])
  return <h1>{children}</h1>
}

/** Pantalla que no se puede mostrar: siempre con título y salida. */
export const NoDisponible = ({ titulo = 'Solicitud no disponible', children }: { titulo?: string; children?: ReactNode }) => (
  <>
    <header>
      <Link className="btn" to="/">
        ← Volver
      </Link>
      <Titulo>{titulo}</Titulo>
    </header>
    {children}
  </>
)

export const Cargando = () => (
  <p className="empty" role="status">
    Cargando…
  </p>
)

export const Fallo = ({ error, reintentar }: { error: Error; reintentar: () => void }) => (
  <div className="card empty" role="alert">
    <p>{error.message}</p>
    <button className="btn" onClick={reintentar}>
      Reintentar
    </button>
  </div>
)
