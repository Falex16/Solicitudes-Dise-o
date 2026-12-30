package pe.frioandino.solicitudes;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.autoconfigure.security.servlet.UserDetailsServiceAutoConfiguration;

// Sin claves propias (ADR-0002): se excluye el usuario que Spring Security crea por defecto.
@SpringBootApplication(exclude = UserDetailsServiceAutoConfiguration.class)
public class SolicitudesApplication {

    public static void main(String[] args) {
        SpringApplication.run(SolicitudesApplication.class, args);
    }
}
