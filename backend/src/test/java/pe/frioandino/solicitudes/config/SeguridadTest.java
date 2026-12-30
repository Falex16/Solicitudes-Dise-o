package pe.frioandino.solicitudes.config;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Value;
import pe.frioandino.solicitudes.ApiTest;
import pe.frioandino.solicitudes.Navegador;
import pe.frioandino.solicitudes.Navegador.Respuesta;

/** Orden de los errores (docs/backend/01-reglas-y-permisos.md §1), CSRF, CORS y formato de los fallos. */
class SeguridadTest extends ApiTest {

    private static final String SIN_SESION = "No hay una sesión abierta. Recarga la página.";
    private static final String SIN_TOKEN = "La petición no trae un token CSRF válido.";
    private static final String INESPERADO = "Ocurrió un error inesperado.";

    @Value("${CORS_ORIGIN}")
    String origen;

    /** RN-01: también si falta el token, y aunque la ruta no exista. */
    @ParameterizedTest
    @CsvSource({"GET, /api/sesion", "GET, /api/ingenieros", "GET, /api/marcas", "GET, /api/sectores", "GET, /api/clientes/20100000001",
        "GET, /api/otra", "GET, /", "GET, /error", "POST, /api/sectores", "PUT, /api/sesion", "DELETE, /api/otra", "POST, /logout", "POST, /login"})
    void sinSesionTodoResponde401(String metodo, String ruta) {
        assertError(navegador().pedir(metodo, ruta, null), 401, SIN_SESION);
    }

    /** RN-02 */
    @Test
    void unaEscrituraExigeElToken() {
        Navegador ana = como("ana");
        assertError(ana.pedirSinToken("POST", "/api/sectores", null), 403, SIN_TOKEN);
        assertError(ana.pedirSinToken("POST", "/api/sectores", null, "X-XSRF-TOKEN", "otro"), 403, SIN_TOKEN);
        assertError(ana.pedir("POST", "/api/sectores", null), 405, "Método no admitido.");
    }

    /** RN-03: exista o no el recurso; el token se revisa antes. */
    @ParameterizedTest
    @ValueSource(strings = {"/api/sectores", "/api/otra"})
    void gerenciaNoEscribe(String ruta) {
        Navegador carla = como("carla");
        for (String metodo : new String[] {"POST", "PUT", "DELETE", "PATCH"}) {
            assertError(carla.pedir(metodo, ruta, null), 403, "Gerencia solo puede consultar.");
        }
        assertError(carla.pedirSinToken("POST", ruta, null), 403, SIN_TOKEN);
    }

    /** RN-07 */
    @ParameterizedTest
    @ValueSource(strings = {"/api/otra", "/", "/error", "/application.yml"})
    void unaRutaQueNoExisteResponde404(String ruta) {
        assertError(como("ana").get(ruta), 404, "No existe o no puedes verla.");
    }

    /** RN-57: la rechaza el cortafuegos de Spring Security antes de mirar la sesión. */
    @Test
    void unaRutaConCaracteresDeControlResponde400() {
        assertError(como("ana").get("/api/clientes/12345678%0A"), 400, "La petición no se pudo leer.");
    }

    @Test
    void elError404NoDependeDeLoQueAcepteElCliente() {
        assertError(como("ana").pedirSinToken("GET", "/api/otra", null, "Accept", "text/html"), 404, "No existe o no puedes verla.");
    }

    @Test
    void soloElOrigenDelFrontendPuedeLlamar() {
        Navegador ana = como("ana");
        Respuesta permitido = ana.pedirSinToken("GET", "/api/sesion", null, "Origin", origen);
        assertThat(permitido.estado()).isEqualTo(200);
        assertThat(permitido.http().headers().firstValue("Access-Control-Allow-Origin")).contains(origen);
        assertThat(permitido.http().headers().firstValue("Access-Control-Allow-Credentials")).contains("true");

        Respuesta ajeno = ana.pedirSinToken("GET", "/api/sesion", null, "Origin", "http://otro.test");
        assertThat(ajeno.estado()).isEqualTo(403);
        assertThat(ajeno.http().headers().firstValue("Access-Control-Allow-Origin")).isEmpty();
        assertThat(ajeno.http().body()).doesNotContain("Ana");
    }

    @Test
    void laConsultaPreviaDeCorsNoPideSesion() {
        String[] cabeceras = {"Origin", origen, "Access-Control-Request-Method", "PUT", "Access-Control-Request-Headers", "content-type,x-xsrf-token"};
        assertThat(navegador().pedirSinToken("OPTIONS", "/api/sesion", null, cabeceras).estado()).isEqualTo(200);
        cabeceras[1] = "http://otro.test";
        assertThat(navegador().pedirSinToken("OPTIONS", "/api/sesion", null, cabeceras).estado()).isEqualTo(403);
    }

    @Test
    void lasRespuestasNoSeGuardanNiSeInterpretan() {
        var cabeceras = como("ana").get("/api/clientes/20100000001").http().headers();
        assertThat(cabeceras.firstValue("Cache-Control").orElse("")).contains("no-store");
        assertThat(cabeceras.firstValue("X-Content-Type-Options")).contains("nosniff");
    }

    /** Un fallo en un controller y otro en el filtro de sesión: ninguno muestra SQL, clases ni tablas. */
    @ParameterizedTest
    @CsvSource({"sector, /api/sectores", "usuario, /api/sesion"})
    void unFalloInesperadoNoRevelaDetalles(String tabla, String ruta) {
        Navegador ana = como("ana");
        db.sql("ALTER TABLE " + tabla + " RENAME TO oculta").update();
        try {
            assertError(ana.get(ruta), 500, INESPERADO);
        } finally {
            db.sql("ALTER TABLE oculta RENAME TO " + tabla).update();
        }
    }
}
