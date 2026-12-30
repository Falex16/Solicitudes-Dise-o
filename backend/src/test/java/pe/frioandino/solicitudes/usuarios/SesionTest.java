package pe.frioandino.solicitudes.usuarios;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import pe.frioandino.solicitudes.ApiTest;
import pe.frioandino.solicitudes.Navegador;

class SesionTest extends ApiTest {

    private static final String SIN_SESION = "No hay una sesión abierta. Recarga la página.";

    @Test
    void abreLaSesionYDevuelveElUsuario() {
        Navegador ana = navegador();
        var r = ana.entrar("ana");
        assertThat(r.estado()).isEqualTo(200);
        assertThat(r.cuerpo().toString()).isEqualTo("{\"id\":1,\"nombre\":\"Ana Torres\",\"rol\":\"EJECUTIVO\"}");
        assertThat(ana.get("/api/sesion").cuerpo()).isEqualTo(r.cuerpo());
    }

    @Test
    void lasCookiesTienenSusProtecciones() {
        var cookies = navegador().entrar("ana").http().headers().allValues("Set-Cookie");
        assertThat(cookies).hasSize(2);
        assertThat(cookies).filteredOn(c -> c.startsWith("SOLICITUDES_SESION=")).singleElement().asString().contains("HttpOnly", "SameSite=Lax", "Path=/;");
        assertThat(cookies).filteredOn(c -> c.startsWith("XSRF-TOKEN=")).singleElement().asString()
                .contains("SameSite=Lax", "Path=/").doesNotContain("HttpOnly");
    }

    /** Si una lectura renovara la sesión o el token, dos peticiones a la vez se expulsarían entre sí. */
    @Test
    void lasPeticionesNoCambianLasCookies() {
        Navegador ana = como("ana");
        assertThat(ana.get("/api/sesion").http().headers().allValues("Set-Cookie")).isEmpty();
        assertThat(ana.pedir("POST", "/api/sectores", null).http().headers().allValues("Set-Cookie")).isEmpty();
        assertThat(ana.get("/api/sesion").estado()).isEqualTo(200);
    }

    @Test
    void unaPeticionSinSesionNoCreaUna() {
        assertThat(navegador().get("/api/sesion").http().headers().allValues("Set-Cookie")).noneMatch(c -> c.startsWith("SOLICITUDES_SESION"));
    }

    @Test
    void verComoCierraLaSesionAnterior() {
        Navegador n = como("ana");
        String anterior = n.cookie("SOLICITUDES_SESION");
        assertThat(n.entrar("carla").estado()).isEqualTo(200);
        assertThat(n.get("/api/sesion").cuerpo().path("nombre").asText()).isEqualTo("Carla Montes");
        assertThat(n.cookie("SOLICITUDES_SESION")).isNotEqualTo(anterior);
        assertError(navegador().pedirSinToken("GET", "/api/sesion", null, "Cookie", "SOLICITUDES_SESION=" + anterior), 401, SIN_SESION);
    }

    /** RN-03: es la única escritura de Gerencia. */
    @Test
    void gerenciaPuedeVolverAOtroUsuario() {
        assertThat(como("carla").entrar("ana").estado()).isEqualTo(200);
    }

    /** RN-01 */
    @Test
    void siElUsuarioSeDesactivaSuSesionDejaDeValer() {
        Navegador ana = como("ana");
        db.sql("UPDATE usuario SET activo = false WHERE id = 1").update();
        assertError(ana.get("/api/sesion"), 401, SIN_SESION);
    }

    /** RN-08: inexistente, inactivo, vacío, ausente y con carácter nulo. */
    @ParameterizedTest
    @ValueSource(strings = {"{\"correo\":\"nadie@frioandino.test\"}", "{\"correo\":\"raul@frioandino.test\"}", "{\"correo\":\" \"}", "{}",
        "{\"correo\":\"\\u0000\"}"})
    void rechazaUnCorreoQueNoEsDeUnUsuarioActivo(String cuerpo) {
        assertInvalido(navegador().pedir("POST", "/api/sesion", cuerpo), "El usuario de prueba no existe.", "correo", "Elige un usuario de prueba.");
    }

    /** RN-57 */
    @ParameterizedTest
    @ValueSource(strings = {"{\"correo\":", "[]", "null", "", "{\"correo\":{}}"})
    void rechazaUnJsonIlegible(String cuerpo) {
        assertError(navegador().pedir("POST", "/api/sesion", cuerpo), 400, "La petición no se pudo leer.");
    }

    /** RN-57 */
    @Test
    void rechazaOtroTipoDeContenido() {
        assertError(navegador().pedirSinToken("POST", "/api/sesion", "{\"correo\":\"ana@frioandino.test\"}", "Content-Type", "text/plain"),
                400, "La petición no se pudo leer.");
    }
}
