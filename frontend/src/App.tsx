import { Link, useRoutes } from 'react-router-dom'
import { Marco, SoloEjecutivo } from './components/Marco'
import { Ingreso } from './pages/Ingreso'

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
    { path: '/ingreso', element: <Ingreso /> },
    {
      element: <Marco />,
      children: [
        { path: '/', element: <EnConstruccion titulo="Solicitudes de Diseño" /> },
        {
          element: <SoloEjecutivo />,
          children: [{ path: '/solicitudes/nueva', element: <EnConstruccion titulo="Nueva solicitud" /> }],
        },
        { path: '*', element: <NoEncontrada /> },
      ],
    },
  ])
