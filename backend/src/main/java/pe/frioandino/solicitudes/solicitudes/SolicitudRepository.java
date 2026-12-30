package pe.frioandino.solicitudes.solicitudes;

import java.sql.Array;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import pe.frioandino.solicitudes.clientes.Cliente;
import pe.frioandino.solicitudes.usuarios.Usuario;
import pe.frioandino.solicitudes.usuarios.Usuario.Rol;

@Repository
class SolicitudRepository {

    private static final String SELECT = """
            SELECT s.*, c.numero_documento, c.nombre AS cliente_nombre, c.sector, c.correo, c.telefono, c.origen,
              e.nombre AS ejecutivo_nombre, i.nombre AS ingeniero_nombre,
              ARRAY(SELECT tipo_oportunidad FROM solicitud_tipo WHERE solicitud_id = s.id ORDER BY id) AS tipos,
              ARRAY(SELECT marca FROM solicitud_marca WHERE solicitud_id = s.id ORDER BY id) AS marcas
            FROM solicitud s JOIN cliente c ON c.id = s.cliente_id JOIN usuario e ON e.id = s.ejecutivo_id
              LEFT JOIN usuario i ON i.id = s.ingeniero_id
            """;

    /** Lo que se escribe en la fila; el resto lo calcula la base. */
    record Datos(Integer numero, Estado estado, long clienteId, long ejecutivoId, Long ingenieroId, String proyecto, String asunto,
            String descripcion, String observaciones, String tipoProyecto, List<String> tiposOportunidad, List<String> marcas, String prioridad,
            LocalDate fechaRequerida) {}

    private final JdbcClient db;

    SolicitudRepository(JdbcClient db) {
        this.db = db;
    }

    Optional<Solicitud> porId(long id) {
        return db.sql(SELECT + "WHERE s.id = ?").param(id).query(SolicitudRepository::leer).optional();
    }

    /** RN-55. El bloqueo va aparte: al leer después de esperarlo, se ve todo lo que guardó la petición anterior. */
    Optional<Solicitud> bloquear(long id) {
        return db.sql("SELECT id FROM solicitud WHERE id = ? FOR UPDATE").param(id).query(Long.class).optional().flatMap(this::porId);
    }

    /** RN-06, RN-52 y RN-53 */
    List<Solicitud> listar(String q, String tipo, List<Estado> estados, boolean todas, long usuarioId) {
        String patron = q == null ? "%" : "%" + q.replaceAll("([\\\\%_])", "\\\\$1") + "%";
        return db.sql(SELECT + """
                WHERE s.estado IN (:estados) AND (s.estado <> 'BORRADOR' OR s.ejecutivo_id = :usuario)
                  AND (:todas OR s.ejecutivo_id = :usuario OR s.ingeniero_id = :usuario)
                  AND (:tipo::varchar IS NULL OR EXISTS (SELECT 1 FROM solicitud_tipo t WHERE t.solicitud_id = s.id AND t.tipo_oportunidad = :tipo))
                  AND (s.codigo ILIKE :patron OR c.nombre ILIKE :patron OR s.proyecto ILIKE :patron)
                ORDER BY s.id DESC""")
                .param("estados", estados.stream().map(Enum::name).toList()).param("usuario", usuarioId).param("todas", todas)
                .param("tipo", tipo).param("patron", patron).query(SolicitudRepository::leer).list();
    }

    List<Solicitud> revisiones(int numero) {
        return db.sql(SELECT + "WHERE s.numero = ? ORDER BY s.numero_revision").param(numero).query(SolicitudRepository::leer).list();
    }

    /** RN-22 */
    int siguienteNumero() {
        return db.sql("SELECT nextval('solicitud_numero_seq')").query(Integer.class).single();
    }

    long insertar(Datos d) {
        long id = conDatos("""
                INSERT INTO solicitud (numero, estado, cliente_id, ejecutivo_id, ingeniero_id, proyecto, asunto, descripcion, observaciones,
                  tipo_proyecto, prioridad, fecha_requerida)
                VALUES (:numero, :estado, :cliente, :ejecutivo, :ingeniero, :proyecto, :asunto, :descripcion, :observaciones,
                  :tipoProyecto, :prioridad, :fecha)
                RETURNING id""", d).query(Long.class).single();
        guardarListas(id, d);
        return id;
    }

    void actualizar(long id, Datos d) {
        conDatos("""
                UPDATE solicitud SET numero = :numero, estado = :estado, cliente_id = :cliente, ejecutivo_id = :ejecutivo,
                  ingeniero_id = :ingeniero, proyecto = :proyecto, asunto = :asunto, descripcion = :descripcion,
                  observaciones = :observaciones, tipo_proyecto = :tipoProyecto, prioridad = :prioridad, fecha_requerida = :fecha
                WHERE id = :id""", d).param("id", id).update();
        db.sql("DELETE FROM solicitud_tipo WHERE solicitud_id = ?").param(id).update();
        db.sql("DELETE FROM solicitud_marca WHERE solicitud_id = ?").param(id).update();
        guardarListas(id, d);
    }

