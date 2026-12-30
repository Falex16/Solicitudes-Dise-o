package pe.frioandino.solicitudes.solicitudes;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import pe.frioandino.solicitudes.ApiTest;
import pe.frioandino.solicitudes.FormularioDePrueba;
import pe.frioandino.solicitudes.Navegador;
import pe.frioandino.solicitudes.Navegador.Respuesta;

/** Atender, observar, reenviar, selección técnica, descartar y reasignar (HU3 y HU6). */
class AtencionTest extends ApiTest {

    private static final Path CARPETA = Path.of("target/uploads-pruebas");
    private static final String RUTA = "/api/solicitudes/";

    private Respuesta accion(String usuario, int id, String accion, String mas) {
        return como(usuario).pedir("POST", RUTA + id + "/acciones", "{\"accion\":\"%s\"%s}".formatted(accion, mas));
    }

    private Respuesta conMotivo(String usuario, int id, String accion, String motivo) {
        return accion(usuario, id, accion, ",\"motivo\":\"%s\"".formatted(motivo));
    }

    private Respuesta reasignar(int id, String ingeniero) {
        return accion("ana", id, "REASIGNAR", ",\"ingeniero_id\":" + ingeniero);
    }

    private Respuesta seleccion(String usuario, int id, FormularioDePrueba f) {
        return como(usuario).enviar("PUT", RUTA + id + "/seleccion", f);
    }

    private static FormularioDePrueba equipos() {
        return new FormularioDePrueba().con("asunto", "Equipos VRF").con("descripcion", "Dos condensadoras\r\ny seis evaporadoras");
    }

    private JsonNode ver(int id) {
        return como("carla").get(RUTA + id).cuerpo();
    }

    private static void assertCampo(Respuesta r, String campo, String mensaje) {
        assertInvalido(r, "Revisa los datos marcados.", campo, mensaje);
    }

    /** RN-50: 200, el estado que queda y una sola fila nueva con su usuario y su motivo. */
    private JsonNode assertHecho(JsonNode antes, Respuesta r, String estado, String usuario, String motivo) {
        assertThat(r.estado()).isEqualTo(200);
        JsonNode historial = r.cuerpo().path("historial");
        assertThat(r.cuerpo().path("estado").asText()).isEqualTo(estado);
        assertThat(historial).hasSize(antes.path("historial").size() + 1);
        JsonNode fila = historial.get(historial.size() - 1);
        assertThat(fila.path("estado").asText()).isEqualTo(estado);
        assertThat(fila.path("usuario").asText()).isEqualTo(usuario);
        assertThat(fila.path("motivo").asText(null)).isEqualTo(motivo);
        assertThat(fila.has("comentario")).isFalse();
        assertThat(db.sql("SELECT estado_anterior FROM historial_estado ORDER BY id DESC LIMIT 1").query(String.class).single())
                .isEqualTo(antes.path("estado").asText());
        return r.cuerpo();
    }

    private static List<String> archivos(JsonNode s, String origen) {
        return s.path("documentos").findParents("origen").stream().filter(d -> d.path("origen").asText().equals(origen))
                .map(d -> d.path("nombre").asText()).toList();
    }

    // ---------- Atender, observar y reenviar ----------

    /** RN-30 a RN-32: el camino completo de HU3. */
    @Test
    void seObservaSeCorrigeSeReenviaYSeAtiende() {
        JsonNode s = assertHecho(ver(13), conMotivo("diego", 13, "OBSERVAR", "  Falta el plano\\r\\nde planta  "), "OBSERVADO", "Diego Salas",
                "Falta el plano\nde planta");
        assertThat(s.path("motivo_observacion").asText()).isEqualTo("Falta el plano\nde planta");
        assertThat(como("ana").enviar("PUT", RUTA + 13, FormularioDePrueba.completo().con("ingeniero_id", "3")).estado()).isEqualTo(200);
        s = assertHecho(ver(13), accion("ana", 13, "REENVIAR", ""), "OPORTUNIDAD", "Ana Torres", null);
        assertThat(s.has("motivo_observacion")).isFalse();
        s = assertHecho(ver(13), accion("diego", 13, "ATENDER", ""), "TRABAJANDO", "Diego Salas", null);
        assertThat(s.path("acciones_permitidas").toString()).isEqualTo("[\"OBSERVAR\",\"REGISTRAR_SELECCION\"]");
    }

    @Test
    void tambienSeObservaDesdeTrabajando() {
        assertHecho(ver(8), conMotivo("diego", 8, "OBSERVAR", "Falta la altura"), "OBSERVADO", "Diego Salas", "Falta la altura");
    }

