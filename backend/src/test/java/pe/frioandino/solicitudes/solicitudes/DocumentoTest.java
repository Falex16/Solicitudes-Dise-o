package pe.frioandino.solicitudes.solicitudes;

import static org.assertj.core.api.Assertions.assertThat;
import static pe.frioandino.solicitudes.FormularioDePrueba.completo;

import com.fasterxml.jackson.databind.JsonNode;
import java.io.IOException;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import pe.frioandino.solicitudes.ApiTest;
import pe.frioandino.solicitudes.FormularioDePrueba;
import pe.frioandino.solicitudes.Navegador.Respuesta;

/** Archivos: subir, descargar y quitar (RN-20, RN-21, RN-26 y RN-27). */
class DocumentoTest extends ApiTest {

    private static final Path CARPETA = Path.of("target/uploads-pruebas");
    private static final int MB = 1024 * 1024;

    private Respuesta registrar(FormularioDePrueba f) {
        return como("ana").enviar("POST", "/api/solicitudes", f);
    }

    private Respuesta quitar(String usuario, long id) {
        return como(usuario).pedir("DELETE", "/api/documentos/" + id, null);
    }

    private long documento(int solicitud, String origen) {
        return db.sql("SELECT min(id) FROM documento WHERE solicitud_id = ? AND origen = ?").params(solicitud, origen).query(Long.class).single();
    }

    private static long enDisco() throws IOException {
        try (var archivos = Files.list(CARPETA)) {
            return archivos.count();
        }
    }

    private static void assertArchivos(Respuesta r, String mensaje) {
        assertInvalido(r, "Revisa los datos marcados.", "archivos", mensaje);
    }

    @ParameterizedTest
    @ValueSource(strings = {"a.pdf", "a.PNG", "a.jpg", "a.jpeg", "a.webp", "a.doc", "a.docx", "a.xls", "a.xlsx", "a.ppt", "a.Pptx"})
    void aceptaLasExtensionesDeLaRegla(String nombre) {
        assertThat(registrar(completo().sin("archivos").archivo(nombre, "x")).estado()).isEqualTo(201);
    }

    @ParameterizedTest
    @ValueSource(strings = {"a.exe", "a.pdf.html", "pdf", "a.svg", "a.docm"})
    void rechazaLasDemas(String nombre) {
        assertArchivos(registrar(completo().archivo(nombre, "x")), "Solo se aceptan PDF, imágenes y archivos de Office.");
    }

    @Test
    void limitesDeCantidadPesoYNombre() {
        FormularioDePrueba diez = completo();
        for (int i = 1; i < 10; i++) diez.archivo("a%d.pdf".formatted(i), "x");
        assertThat(registrar(diez).cuerpo().path("documentos")).hasSize(10);
        assertArchivos(registrar(diez.archivo("a10.pdf", "x")), "Máximo 10 archivos por envío.");
        assertThat(registrar(completo().archivo("a.pdf", new byte[10 * MB])).estado()).isEqualTo(201);
        assertArchivos(registrar(completo().archivo("a.pdf", new byte[10 * MB + 1])), "Cada archivo puede pesar hasta 10 MB.");
        assertThat(registrar(completo().archivo("ñ".repeat(251) + ".pdf", "x")).estado()).isEqualTo(201);
        assertArchivos(registrar(completo().archivo("ñ".repeat(252) + ".pdf", "x")), "El nombre de cada archivo puede tener hasta 255 caracteres.");
    }

    /** RN-21: el límite de la regla, el de Spring y el de cantidad de partes. En los tres llega la respuesta. */
    @Test
    void masDe50MbResponde413() {
        String mensaje = "El envío supera 50 MB en total. Adjunta los archivos en partes.";
        FormularioDePrueba justo = completo().sin("archivos");
        for (int i = 0; i < 5; i++) justo.archivo("a.pdf", new byte[10 * MB]);
        assertThat(registrar(justo).estado()).isEqualTo(201);
        assertError(registrar(justo.archivo("b.pdf", "x")), 413, mensaje);
        assertError(registrar(completo().archivo("a.pdf", new byte[60 * MB])), 413, mensaje);
        assertError(como("ana").enviar("PUT", "/api/solicitudes/999", completo().archivo("a.pdf", new byte[60 * MB])), 413, mensaje);
        FormularioDePrueba muchos = completo();
        for (int i = 0; i < 60; i++) muchos.archivo("a.pdf", "x");
        assertError(registrar(muchos), 413, mensaje);
    }

    @Test
    void seDescargaIgualConSuNombre() {
        JsonNode s = registrar(completo().sin("archivos").archivo("Plano ñandú 1.pdf", "contenido ñ")).cuerpo();
        Respuesta r = como("carla").get("/api/documentos/" + s.path("documentos").get(0).path("id").asLong());
        assertThat(r.estado()).isEqualTo(200);
        assertThat(r.http().body()).isEqualTo("contenido ñ");
        assertThat(r.http().headers().firstValue("Content-Type")).contains("application/octet-stream");
        assertThat(r.http().headers().firstValue("X-Content-Type-Options")).contains("nosniff");
        String cabecera = r.http().headers().firstValue("Content-Disposition").orElseThrow();
        assertThat(cabecera).startsWith("attachment;");
        assertThat(URLDecoder.decode(cabecera.substring(cabecera.indexOf("UTF-8''") + 7), StandardCharsets.UTF_8)).isEqualTo("Plano ñandú 1.pdf");
    }