    void eliminar(long id) {
        db.sql("DELETE FROM solicitud WHERE id = ?").param(id).update();
    }

    void cambiarEstado(long id, Estado estado, String motivoObservacion) {
        db.sql("UPDATE solicitud SET estado = ?, motivo_observacion = ? WHERE id = ?").params(estado.name(), motivoObservacion, id).update();
    }

    void reasignar(long id, long ingenieroId) {
        db.sql("UPDATE solicitud SET ingeniero_id = ? WHERE id = ?").params(ingenieroId, id).update();
    }

    void guardarSeleccion(long id, String asunto, String descripcion) {
        db.sql("""
                INSERT INTO seleccion (solicitud_id, asunto, descripcion) VALUES (?, ?, ?)
                ON CONFLICT (solicitud_id) DO UPDATE SET asunto = excluded.asunto, descripcion = excluded.descripcion""")
                .params(id, asunto, descripcion).update();
    }

    /** Devuelve si había una cotización guardada. */
    boolean eliminarSeleccionYCotizacion(long id) {
        db.sql("DELETE FROM seleccion WHERE solicitud_id = ?").param(id).update();
        return db.sql("DELETE FROM cotizacion WHERE solicitud_id = ?").param(id).update() > 0;
    }

    Optional<Detalle.Seleccion> seleccion(long id) {
        return db.sql("SELECT asunto, descripcion FROM seleccion WHERE solicitud_id = ?").param(id).query(Detalle.Seleccion.class).optional();
    }

    Optional<Detalle.Cotizacion> cotizacion(long id) {
        return db.sql("SELECT codigo, correo_destino, asunto, descripcion, monto_centimos, moneda, fecha_envio FROM cotizacion WHERE solicitud_id = ?")
                .param(id).query(Detalle.Cotizacion.class).optional();
    }

    List<Detalle.Historial> historial(long id) {
        return db.sql("""
                SELECT h.estado, u.nombre AS usuario, h.fecha_hora, h.motivo, h.comentario
                FROM historial_estado h JOIN usuario u ON u.id = h.usuario_id WHERE h.solicitud_id = ? ORDER BY h.id""")
                .param(id).query(Detalle.Historial.class).list();
    }

    /** RN-50: una fila por escritura. Sin cambio de estado, anterior es igual a estado; nulo si la solicitud nace aquí. */
    void anotar(long id, Estado estado, Estado anterior, long usuarioId, String motivo, String comentario) {
        db.sql("INSERT INTO historial_estado (solicitud_id, estado, estado_anterior, usuario_id, motivo, comentario) VALUES (?, ?, ?, ?, ?, ?)")
                .params(id, estado.name(), anterior == null ? null : anterior.name(), usuarioId, motivo, comentario).update();
    }

    private JdbcClient.StatementSpec conDatos(String sql, Datos d) {
        return db.sql(sql).param("numero", d.numero).param("estado", d.estado.name()).param("cliente", d.clienteId)
                .param("ejecutivo", d.ejecutivoId).param("ingeniero", d.ingenieroId).param("proyecto", d.proyecto).param("asunto", d.asunto)
                .param("descripcion", d.descripcion).param("observaciones", d.observaciones).param("tipoProyecto", d.tipoProyecto)
                .param("prioridad", d.prioridad).param("fecha", d.fechaRequerida);
    }

    private void guardarListas(long id, Datos d) {
        for (String tipo : d.tiposOportunidad)
            db.sql("INSERT INTO solicitud_tipo (solicitud_id, tipo_oportunidad) VALUES (?, ?)").params(id, tipo).update();
        for (String marca : d.marcas) db.sql("INSERT INTO solicitud_marca (solicitud_id, marca) VALUES (?, ?)").params(id, marca).update();
    }

    private static Solicitud leer(ResultSet f, int n) throws SQLException {
        long ingeniero = f.getLong("ingeniero_id");
        return new Solicitud(f.getLong("id"), f.getObject("numero", Integer.class), f.getInt("numero_revision"), f.getString("codigo"),
                Estado.valueOf(f.getString("estado")),
                new Cliente(f.getString("numero_documento"), f.getString("cliente_nombre"), f.getString("sector"), f.getString("correo"),
                        f.getString("telefono"), f.getString("origen")),
                new Usuario(f.getLong("ejecutivo_id"), f.getString("ejecutivo_nombre"), Rol.EJECUTIVO),
                ingeniero == 0 ? null : new Usuario(ingeniero, f.getString("ingeniero_nombre"), Rol.INGENIERO),
                f.getString("proyecto"), f.getString("asunto"), f.getString("descripcion"), f.getString("observaciones"),
                f.getString("tipo_proyecto"), textos(f.getArray("tipos")), textos(f.getArray("marcas")), f.getString("prioridad"),
                f.getObject("fecha_requerida", LocalDate.class), f.getString("motivo_observacion"));
    }

    private static List<String> textos(Array a) throws SQLException {
        return List.of((String[]) a.getArray());
    }
}