    /** RN-19, RN-31 y RN-43 */
    @ParameterizedTest
    @CsvSource({"diego, OBSERVAR", "ana, DESCARTAR"})
    void observarYDescartarExigenMotivo(String usuario, String accion) {
        assertCampo(accion(usuario, 13, accion, ""), "motivo", "Escribe el motivo.");
        assertCampo(conMotivo(usuario, 13, accion, " \\n "), "motivo", "Escribe el motivo.");
        assertCampo(conMotivo(usuario, 13, accion, "x".repeat(1001)), "motivo", "Máximo 1000 caracteres.");
        assertThat(ver(13).path("historial")).hasSize(1);
        assertThat(conMotivo(usuario, 13, accion, "x".repeat(1000)).estado()).isEqualTo(200);
    }

    // ---------- Selección técnica ----------

    /** RN-33 */
    @Test
    void laSeleccionPasaAAtendidoYLuegoSeModifica() {
        JsonNode s = assertHecho(ver(8), seleccion("diego", 8, equipos().archivo("Equipos.pdf", "x")), "ATENDIDO", "Diego Salas", null);
        assertThat(s.path("seleccion").toString())
                .isEqualTo("{\"asunto\":\"Equipos VRF\",\"descripcion\":\"Dos condensadoras\\ny seis evaporadoras\"}");
        assertThat(archivos(s, "INGENIERIA")).containsExactly("Equipos.pdf");
        assertThat(archivos(s, "COMERCIAL")).hasSize(2);
        // El archivo guardado cuenta; el nuevo se suma.
        assertHecho(s, seleccion("diego", 8, equipos().con("asunto", "Otro")), "ATENDIDO", "Diego Salas", "Selección técnica modificada");
        s = seleccion("diego", 8, equipos().archivo("Fichas.xlsx", "x")).cuerpo();
        assertThat(archivos(s, "INGENIERIA")).containsExactly("Equipos.pdf", "Fichas.xlsx");
    }

    /** RN-19, RN-20 y RN-33: todos los campos a la vez, y no se guarda nada. */
    @Test
    void laSeleccionExigeAsuntoDescripcionYArchivo() {
        Respuesta r = seleccion("diego", 8, new FormularioDePrueba().con("asunto", " "));
        assertThat(r.estado()).isEqualTo(422);
        assertThat(r.cuerpo().path("campos").toString()).isEqualTo("{\"asunto\":\"Este dato es obligatorio.\","
                + "\"descripcion\":\"Este dato es obligatorio.\",\"archivos\":\"Adjunta al menos un archivo.\"}");
        assertCampo(seleccion("diego", 8, equipos().con("asunto", "x".repeat(151)).archivo("a.pdf", "x")), "asunto", "Máximo 150 caracteres.");
        assertCampo(seleccion("diego", 8, equipos().con("descripcion", "x".repeat(4001)).archivo("a.pdf", "x")), "descripcion",
                "Máximo 4000 caracteres.");
        assertCampo(seleccion("diego", 8, equipos().archivo("a.exe", "x")), "archivos", "Solo se aceptan PDF, imágenes y archivos de Office.");
        assertThat(ver(8).path("estado").asText()).isEqualTo("TRABAJANDO");
        assertThat(ver(8).has("seleccion")).isFalse();
    }

    /** RN-35: también la cotización guardada, y los archivos del disco. */
    @Test
    void eliminarLaSeleccionBorraLoQueDependeDeElla() throws IOException {
        assertHecho(ver(7), accion("diego", 7, "ELIMINAR_SELECCION", ""), "TRABAJANDO", "Diego Salas", "Selección técnica eliminada");
        assertThat(seleccion("diego", 7, equipos().archivo("Equipos.pdf", "x")).estado()).isEqualTo(200);
        db.sql("INSERT INTO cotizacion (solicitud_id, codigo) VALUES (7, 'COT-0006')").update();
        db.sql("INSERT INTO documento (solicitud_id, nombre, ruta, origen) VALUES (7, 'c.pdf', 'cotizacion-de-prueba', 'COTIZACION')").update();
        Files.writeString(CARPETA.resolve("cotizacion-de-prueba"), "x");
        List<String> rutas = db.sql("SELECT ruta FROM documento WHERE solicitud_id = 7 AND origen <> 'COMERCIAL'").query(String.class).list();
        assertThat(rutas).hasSize(2).allSatisfy(ruta -> assertThat(CARPETA.resolve(ruta)).exists());

        JsonNode s = assertHecho(ver(7), accion("diego", 7, "ELIMINAR_SELECCION", ""), "TRABAJANDO", "Diego Salas",
                "Selección técnica y cotización guardada eliminadas");
        assertThat(s.has("seleccion") || s.has("cotizacion")).isFalse();
        assertThat(s.path("documentos").findValuesAsText("origen")).containsExactly("COMERCIAL", "COMERCIAL");
        assertThat(rutas).allSatisfy(ruta -> assertThat(CARPETA.resolve(ruta)).doesNotExist());
    }

