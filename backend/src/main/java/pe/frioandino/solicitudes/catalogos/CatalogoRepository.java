package pe.frioandino.solicitudes.catalogos;

import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
class CatalogoRepository {

    private final JdbcClient db;

    CatalogoRepository(JdbcClient db) {
        this.db = db;
    }

    List<String> sectores() {
        return db.sql("SELECT nombre FROM sector ORDER BY id").query(String.class).list();
    }

    List<String> tiposOportunidad() {
        return db.sql("SELECT codigo FROM tipo_oportunidad ORDER BY id").query(String.class).list();
    }

    List<Marca> marcas() {
        return db.sql("""
                SELECT m.nombre, array_agg(t.tipo_oportunidad ORDER BY t.id) AS tipos
                FROM marca m JOIN marca_tipo t ON t.marca = m.nombre
                GROUP BY m.id ORDER BY m.id""")
                .query((fila, n) -> new Marca(fila.getString("nombre"), List.of((String[]) fila.getArray("tipos").getArray()))).list();
    }
}
