package pe.frioandino.solicitudes.solicitudes;

import java.time.LocalDate;
import java.util.List;
import pe.frioandino.solicitudes.clientes.Cliente;
import pe.frioandino.solicitudes.usuarios.Usuario;

/** Una solicitud tal como está guardada. Lo que sale en la API es Resumen y Detalle. */
record Solicitud(long id, Integer numero, int numeroRevision, String codigo, Estado estado, Cliente cliente, Usuario ejecutivo,
        Usuario ingeniero, String proyecto, String asunto, String descripcion, String observaciones, String tipoProyecto,
        List<String> tiposOportunidad, List<String> marcas, String prioridad, LocalDate fechaRequerida, String motivoObservacion) {}
