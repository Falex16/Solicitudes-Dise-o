package pe.frioandino.solicitudes;

import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.flyway.FlywayMigrationStrategy;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;

/** Base de las pruebas con PostgreSQL: usa DB_TEST_URL, migra desde cero al empezar y borra los datos tras cada prueba. */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT,
        properties = {"spring.datasource.url=${DB_TEST_URL}", "UPLOADS_DIR=target/uploads-pruebas",
                // No espera al disco en cada commit: son datos desechables y con el disco ocupado la batería tardaba varios minutos.
                "spring.datasource.hikari.connection-init-sql=SET synchronous_commit = off"})
@Import(BaseDePruebas.MigrarDesdeCero.class)
public abstract class BaseDePruebas {

    @Autowired
    protected JdbcClient db;

    /** Los catálogos se conservan. */
    @AfterEach
    protected void borrarDatos() {
        exigirBaseDePruebas(db);
        // DELETE y no TRUNCATE: con tan pocas filas es mucho más rápido.
        for (String tabla : List.of("historial_estado", "cotizacion", "seleccion", "documento", "solicitud", "cliente", "usuario")) {
            db.sql("DELETE FROM " + tabla).update();
            db.sql("SELECT setval(pg_get_serial_sequence(?, 'id'), 1, false)").param(tabla).query(Long.class).single();
        }
        db.sql("SELECT setval('solicitud_numero_seq', 1, false)").query(Long.class).single();
    }

    /** Evita borrar la base de la demostración si DB_TEST_URL está mal escrita. */
    static void exigirBaseDePruebas(JdbcClient db) {
        String base = db.sql("SELECT current_database()").query(String.class).single();
        if (!base.endsWith("_test")) {
            throw new IllegalStateException("Las pruebas borran datos y solo corren en una base terminada en _test, no en " + base);
        }
    }

    @TestConfiguration
    static class MigrarDesdeCero {
        @Bean
        FlywayMigrationStrategy migrarDesdeCero() {
            return flyway -> {
                JdbcClient db = JdbcClient.create(flyway.getConfiguration().getDataSource());
                exigirBaseDePruebas(db);
                // clean() solo vacía public.
                db.sql("DROP SCHEMA IF EXISTS consulta CASCADE").update();
                var limpiable = org.flywaydb.core.Flyway.configure()
                        .configuration(flyway.getConfiguration()).cleanDisabled(false).load();
                limpiable.clean();
                flyway.migrate();
            };
        }
    }
}
