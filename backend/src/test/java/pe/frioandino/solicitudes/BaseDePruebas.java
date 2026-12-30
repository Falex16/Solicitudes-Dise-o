package pe.frioandino.solicitudes;

import org.junit.jupiter.api.AfterEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.flyway.FlywayMigrationStrategy;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;

/** Base de las pruebas con PostgreSQL: usa DB_TEST_URL, migra desde cero al empezar y borra los datos tras cada prueba. */
@SpringBootTest(properties = "spring.datasource.url=${DB_TEST_URL}")
@Import(BaseDePruebas.MigrarDesdeCero.class)
abstract class BaseDePruebas {

    @Autowired
    protected JdbcClient db;

    /** Los catálogos se conservan. */
    @AfterEach
    void borrarDatos() {
        exigirBaseDePruebas(db);
        db.sql("TRUNCATE usuario, cliente, solicitud RESTART IDENTITY CASCADE").update();
        db.sql("ALTER SEQUENCE solicitud_numero_seq RESTART").update();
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
