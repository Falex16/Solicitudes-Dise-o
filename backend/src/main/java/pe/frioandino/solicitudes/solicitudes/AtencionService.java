package pe.frioandino.solicitudes.solicitudes;

import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pe.frioandino.solicitudes.config.ErrorApi;
import pe.frioandino.solicitudes.config.Textos;
import pe.frioandino.solicitudes.solicitudes.Detalle.Origen;
import pe.frioandino.solicitudes.solicitudes.Formulario.Archivo;
import pe.frioandino.solicitudes.solicitudes.Reglas.Accion;
import pe.frioandino.solicitudes.usuarios.Usuario;
import pe.frioandino.solicitudes.usuarios.UsuarioService;

/** Atender, observar, reenviar, selección técnica, descartar y reasignar (HU3 y HU6). */
@Service
class AtencionService {

    /** Las que llegan por POST /solicitudes/{id}/acciones; las demás tienen su propia ruta. */
    private static final Set<Accion> ACCIONES =
            Set.of(Accion.ATENDER, Accion.OBSERVAR, Accion.REENVIAR, Accion.ELIMINAR_SELECCION, Accion.DESCARTAR, Accion.REASIGNAR);
    private static final int MAX_MOTIVO = 1000;

    /** La acción llega como texto: una desconocida es 422, no 400. */
    record Pedido(String accion, String motivo, Long ingenieroId) {}

    private final SolicitudService detalle;
    private final SolicitudRepository solicitudes;
    private final DocumentoRepository documentos;
    private final DocumentoService archivos;
    private final ArchivoStorage almacen;
    private final UsuarioService usuarios;

    AtencionService(SolicitudService detalle, SolicitudRepository solicitudes, DocumentoRepository documentos, DocumentoService archivos,
            ArchivoStorage almacen, UsuarioService usuarios) {
        this.detalle = detalle;
        this.solicitudes = solicitudes;
        this.documentos = documentos;
        this.archivos = archivos;
        this.almacen = almacen;
        this.usuarios = usuarios;
    }

    @Transactional
    public Detalle ejecutar(long id, Pedido p, Usuario u) {
        Solicitud s = solicitudes.bloquear(id).orElseThrow(ErrorApi::noExiste);
        // Antes del permiso: sin una acción conocida no se sabe cuál revisar.
        Accion accion = ACCIONES.stream().filter(a -> a.name().equals(Textos.limpiar(p.accion()))).findFirst()
                .orElseThrow(() -> invalido("accion", "Acción desconocida."));
        Reglas.autorizar(s, u, accion);
        String motivo = Textos.limpiar(p.motivo());
        // RN-31 y RN-43
        if (motivo == null && (accion == Accion.OBSERVAR || accion == Accion.DESCARTAR)) throw invalido("motivo", "Escribe el motivo.");
        if (motivo != null && motivo.length() > MAX_MOTIVO) throw invalido("motivo", "Máximo %d caracteres.".formatted(MAX_MOTIVO));

        switch (accion) {
            case ATENDER -> mover(s, Estado.TRABAJANDO, null, u, null);
            case OBSERVAR -> mover(s, Estado.OBSERVADO, motivo, u, motivo);
            // RN-32
            case REENVIAR -> mover(s, Estado.OPORTUNIDAD, null, u, null);
            case ELIMINAR_SELECCION -> {
                // RN-35: la cotización guardada se basaba en esta selección.
                boolean habiaCotizacion = solicitudes.eliminarSeleccionYCotizacion(id);
                almacen.borrarAlConfirmar(documentos.eliminarSalvoComercial(id));
                mover(s, Estado.TRABAJANDO, null, u, habiaCotizacion ? "Selección técnica y cotización guardada eliminadas" : "Selección técnica eliminada");
            }
            case DESCARTAR -> mover(s, Estado.DESCARTADO, s.motivoObservacion(), u, motivo);
            case REASIGNAR -> {
                Usuario nuevo = usuarios.ingenieroActivo(String.valueOf(p.ingenieroId()))
                        .orElseThrow(() -> invalido("ingeniero_id", "Elige un ingeniero activo."));
                // RN-44
                if (nuevo.id() == s.ingeniero().id()) throw invalido("ingeniero_id", "Ya es el responsable.");
                solicitudes.reasignar(id, nuevo.id());
                solicitudes.anotar(id, s.estado(), s.estado(), u.id(), "Reasignado a " + nuevo.nombre(), null);
            }
            default -> throw new IllegalStateException("Falta atender " + accion);
        }
        return detalle.ver(id, u);
    }

    /** RN-33 */
    @Transactional
    public Detalle guardarSeleccion(long id, Formulario f, Usuario u) {
        Solicitud s = solicitudes.bloquear(id).orElseThrow(ErrorApi::noExiste);
        boolean modifica = s.estado() == Estado.ATENDIDO;
        Reglas.autorizar(s, u, modifica ? Accion.MODIFICAR_SELECCION : Accion.REGISTRAR_SELECCION);
        List<Archivo> nuevos = f.archivos("archivos");
        f.maximo("asunto", 150);
        f.maximo("descripcion", 4000);
        f.obligatorio("asunto");
        f.obligatorio("descripcion");
        if (nuevos.isEmpty() && documentos.contar(id, Origen.INGENIERIA) == 0) f.falta("archivos", "Adjunta al menos un archivo.");
        f.exigirValido();

        solicitudes.guardarSeleccion(id, f.texto("asunto"), f.texto("descripcion"));
        archivos.adjuntar(id, nuevos, Origen.INGENIERIA);
        if (modifica) solicitudes.anotar(id, s.estado(), s.estado(), u.id(), "Selección técnica modificada", null);
        else mover(s, Estado.ATENDIDO, null, u, null);
        return detalle.ver(id, u);
    }

    /** RN-50: el cambio de estado y su fila del historial, juntos. */
    private void mover(Solicitud s, Estado hacia, String motivoObservacion, Usuario u, String motivo) {
        solicitudes.cambiarEstado(s.id(), hacia, motivoObservacion);
        solicitudes.anotar(s.id(), hacia, s.estado(), u.id(), motivo, null);
    }

    private static ErrorApi invalido(String campo, String mensaje) {
        return ErrorApi.invalido(Map.of(campo, mensaje));
    }
}
