package pe.frioandino.solicitudes;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.DefaultApplicationArguments;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.ActiveProfiles;
import pe.frioandino.solicitudes.Navegador.Respuesta;

/** Pruebas de la API por HTTP, con el perfil demo y sus datos ficticios recién cargados en cada prueba. */
@ActiveProfiles("demo")
public abstract class ApiTest extends BaseDePruebas {

    @LocalServerPort
    private int puerto;
    @Autowired
    private ApplicationRunner datosDemo;

    @BeforeEach
    void cargarDatos() throws Exception {
        datosDemo.run(new DefaultApplicationArguments());
    }

    protected Navegador navegador() {
        return new Navegador(puerto);
    }

    /** Sesión abierta como ana, bruno, diego, lucia o carla. */
    protected Navegador como(String usuario) {
        Navegador n = navegador();
        assertThat(n.entrar(usuario).estado()).isEqualTo(200);
        return n;
    }

    /** El cuerpo completo, para asegurar que no sale nada más. */
    protected static void assertError(Respuesta r, int estado, String mensaje) {
        assertThat(r.estado()).isEqualTo(estado);
        assertThat(r.cuerpo().toString()).isEqualTo("{\"codigo\":\"ERROR_%d\",\"mensaje\":\"%s\"}".formatted(estado, mensaje));
    }

    protected static void assertInvalido(Respuesta r, String mensaje, String campo, String texto) {
        assertThat(r.estado()).isEqualTo(422);
        assertThat(r.cuerpo().toString())
                .isEqualTo("{\"codigo\":\"ERROR_422\",\"mensaje\":\"%s\",\"campos\":{\"%s\":\"%s\"}}".formatted(mensaje, campo, texto));
    }
}
