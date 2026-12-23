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
