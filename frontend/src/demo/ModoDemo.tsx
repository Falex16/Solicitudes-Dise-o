// MODO DEMOSTRACIÓN (ADR-0002): entrada automática y selector "Ver como", sin inicio de sesión.
// Al migrar a GESTOR se borra esta carpeta y su uso en App.tsx: el usuario vendrá de GET /sesion.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { api, datos } from '../api/cliente'
import { Cargando, Fallo } from '../components/Estado'
import { confirmarSalida, descartarCambios } from '../components/salida'

const USUARIOS = {
  'ana@frioandino.test': 'Ana Torres (Ejecutivo)',
  'bruno@frioandino.test': 'Bruno Quispe (Ejecutivo)',
  'diego@frioandino.test': 'Diego Salas (Ingeniero)',
  'lucia@frioandino.test': 'Lucía Paredes (Ingeniero)',
  'carla@frioandino.test': 'Carla Montes (Gerencia)',
}
export const CLAVE_GUARDADO = 'demo.ver_como'

function elegido() {
  const correo = localStorage.getItem(CLAVE_GUARDADO)
  return correo && Object.hasOwn(USUARIOS, correo) ? correo : 'ana@frioandino.test'
}

const entrar = (correo: string) => datos(api.POST('/sesion', { body: { correo } }))

/** Abre la sesión del usuario elegido antes de mostrar la aplicación. */
export function AccesoDemo({ children }: { children: ReactNode }) {
  const acceso = useQuery({ queryKey: ['sesion', 'demo'], queryFn: () => entrar(elegido()), staleTime: Infinity, gcTime: Infinity })
  if (acceso.isPending) return <Cargando />
  if (acceso.isError) return <Fallo error={acceso.error} reintentar={acceso.refetch} />
  return children
}

export function VerComo() {
  const qc = useQueryClient()
  const [correo, setCorreo] = useState(elegido)
  const cambio = useMutation({
    mutationFn: entrar,
    scope: { id: 'ver-como' }, // con el teclado se cambia varias veces seguidas: van en orden
    onSuccess: (usuario, nuevo) => {
      descartarCambios() // ya se confirmó: el formulario se cierra sin volver a preguntar
      localStorage.setItem(CLAVE_GUARDADO, nuevo)
      qc.setQueryData(['sesion'], usuario)
      // Descarta todo lo consultado por el usuario anterior y vuelve a pedir lo que está en pantalla.
      return qc.resetQueries({ predicate: (q) => q.queryKey[0] !== 'sesion' })
    },
    onError: () => setCorreo(elegido()),
  })
  function cambiar(nuevo: string) {
    if (!confirmarSalida()) return
    setCorreo(nuevo)
    cambio.mutate(nuevo)
  }
  return (
    <div className="ver-como">
      <label htmlFor="ver-como">Ver como</label>
      <select id="ver-como" value={correo} onChange={(e) => cambiar(e.target.value)}>
        {Object.entries(USUARIOS).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
      <span className="small">Modo demostración</span>
      {cambio.isError && (
        <p className="error small" role="alert">
          {cambio.error.message}
        </p>
      )}
    </div>
  )
}
