import { Link, useRoutes } from 'react-router'
import { Marco, SoloEjecutivo } from './components/Marco'
import { AccesoDemo, VerComo } from './demo/ModoDemo'
import { Detalle } from './pages/Detalle'
import { Edicion, Registro } from './pages/Registro'
import { Solicitudes } from './pages/Solicitudes'

const NoEncontrada = () => (
  <>
    <header>
      <h1>Página no encontrada</h1>
    </header>
    <Link className="btn" to="/">
      ← Volver
    </Link>
  </>
)

export const App = () =>
  useRoutes([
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
        { path: '*', element: <NoEncontrada /> },
      ],
    },
  ])
