package pe.frioandino.solicitudes.solicitudes;

import static pe.frioandino.solicitudes.solicitudes.Estado.ATENDIDO;
import static pe.frioandino.solicitudes.solicitudes.Estado.BORRADOR;
import static pe.frioandino.solicitudes.solicitudes.Estado.ENVIADO;
import static pe.frioandino.solicitudes.solicitudes.Estado.OBSERVADO;
import static pe.frioandino.solicitudes.solicitudes.Estado.OPORTUNIDAD;
import static pe.frioandino.solicitudes.solicitudes.Estado.TRABAJANDO;
import static pe.frioandino.solicitudes.usuarios.Usuario.Rol.EJECUTIVO;
import static pe.frioandino.solicitudes.usuarios.Usuario.Rol.INGENIERO;

import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.stream.Stream;
import pe.frioandino.solicitudes.config.ErrorApi;
import pe.frioandino.solicitudes.usuarios.Usuario;
import pe.frioandino.solicitudes.usuarios.Usuario.Rol;

/** Única tabla de permisos y estados (docs/backend/01-reglas-y-permisos.md §3 y §4): autoriza y calcula acciones_permitidas. */
final class Reglas {

    private static final Set<Estado> ABIERTAS = Set.of(OPORTUNIDAD, OBSERVADO, TRABAJANDO, ATENDIDO, ENVIADO);

    enum Accion {
        EDITAR(EJECUTIVO, Set.of(BORRADOR, OPORTUNIDAD, OBSERVADO)),
        ELIMINAR_BORRADOR(EJECUTIVO, Set.of(BORRADOR)),
        ATENDER(INGENIERO, Set.of(OPORTUNIDAD)),
        OBSERVAR(INGENIERO, Set.of(OPORTUNIDAD, TRABAJANDO)),
        REENVIAR(EJECUTIVO, Set.of(OBSERVADO)),
        REGISTRAR_SELECCION(INGENIERO, Set.of(TRABAJANDO)),
        MODIFICAR_SELECCION(INGENIERO, Set.of(ATENDIDO)),
        ELIMINAR_SELECCION(INGENIERO, Set.of(ATENDIDO)),
        COTIZAR(EJECUTIVO, Set.of(ATENDIDO)),
        REGISTRAR_RESULTADO(EJECUTIVO, Set.of(ENVIADO)),
        DESCARTAR(EJECUTIVO, ABIERTAS),
        REASIGNAR(EJECUTIVO, ABIERTAS);

        private final Rol rol;
        private final Set<Estado> desde;

        Accion(Rol rol, Set<Estado> desde) {
            this.rol = rol;
            this.desde = desde;
        }

        private boolean corresponde(Solicitud s, Usuario u) {
            Usuario responsable = rol == EJECUTIVO ? s.ejecutivo() : s.ingeniero();
            return u.rol() == rol && responsable != null && responsable.id() == u.id();
        }
    }

    enum Semaforo { VENCIDA, POR_VENCER, A_TIEMPO }

    private Reglas() {}

    /** RN-05 y RN-30, en ese orden: 403 si no le corresponde y 409 si el estado no lo permite. */
    static void autorizar(Solicitud s, Usuario u, Accion accion) {
        if (!accion.corresponde(s, u)) throw new ErrorApi(403, "No tienes permiso para esta acción.");
        if (!accion.desde.contains(s.estado()))
            throw new ErrorApi(409, "La acción no está permitida en estado %s.".formatted(s.estado()));
    }

    /** RN-54 */
    static List<Accion> permitidas(Solicitud s, Usuario u) {
        return Stream.of(Accion.values()).filter(a -> a.corresponde(s, u) && a.desde.contains(s.estado())).toList();
    }

    /** RN-06 */
    static boolean visible(Solicitud s, Usuario u) {
        return s.estado() != BORRADOR || s.ejecutivo().id() == u.id();
    }

    /** RN-51. Nulo si no lleva semáforo. */
    static Semaforo semaforo(Solicitud s, LocalDate hoy) {
        if (!ABIERTAS.contains(s.estado())) return null;
        if (s.fechaRequerida().isBefore(hoy)) return Semaforo.VENCIDA;
        return s.fechaRequerida().isAfter(hoy.plusDays(2)) ? Semaforo.A_TIEMPO : Semaforo.POR_VENCER;
    }
}
