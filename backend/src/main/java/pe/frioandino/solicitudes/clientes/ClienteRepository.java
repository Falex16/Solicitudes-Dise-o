package pe.frioandino.solicitudes.clientes;

import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
class ClienteRepository {

    private final JdbcClient db;

    ClienteRepository(JdbcClient db) {
        this.db = db;
    }

    Optional<Cliente> porDocumento(String numeroDocumento) {
        return db.sql("SELECT numero_documento, nombre, sector, correo, telefono, origen FROM cliente WHERE numero_documento = ?")
                .param(numeroDocumento).query(Cliente.class).optional();
    }
}
