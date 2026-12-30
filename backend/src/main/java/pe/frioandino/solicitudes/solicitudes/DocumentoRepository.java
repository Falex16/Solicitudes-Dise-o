package pe.frioandino.solicitudes.solicitudes;

import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import pe.frioandino.solicitudes.solicitudes.Detalle.Documento;
import pe.frioandino.solicitudes.solicitudes.Detalle.Origen;

@Repository
class DocumentoRepository {

    record Guardado(long id, long solicitudId, String nombre, String ruta, Origen origen) {}

    private final JdbcClient db;

    DocumentoRepository(JdbcClient db) {
        this.db = db;
    }

    Optional<Guardado> porId(long id) {
        return db.sql("SELECT id, solicitud_id, nombre, ruta, origen FROM documento WHERE id = ?").param(id).query(Guardado.class).optional();
    }

    List<Documento> de(long solicitudId) {
        return db.sql("SELECT id, nombre, origen FROM documento WHERE solicitud_id = ? ORDER BY id").param(solicitudId).query(Documento.class).list();
    }

    List<String> rutas(long solicitudId) {
        return db.sql("SELECT ruta FROM documento WHERE solicitud_id = ?").param(solicitudId).query(String.class).list();
    }

    int contar(long solicitudId, Origen origen) {
        return db.sql("SELECT count(*) FROM documento WHERE solicitud_id = ? AND origen = ?").params(solicitudId, origen.name())
                .query(Integer.class).single();
    }

    void insertar(long solicitudId, String nombre, String ruta, Origen origen) {
        db.sql("INSERT INTO documento (solicitud_id, nombre, ruta, origen) VALUES (?, ?, ?, ?)")
                .params(solicitudId, nombre, ruta, origen.name()).update();
    }

    void eliminar(long id) {
        db.sql("DELETE FROM documento WHERE id = ?").param(id).update();
    }

    /** Los de Ingeniería y de la cotización. Devuelve sus rutas para borrarlos del disco. */
    List<String> eliminarSalvoComercial(long solicitudId) {
        return db.sql("DELETE FROM documento WHERE solicitud_id = ? AND origen <> 'COMERCIAL' RETURNING ruta").param(solicitudId)
                .query(String.class).list();
    }
}
