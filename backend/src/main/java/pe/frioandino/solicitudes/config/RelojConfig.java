package pe.frioandino.solicitudes.config;

import java.time.Clock;
import java.time.ZoneId;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
class RelojConfig {

    /** "Hoy" es la fecha de Lima (docs/backend/05-conexiones.md §2). Las pruebas lo reemplazan para fijar la fecha. */
    @Bean
    Clock reloj() {
        return Clock.system(ZoneId.of("America/Lima"));
    }
}