    // ---------- Descartar y reasignar ----------

    @ParameterizedTest
    @ValueSource(ints = {13, 10, 8, 7, 6})
    void seDescartaCualquieraAbierta(int id) {
        JsonNode antes = ver(id);
        JsonNode s = assertHecho(antes, conMotivo("ana", id, "DESCARTAR", "Se canceló"), "DESCARTADO", "Ana Torres", "Se canceló");
        assertThat(s.path("acciones_permitidas")).isEmpty();
        assertThat(s.path("documentos")).isEqualTo(antes.path("documentos"));
    }

    /** RN-44: el nuevo recibe las acciones y el anterior las pierde. */
    @ParameterizedTest
    @ValueSource(ints = {13, 10, 8, 7, 6})
    void seReasignaSinCambiarElEstado(int id) {
        JsonNode antes = ver(id);
        JsonNode s = assertHecho(antes, reasignar(id, "4"), antes.path("estado").asText(), "Ana Torres", "Reasignado a Lucía Paredes");
        assertThat(s.path("ingeniero").path("id").asInt()).isEqualTo(4);
        assertThat(como("diego").get(RUTA + id).cuerpo().path("acciones_permitidas")).isEmpty();
        if (id == 13) {
            assertError(accion("diego", id, "ATENDER", ""), 403, "No tienes permiso para esta acción.");
            assertThat(accion("lucia", id, "ATENDER", "").estado()).isEqualTo(200);
        }
    }

    /** RN-17 y RN-44: 6 está inactivo y 2 es Ejecutivo. */
    @ParameterizedTest
    @CsvSource({"6, Elige un ingeniero activo.", "2, Elige un ingeniero activo.", "999, Elige un ingeniero activo.",
        "null, Elige un ingeniero activo.", "3, Ya es el responsable."})
    void reasignarExigeOtroIngenieroActivo(String ingeniero, String mensaje) {
        assertCampo(reasignar(13, ingeniero), "ingeniero_id", mensaje);
    }

    // ---------- Permisos, estados y peticiones mal formadas ----------

