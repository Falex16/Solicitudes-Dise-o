import { useCallback, useEffect } from 'react'
import { useBlocker, type BlockerFunction } from 'react-router'

const MENSAJE = 'Tienes cambios sin guardar. Si sales, se perderán. ¿Quieres salir?'

// Solo hay un formulario abierto a la vez; el menú necesita saberlo sin conocer la pantalla.
let pendientes = false

/** Para lo que cambia de contexto sin navegar, como el cambio de usuario. */
export const confirmarSalida = () => !pendientes || confirm(MENSAJE)
export const descartarCambios = () => {
  pendientes = false
}

/** Avisa al cambiar de pantalla, usar Atrás, recargar o cerrar la página con cambios sin guardar. */
export function useAvisoSalida(cambios: boolean) {
  useEffect(() => {
    if (!cambios) return
    pendientes = true
    const alCerrar = (e: BeforeUnloadEvent) => {
      if (pendientes) e.preventDefault()
    }
    window.addEventListener('beforeunload', alCerrar)
    return () => {
      pendientes = false
      window.removeEventListener('beforeunload', alCerrar)
    }
  }, [cambios])

  const bloqueo = useBlocker(
    useCallback<BlockerFunction>(({ currentLocation, nextLocation }) => pendientes && currentLocation.pathname !== nextLocation.pathname, []),
  )
  useEffect(() => {
    if (bloqueo.state !== 'blocked') return
    if (confirm(MENSAJE)) bloqueo.proceed()
    else bloqueo.reset()
  }, [bloqueo])
}
