package pe.frioandino.solicitudes.usuarios;

import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
class UsuarioRepository {

    private final JdbcClient db;

    UsuarioRepository(JdbcClient db) {
        this.db = db;
    }

    Optional<Usuario> activoPorId(long id) {
        return db.sql("SELECT id, nombre, rol FROM usuario WHERE id = ? AND activo").param(id).query(Usuario.class).optional();
    }

    Optional<Usuario> activoPorCorreo(String correo) {
        return db.sql("SELECT id, nombre, rol FROM usuario WHERE correo = ? AND activo").param(correo).query(Usuario.class).optional();
    }

    List<Usuario> ingenierosActivos() {
        return db.sql("SELECT id, nombre, rol FROM usuario WHERE rol = 'INGENIERO' AND activo ORDER BY id").query(Usuario.class).list();
    }
}
