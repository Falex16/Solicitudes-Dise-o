import type { RouteObject } from 'react-router'
import { NoDisponible } from './components/Estado'
import { Marco, SoloEjecutivo } from './components/Marco'
import { AccesoDemo, VerComo } from './demo/ModoDemo'
import { Detalle } from './pages/Detalle'
import { Edicion, Registro } from './pages/Registro'
import { Solicitudes } from './pages/Solicitudes'

export const rutas: RouteObject[] = [
  {
    element: (
      <AccesoDemo>
        <Marco pie={<VerComo />} />
      </AccesoDemo>
    ),
    children: [
      { path: '/', element: <Solicitudes /> },
      {
        element: <SoloEjecutivo />,
        children: [
          { path: '/solicitudes/nueva', element: <Registro /> },
          { path: '/solicitudes/:id/editar', element: <Edicion /> },
        ],
      },
      { path: '/solicitudes/:id', element: <Detalle /> },
      { path: '*', element: <NoDisponible titulo="Página no encontrada" /> },
    ],
  },
]
