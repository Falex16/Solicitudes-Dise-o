package pe.frioandino.solicitudes.solicitudes;

import com.fasterxml.jackson.annotation.JsonUnwrapped;
import java.time.Instant;
import java.util.List;
import pe.frioandino.solicitudes.clientes.Cliente;
import pe.frioandino.solicitudes.usuarios.Usuario;

/** Solicitud del contrato: el resumen más todo lo demás. */
record Detalle(@JsonUnwrapped Resumen resumen, Cliente cliente, Usuario ejecutivo, String asunto, String descripcion, String observaciones,
        String tipoProyecto, List<String> marcas, String motivoObservacion, Seleccion seleccion, Cotizacion cotizacion,
        List<Documento> documentos, List<Historial> historial, List<Resumen> revisiones, List<Reglas.Accion> accionesPermitidas) {

    enum Origen { COMERCIAL, INGENIERIA, COTIZACION }

    record Seleccion(String asunto, String descripcion) {}

    record Cotizacion(String codigo, String correoDestino, String asunto, String descripcion, Long montoCentimos, String moneda, Instant fechaEnvio) {}

    record Documento(long id, String nombre, Origen origen) {}

    record Historial(Estado estado, String usuario, Instant fechaHora, String motivo, String comentario) {}
}
