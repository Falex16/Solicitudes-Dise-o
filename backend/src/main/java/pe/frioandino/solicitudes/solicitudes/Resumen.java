package pe.frioandino.solicitudes.solicitudes;

import java.time.LocalDate;
import java.util.List;
import pe.frioandino.solicitudes.usuarios.Usuario;

/** SolicitudResumen del contrato. */
record Resumen(long id, String codigo, String proyecto, String clienteNombre, List<String> tiposOportunidad, Estado estado, String prioridad,
        LocalDate fechaRequerida, Reglas.Semaforo semaforo, Usuario ingeniero) {

    static Resumen de(Solicitud s, LocalDate hoy) {
        return new Resumen(s.id(), s.codigo(), s.proyecto(), s.cliente().nombre(), s.tiposOportunidad(), s.estado(), s.prioridad(),
                s.fechaRequerida(), Reglas.semaforo(s, hoy), s.ingeniero());
    }
}
