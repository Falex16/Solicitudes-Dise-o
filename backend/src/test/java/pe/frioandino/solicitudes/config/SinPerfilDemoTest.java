package pe.frioandino.solicitudes.config;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.ResponseEntity;
import pe.frioandino.solicitudes.BaseDePruebas;

/** RN-08: con el perfil apagado, que es lo normal, nadie puede entrar. */
class SinPerfilDemoTest extends BaseDePruebas {

    @Test
    void noSePuedeAbrirUnaSesionNiHayDatosFicticios(@Autowired TestRestTemplate http) {
        assertThat(db.sql("SELECT count(*) FROM usuario").query(Long.class).single()).isZero();
        db.sql("INSERT INTO usuario (nombre, correo, rol) VALUES ('Ana', 'ana@frioandino.test', 'EJECUTIVO')").update();
        ResponseEntity<String> r = http.postForEntity("/api/sesion", java.util.Map.of("correo", "ana@frioandino.test"), String.class);
        assertThat(r.getStatusCode().value()).isEqualTo(401);
        assertThat(r.getHeaders().getOrEmpty("Set-Cookie")).noneMatch(c -> c.startsWith("SOLICITUDES_SESION"));
        assertThat(http.getForEntity("/api/sesion", String.class).getStatusCode().value()).isEqualTo(401);
    }
}
