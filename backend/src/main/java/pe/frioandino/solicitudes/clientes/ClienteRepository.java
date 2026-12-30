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

    /**
     * Crea o corrige en una sola sentencia, para que dos altas a la vez del mismo cliente no choquen.
     * Un dato nulo no borra el guardado, y el nombre de un cliente del ERP no cambia.
     */
    long guardar(Cliente c) {
        return db.sql("""
                INSERT INTO cliente (numero_documento, nombre, sector, correo, telefono, origen)
                VALUES (:documento, coalesce(:nombre, ''), :sector, :correo, :telefono, 'NUEVO')
                ON CONFLICT (numero_documento) DO UPDATE SET
                  nombre = CASE WHEN cliente.origen = 'ERP' THEN cliente.nombre ELSE coalesce(nullif(EXCLUDED.nombre, ''), cliente.nombre) END,
                  sector = coalesce(EXCLUDED.sector, cliente.sector),
                  correo = coalesce(EXCLUDED.correo, cliente.correo),
                  telefono = coalesce(EXCLUDED.telefono, cliente.telefono)
                RETURNING id""")
                .param("documento", c.numeroDocumento()).param("nombre", c.nombre()).param("sector", c.sector())
                .param("correo", c.correo()).param("telefono", c.telefono()).query(Long.class).single();
    }
}