    /** RN-03, RN-05, RN-07 y RN-30. El permiso va antes que el estado, y los dos antes que los datos. */
    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
        "lucia | 13  | ATENDER            | 403 | No tienes permiso para esta acción.", "ana   | 13 | ATENDER  | 403 | No tienes permiso para esta acción.",
        "diego | 10  | REENVIAR           | 403 | No tienes permiso para esta acción.", "bruno | 10 | REENVIAR | 403 | No tienes permiso para esta acción.",
        "bruno | 13  | DESCARTAR          | 403 | No tienes permiso para esta acción.", "diego | 13 | REASIGNAR | 403 | No tienes permiso para esta acción.",
        "ana   | 7   | ELIMINAR_SELECCION | 403 | No tienes permiso para esta acción.", "bruno | 14 | DESCARTAR | 403 | No tienes permiso para esta acción.",
        "carla | 13  | DESCARTAR          | 403 | Gerencia solo puede consultar.",      "ana   | 999 | REENVIAR | 404 | No existe o no puedes verla.",
        "diego | 8   | ATENDER            | 409 | La acción no está permitida en estado TRABAJANDO.",
        "diego | 7   | OBSERVAR           | 409 | La acción no está permitida en estado ATENDIDO.",
        "diego | 6   | ELIMINAR_SELECCION | 409 | La acción no está permitida en estado ENVIADO.",
        "ana   | 13  | REENVIAR           | 409 | La acción no está permitida en estado OPORTUNIDAD.",
        "ana   | 14  | DESCARTAR          | 409 | La acción no está permitida en estado BORRADOR.",
        "ana   | 5   | DESCARTAR          | 409 | La acción no está permitida en estado ADJUDICADO.",
        "ana   | 4   | REASIGNAR          | 409 | La acción no está permitida en estado PERDIDO.",
        "ana   | 2   | REASIGNAR          | 409 | La acción no está permitida en estado REVISION.",
        "ana   | 1   | DESCARTAR          | 409 | La acción no está permitida en estado DESCARTADO."})
    void quienYCuandoPuede(String usuario, int id, String accion, int estado, String mensaje) {
        int filas = db.sql("SELECT count(*) FROM historial_estado").query(Integer.class).single();
        assertError(accion(usuario, id, accion, ""), estado, mensaje);
        assertThat(db.sql("SELECT count(*) FROM historial_estado").query(Integer.class).single()).isEqualTo(filas);
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
        "lucia | 8   | 403 | No tienes permiso para esta acción.", "ana   | 8  | 403 | No tienes permiso para esta acción.",
        "carla | 8   | 403 | Gerencia solo puede consultar.",      "diego | 999 | 404 | No existe o no puedes verla.",
        "diego | 13  | 409 | La acción no está permitida en estado OPORTUNIDAD.",
        "diego | 6   | 409 | La acción no está permitida en estado ENVIADO."})
    void quienYCuandoPuedeGuardarLaSeleccion(String usuario, int id, int estado, String mensaje) {
        assertError(seleccion(usuario, id, new FormularioDePrueba().con("asunto", "x")), estado, mensaje);
    }

    /** Las que tienen su propia ruta tampoco valen aquí. Va antes que el permiso. */
    @ParameterizedTest
    @ValueSource(strings = {"{\"accion\":\"EDITAR\"}", "{\"accion\":\"COTIZAR\"}", "{\"accion\":\"atender\"}", "{\"accion\":null}", "{}"})
    void unaAccionDesconocidaEs422(String cuerpo) {
        assertCampo(como("bruno").pedir("POST", RUTA + "13/acciones", cuerpo), "accion", "Acción desconocida.");
        assertError(como("bruno").pedir("POST", RUTA + "999/acciones", cuerpo), 404, "No existe o no puedes verla.");
    }

    /** RN-57 */
    @ParameterizedTest
    @ValueSource(strings = {"{", "null", "[]", "{\"accion\":\"REASIGNAR\",\"ingeniero_id\":\"abc\"}", "{\"accion\":\"REASIGNAR\",\"ingeniero_id\":4.5}"})
    void unCuerpoIlegibleEs400(String cuerpo) {
        assertError(como("ana").pedir("POST", RUTA + "13/acciones", cuerpo), 400, "La petición no se pudo leer.");
    }

    @Test
    void laSeleccionSoloLlegaComoFormulario() {
        assertError(como("diego").pedir("PUT", RUTA + "8/seleccion", "{}"), 400, "La petición no se pudo leer.");
    }

    /** RN-55 */
    @Test
    void siSeAtiendeVariasVecesALaVezSoloUnaProcede() {
        Navegador diego = como("diego");
        var envios = Stream.generate(() -> CompletableFuture.supplyAsync(
                () -> diego.pedir("POST", RUTA + "13/acciones", "{\"accion\":\"ATENDER\"}").estado())).limit(4).toList();
        assertThat(envios.stream().map(CompletableFuture::join)).containsExactlyInAnyOrder(200, 409, 409, 409);
        assertThat(ver(13).path("historial")).hasSize(2);
    }

    /** RN-55: si falla el historial, la selección, el estado y el archivo también se deshacen. */
    @Test
    void siFallaElHistorialNoQuedaNadaAMedias() throws IOException {
        Navegador diego = como("diego");
        long antes;
        try (var lista = Files.list(CARPETA)) {
            antes = lista.count();
        }
        db.sql("ALTER TABLE historial_estado RENAME TO oculta").update();
        try {
            assertThat(diego.enviar("PUT", RUTA + "8/seleccion", equipos().archivo("Equipos.pdf", "x")).estado()).isEqualTo(500);
            assertThat(diego.pedir("POST", RUTA + "7/acciones", "{\"accion\":\"ELIMINAR_SELECCION\"}").estado()).isEqualTo(500);
        } finally {
            db.sql("ALTER TABLE oculta RENAME TO historial_estado").update();
        }
        try (var lista = Files.list(CARPETA)) {
            assertThat(lista.count()).isEqualTo(antes);
        }
        assertThat(ver(8).path("estado").asText()).isEqualTo("TRABAJANDO");
        assertThat(ver(7).path("estado").asText()).isEqualTo("ATENDIDO");
        assertThat(archivos(ver(7), "INGENIERIA")).hasSize(1);
    }
}