    /** Con todos los valores de byte: nada lo lee como texto ni le cambia los saltos de línea. */
    @Test
    void loSubidoSeDescargaIdenticoByteABytes() {
        byte[] original = new byte[300_000];
        for (int i = 0; i < original.length; i++) original[i] = (byte) (i * 31 + i / 256);
        JsonNode s = registrar(completo().sin("archivos").archivo("Medidas.xlsx", original)).cuerpo();
        assertThat(como("diego").descargar("/api/documentos/" + s.path("documentos").get(0).path("id").asLong())).isEqualTo(original);
    }

    /** El nombre solo se guarda en la base: en el disco se usa un UUID. */
    @Test
    void unNombreConRutasNoSaleDeLaCarpeta() {
        JsonNode s = registrar(completo().sin("archivos").archivo("../../fuera.pdf", "x")).cuerpo();
        String ruta = db.sql("SELECT ruta FROM documento WHERE solicitud_id = ?").param(s.path("id").asLong()).query(String.class).single();
        assertThat(ruta).matches("[0-9a-f-]{36}");
        assertThat(CARPETA.resolve(ruta)).exists();
        assertThat(CARPETA.resolve("../../fuera.pdf")).doesNotExist();
    }

    @Test
    void elArchivoDeUnBorradorSoloLoVeSuDueno() {
        long id = documento(14, "COMERCIAL");
        assertThat(como("ana").get("/api/documentos/" + id).estado()).isEqualTo(200);
        for (String usuario : new String[] {"bruno", "diego", "carla"})
            assertError(como(usuario).get("/api/documentos/" + id), 404, "No existe o no puedes verla.");
        assertError(como("ana").get("/api/documentos/999"), 404, "No existe o no puedes verla.");
    }

    @Test
    void siFaltaElArchivoEnElDiscoResponde404() throws IOException {
        long id = documento(13, "COMERCIAL");
        Files.delete(CARPETA.resolve(db.sql("SELECT ruta FROM documento WHERE id = ?").param(id).query(String.class).single()));
        assertError(como("ana").get("/api/documentos/" + id), 404, "No existe o no puedes verla.");
    }

    /** RN-26 y RN-50 */
    @Test
    void quitarUnArchivoQuedaEscritoYNoSeQuitaElUnico() throws IOException {
        long id = documento(13, "COMERCIAL");
        long antes = enDisco();
        assertThat(quitar("ana", id).estado()).isEqualTo(204);
        assertThat(enDisco()).isEqualTo(antes - 1);
        JsonNode s = como("ana").get("/api/solicitudes/13").cuerpo();
        assertThat(s.path("historial").findValuesAsText("motivo")).containsExactly("Archivo eliminado: Plano_general.pdf");
        assertThat(s.path("estado").asText()).isEqualTo("OPORTUNIDAD");
        assertError(quitar("ana", id), 404, "No existe o no puedes verla.");
        assertError(quitar("ana", documento(13, "COMERCIAL")), 409, "Es el único archivo: adjunta otro antes de eliminarlo.");
        assertError(quitar("diego", documento(7, "INGENIERIA")), 409, "Es el único archivo: adjunta otro antes de eliminarlo.");
    }

    @Test
    void deUnBorradorSeQuitanTodosSinHistorial() {
        assertThat(quitar("ana", documento(14, "COMERCIAL")).estado()).isEqualTo(204);
        assertThat(quitar("ana", documento(14, "COMERCIAL")).estado()).isEqualTo(204);
        assertThat(como("ana").get("/api/solicitudes/14").cuerpo().path("historial")).isEmpty();
    }

    /** RN-27 */
    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
        "bruno | 13 | COMERCIAL  | 403 | No tienes permiso para esta acción.", "diego | 13 | COMERCIAL | 403 | No tienes permiso para esta acción.",
        "bruno | 14 | COMERCIAL  | 403 | No tienes permiso para esta acción.", "ana   | 7  | INGENIERIA | 403 | No tienes permiso para esta acción.",
        "ana   | 8  | COMERCIAL  | 409 | La acción no está permitida en estado TRABAJANDO.",
        "diego | 6  | INGENIERIA | 409 | La acción no está permitida en estado ENVIADO.",
        "ana   | 6  | COTIZACION | 409 | La acción no está permitida en estado ENVIADO."})
    void quienYCuandoPuedeQuitar(String usuario, int solicitud, String origen, int estado, String mensaje) {
        assertError(quitar(usuario, documento(solicitud, origen)), estado, mensaje);
    }

    @Test
    void eliminarUnBorradorBorraSusArchivos() throws IOException {
        long antes = enDisco();
        assertThat(como("ana").pedir("DELETE", "/api/solicitudes/14", null).estado()).isEqualTo(204);
        assertThat(enDisco()).isEqualTo(antes - 2);
    }

    /** RN-55: si algo falla después de escribir el archivo, no queda nada. */
    @Test
    void siFallaAlGuardarNoQuedanFilasNiArchivos() throws IOException {
        var ana = como("ana");
        long antes = enDisco();
        db.sql("ALTER TABLE historial_estado RENAME TO oculta").update();
        try {
            assertThat(ana.enviar("POST", "/api/solicitudes", completo()).estado()).isEqualTo(500);
        } finally {
            db.sql("ALTER TABLE oculta RENAME TO historial_estado").update();
        }
        assertThat(enDisco()).isEqualTo(antes);
        assertThat(db.sql("SELECT count(*) FROM solicitud").query(Integer.class).single()).isEqualTo(14);
    }
}
