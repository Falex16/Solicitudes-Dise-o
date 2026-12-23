import { Link, useRoutes } from 'react-router'
import { Marco, SoloEjecutivo } from './components/Marco'
import { AccesoDemo, VerComo } from './demo/ModoDemo'
import { Solicitudes } from './pages/Solicitudes'

const EnConstruccion = ({ titulo }: { titulo: string }) => (
  <>
    <header>
      <h1>{titulo}</h1>
    </header>
    <div className="card empty">Esta pantalla se construye en una fase posterior.</div>
  </>
)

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
          children: [{ path: '/solicitudes/nueva', element: <EnConstruccion titulo="Nueva solicitud" /> }],
        },
        { path: '/solicitudes/:id', element: <EnConstruccion titulo="Detalle de la solicitud" /> },
        { path: '*', element: <NoEncontrada /> },
      ],
    },
  ])
