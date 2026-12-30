package pe.frioandino.solicitudes;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.simple.JdbcClient;

/** Conectado a la base de la demostración, sin migrar: el seguro impide borrarla. */
@SpringBootTest(properties = {"spring.flyway.enabled=false", "UPLOADS_DIR=target/uploads-pruebas"})
class BaseDePruebasTest {

    @Test
    void seNiegaABorrarUnaBaseQueNoEsDePruebas(@Autowired JdbcClient db) {
        assertThatThrownBy(() -> BaseDePruebas.exigirBaseDePruebas(db)).isInstanceOf(IllegalStateException.class).hasMessageContaining("_test");
    }
}
