package pe.frioandino.solicitudes.solicitudes;

import static org.assertj.core.api.Assertions.assertThat;
import static pe.frioandino.solicitudes.FormularioDePrueba.completo;
import static pe.frioandino.solicitudes.FormularioDePrueba.dia;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.stream.IntStream;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import pe.frioandino.solicitudes.ApiTest;
import pe.frioandino.solicitudes.FormularioDePrueba;
import pe.frioandino.solicitudes.Navegador;
import pe.frioandino.solicitudes.Navegador.Respuesta;

/** HU1: registrar, borradores, descartar y corregir. */
class RegistroTest extends ApiTest {

    private static final String RUTA = "/api/solicitudes";
    private static final String OBLIGATORIO = "Este dato es obligatorio.";
    private static final String SIN_PERMISO = "No tienes permiso para esta acción.";

    private Respuesta registrar(FormularioDePrueba f) {
        return como("ana").enviar("POST", RUTA, f);
    }

    private Respuesta editar(int id, FormularioDePrueba f) {
        return como("ana").enviar("PUT", RUTA + "/" + id, f);
    }

    private static FormularioDePrueba borrador() {
        return new FormularioDePrueba().con("borrador", "true").con("cliente_numero_documento", "20100000001");
    }

    private static FormularioDePrueba clienteNuevo() {
        return completo().con("cliente_numero_documento", "12345678").con("cliente_nombre", "Rosa Medina").con("cliente_sector", "Retail")
                .con("cliente_correo", "rosa@medina.test").con("cliente_telefono", "+51 (999) 111-222");
    }

    private static void assertCampo(Respuesta r, String campo, String mensaje) {
        assertInvalido(r, "Revisa los datos marcados.", campo, mensaje);
    }

    private List<String> textos(String sql) {
        return db.sql(sql).query(String.class).list();
    }

    private static List<String> motivos(JsonNode s) {
        return s.path("historial").findValuesAsText("motivo");
    }

    // ---------- Registrar ----------

    /** RN-22 y RN-50 */
    @Test
    void registraConElSiguienteCodigo() {
        Respuesta r = registrar(completo().con("observaciones", "Sin prisa"));
        assertThat(r.estado()).isEqualTo(201);
        JsonNode s = r.cuerpo();
        assertThat(s.path("codigo").asText()).isEqualTo("SOL-0013");
        assertThat(s.path("estado").asText()).isEqualTo("OPORTUNIDAD");
        assertThat(s.path("semaforo").asText()).isEqualTo("A_TIEMPO");
        assertThat(s.path("ejecutivo").path("id").asInt()).isEqualTo(1);
        assertThat(s.path("ingeniero").path("id").asInt()).isEqualTo(4);
        assertThat(s.path("marcas").toString()).isEqualTo("[\"LG\",\"Daikin\"]");
        assertThat(s.path("tipo_proyecto").asText()).isEqualTo("SUMINISTRO");
        assertThat(s.path("fecha_requerida").asText()).isEqualTo(dia(10));
        assertThat(s.path("observaciones").asText()).isEqualTo("Sin prisa");
        assertThat(s.path("documentos").findValuesAsText("nombre")).containsExactly("Plano.pdf");
        assertThat(s.path("historial")).hasSize(1);
        assertThat(textos("SELECT coalesce(estado_anterior, 'nace') FROM historial_estado WHERE solicitud_id = " + s.path("id").asLong())).containsExactly("nace");
        assertThat(como("lucia").get(RUTA).cuerpo().findValuesAsText("codigo")).containsExactly("SOL-0013", "SOL-0010");
    }

    @Test
    void unFormularioVacioTraeTodosLosErroresJuntos() {
        Respuesta r = registrar(new FormularioDePrueba().con("proyecto", " "));
        assertThat(r.estado()).isEqualTo(422);
        List<String> campos = new ArrayList<>();
        r.cuerpo().path("campos").fieldNames().forEachRemaining(campos::add);
        assertThat(campos).containsExactlyInAnyOrder("cliente_numero_documento", "cliente_nombre", "cliente_sector", "cliente_correo", "cliente_telefono",
                "proyecto", "tipo_proyecto", "tipos_oportunidad", "marcas", "ingeniero_id", "fecha_requerida", "prioridad", "asunto", "descripcion", "archivos");
        assertThat(textos("SELECT 'x' FROM solicitud")).hasSize(14);
    }

    /** RN-13 */
    @ParameterizedTest
    @ValueSource(strings = {"proyecto", "tipo_proyecto", "ingeniero_id", "fecha_requerida", "prioridad", "asunto", "descripcion", "marcas"})
    void cadaDatoObligatorioSeExige(String campo) {
        assertCampo(registrar(completo().sin(campo)), campo, OBLIGATORIO);
    }

    @Test
    void exigeUnArchivo() {
        assertCampo(registrar(completo().sin("archivos")), "archivos", "Adjunta al menos un archivo.");
        // Lo que envía un navegador cuando no se eligió ninguno.
        assertCampo(registrar(completo().sin("archivos").archivo("", "")), "archivos", "Adjunta al menos un archivo.");
    }

    /** RN-10, RN-15, RN-16, RN-17 y RN-18: también en un borrador, salvo la fecha pasada. */
    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
        "cliente_correo    | sin-arroba      | Ingresa un correo válido.",
        "cliente_telefono  | 12345           | Ingresa un teléfono válido, de 6 a 15 dígitos.",
        "cliente_telefono  | 1234567890123456 | Ingresa un teléfono válido, de 6 a 15 dígitos.",
        "cliente_sector    | Otro            | Elige un sector de la lista.",
        "prioridad         | URGENTE         | Elige una prioridad válida.",
        "tipo_proyecto     | ALQUILER        | Elige un tipo válido.",
        "evaluacion        | TAL_VEZ         | Elige una evaluación válida.",
        "marcas            | Copeland        | Elige marcas que correspondan a los tipos de oportunidad.",
        "marcas            | Otra            | Elige marcas que correspondan a los tipos de oportunidad.",
        "ingeniero_id      | 6               | Elige un ingeniero activo.",
        "ingeniero_id      | 1               | Elige un ingeniero activo.",
        "ingeniero_id      | abc             | Elige un ingeniero activo.",
        "fecha_requerida   | 2027-02-30      | Ingresa una fecha válida.",
        "fecha_requerida   | 10/02/2027      | Ingresa una fecha válida."})
    void unValorInvalidoSeRechazaSiempre(String campo, String valor, String mensaje) {
        assertCampo(registrar(completo().con(campo, valor)), campo, mensaje);
        FormularioDePrueba f = borrador().con(campo, valor);
        assertCampo(registrar(campo.equals("marcas") ? f.con("tipos_oportunidad", "VRF_VRV") : f), campo, mensaje);
    }

    @Test
    void unTipoDeOportunidadDesconocidoSeRechaza() {
        assertCampo(registrar(completo().con("tipos_oportunidad", "VRF_VRV", "OTRO")), "tipos_oportunidad", "Elige tipos válidos.");
    }

    @ParameterizedTest
    @ValueSource(strings = {"1234567", "123456789", "2010000000A", "１２３４５６７８"})
    void unDocumentoInvalidoSeRechaza(String documento) {
        assertCampo(registrar(borrador().con("cliente_numero_documento", documento)), "cliente_numero_documento",
                "Ingresa un DNI (8 dígitos) o un RUC (11 dígitos).");
    }

    @Test
    void laFechaEsDeHoyEnAdelante() {
        assertCampo(registrar(completo().con("fecha_requerida", dia(-1))), "fecha_requerida", "La fecha no puede ser anterior a hoy.");
        assertThat(registrar(completo().con("fecha_requerida", dia(0))).estado()).isEqualTo(201);
        assertThat(registrar(borrador().con("fecha_requerida", dia(-1))).estado()).isEqualTo(201);
    }

    /** RN-19 */
    @ParameterizedTest
    @CsvSource({"proyecto, 150", "asunto, 150", "descripcion, 4000", "observaciones, 2000", "motivo_descarte, 1000", "cliente_nombre, 200"})
    void largoMaximo(String campo, int maximo) {
        assertThat(registrar(clienteNuevo().con(campo, "ñ".repeat(maximo))).estado()).isEqualTo(201);
        assertCampo(registrar(clienteNuevo().con("cliente_numero_documento", "87654321").con(campo, "ñ".repeat(maximo + 1))), campo,
                "Máximo %d caracteres.".formatted(maximo));
    }

    @Test
    void losSaltosDeLineaCuentanComoUnoYElCaracterNuloSeQuita() {
        String texto = "a\r\n".repeat(1999) + "f\0i";
        JsonNode s = registrar(completo().con("descripcion", texto)).cuerpo();
        assertThat(s.path("descripcion").asText()).isEqualTo("a\n".repeat(1999) + "fi");
    }

    @Test
    void losRepetidosSeGuardanUnaVez() {
        JsonNode s = registrar(completo().con("tipos_oportunidad", "VRF_VRV", "HVAC_R", "VRF_VRV").con("marcas", "LG", "S&P", "LG")).cuerpo();
        assertThat(s.path("tipos_oportunidad").toString()).isEqualTo("[\"VRF_VRV\",\"HVAC_R\"]");
        assertThat(s.path("marcas").toString()).isEqualTo("[\"LG\",\"S&P\"]");
    }

    /** RN-56 */
    @Test
    void loQueCalculaElServidorSeIgnora() {
        JsonNode s = registrar(completo().con("codigo", "SOL-9999").con("numero", "9999").con("estado", "ADJUDICADO").con("ejecutivo_id", "2")
                .con("id", "1").con("semaforo", "VENCIDA")).cuerpo();
        assertThat(s.path("codigo").asText() + s.path("estado").asText() + s.path("ejecutivo").path("id").asText() + s.path("semaforo").asText())
                .isEqualTo("SOL-0013OPORTUNIDAD1A_TIEMPO");
    }

    /** RN-04 */
    @Test
    void soloUnEjecutivoRegistra() {
        assertError(como("diego").enviar("POST", RUTA, completo()), 403, "Solo un Ejecutivo Comercial puede registrar solicitudes.");
        assertError(como("carla").enviar("POST", RUTA, completo()), 403, "Gerencia solo puede consultar.");
    }

    /** RN-57 */
    @Test
    void unCuerpoQueNoEsFormularioResponde400() {
        assertError(como("ana").pedir("POST", RUTA, "{}"), 400, "La petición no se pudo leer.");
        assertError(como("ana").pedir("PUT", RUTA + "/13", "{}"), 400, "La petición no se pudo leer.");
    }

    /** RN-22: diez a la vez, sin códigos repetidos. */
    @Test
    void losCodigosNoSeRepiten() {
        Navegador ana = como("ana");
        List<CompletableFuture<String>> envios = IntStream.range(0, 10)
                .mapToObj(i -> CompletableFuture.supplyAsync(() -> ana.enviar("POST", RUTA, completo()).cuerpo().path("codigo").asText())).toList();
        assertThat(envios.stream().map(CompletableFuture::join).toList())
                .containsExactlyInAnyOrderElementsOf(IntStream.range(13, 23).mapToObj("SOL-%04d"::formatted).toList());
    }

    // ---------- Cliente ----------

    /** RN-12 */
    @Test
    void unClienteQueNoExisteSeCrea() {
        assertCampo(registrar(clienteNuevo().sin("cliente_nombre")), "cliente_nombre", "Es un cliente nuevo: ingresa su nombre.");
        assertCampo(registrar(clienteNuevo().sin("cliente_sector")), "cliente_sector", OBLIGATORIO);
        assertThat(textos("SELECT nombre FROM cliente WHERE numero_documento = '12345678'")).isEmpty();
        assertThat(registrar(clienteNuevo()).cuerpo().path("cliente").toString()).isEqualTo("""
            {"numero_documento":"12345678","nombre":"Rosa Medina","sector":"Retail","correo":"rosa@medina.test",\
            "telefono":"+51 (999) 111-222","origen":"NUEVO"}""");
    }

    /** RN-11 */
    @Test
    void elNombreSoloSeCorrigeSiNoVieneDelErp() {
        JsonNode erp = registrar(completo().con("cliente_nombre", "Otro ".repeat(60)).con("cliente_correo", "nuevo@santalucia.test")).cuerpo().path("cliente");
        assertThat(erp.path("nombre").asText()).isEqualTo("Clínica Santa Lucía SAC");
        assertThat(erp.path("correo").asText()).isEqualTo("nuevo@santalucia.test");
        assertThat(erp.path("telefono").asText()).isEqualTo("01 555 0101");
        assertThat(como("ana").get(RUTA + "/7").cuerpo().path("cliente").path("correo").asText()).isEqualTo("nuevo@santalucia.test");

        registrar(clienteNuevo());
        JsonNode nuevo = registrar(completo().con("cliente_numero_documento", "12345678").con("cliente_nombre", "Rosa Medina Ríos")).cuerpo().path("cliente");
        assertThat(nuevo.path("nombre").asText()).isEqualTo("Rosa Medina Ríos");
        assertThat(nuevo.path("sector").asText()).isEqualTo("Retail");
    }

    @Test
    void loQueLeFaltaAUnClienteDelErpSeCompleta() {
        FormularioDePrueba f = completo().con("cliente_numero_documento", "20100000005").con("cliente_telefono", "01 555 0105");
        assertCampo(registrar(f), "cliente_sector", OBLIGATORIO);
        assertThat(registrar(f.con("cliente_sector", "Horeca")).cuerpo().path("cliente").path("sector").asText()).isEqualTo("Horeca");
    }

    @Test
    void siDosCreanElMismoClienteALaVezQuedaUno() {
        Navegador ana = como("ana");
        var envios = Stream.generate(() -> CompletableFuture.supplyAsync(() -> ana.enviar("POST", RUTA, clienteNuevo()).estado())).limit(6).toList();
        assertThat(envios.stream().map(CompletableFuture::join)).containsOnly(201);
        assertThat(textos("SELECT nombre FROM cliente WHERE numero_documento = '12345678'")).hasSize(1);
    }

    // ---------- Descartar ----------

    /** RN-14 */
    @Test
    void seDescartaConMotivoYLlevaCodigo() {
        FormularioDePrueba f = new FormularioDePrueba().con("evaluacion", "DESCARTAR").con("cliente_numero_documento", "20100000005")
                .con("proyecto", "Bodega").con("descripcion", "Fuera de rubro");
        assertCampo(registrar(f), "motivo_descarte", OBLIGATORIO);
        JsonNode s = registrar(f.con("motivo_descarte", "No es de nuestro rubro")).cuerpo();
        assertThat(s.path("codigo").asText() + " " + s.path("estado").asText()).isEqualTo("SOL-0013 DESCARTADO");
        assertThat(motivos(s)).containsExactly("No es de nuestro rubro");
        assertThat(s.has("semaforo") || s.has("ingeniero")).isFalse();
    }

    // ---------- Borradores ----------

    @Test
    void unBorradorSoloPideElClienteYNoLlevaCodigoNiHistorial() {
        JsonNode s = registrar(borrador()).cuerpo();
        assertThat(s.path("estado").asText()).isEqualTo("BORRADOR");
        assertThat(s.has("codigo") || s.has("proyecto")).isFalse();
        assertThat(s.path("historial")).isEmpty();
        assertThat(s.path("revisiones")).isEmpty();
        assertThat(db.sql("SELECT last_value FROM solicitud_numero_seq").query(Long.class).single()).isEqualTo(13);
    }

    @Test
    void unBorradorSeEditaYLuegoSeRegistra() {
        assertThat(editar(14, borrador().con("proyecto", "Laboratorio B")).cuerpo().path("proyecto").asText()).isEqualTo("Laboratorio B");
        // Los archivos ya guardados cuentan.
        Respuesta r = editar(14, completo().sin("archivos"));
        assertThat(r.estado()).isEqualTo(200);
        assertThat(r.cuerpo().path("codigo").asText() + " " + r.cuerpo().path("estado").asText()).isEqualTo("SOL-0013 OPORTUNIDAD");
        assertThat(r.cuerpo().path("documentos")).hasSize(2);
        assertThat(textos("SELECT estado_anterior || ' ' || estado FROM historial_estado WHERE solicitud_id = 14")).containsExactly("BORRADOR OPORTUNIDAD");
    }

    @Test
    void unBorradorTambienSeDescarta() {
        JsonNode s = editar(14, completo().con("evaluacion", "DESCARTAR").con("motivo_descarte", "Se canceló")).cuerpo();
        assertThat(s.path("estado").asText()).isEqualTo("DESCARTADO");
        assertThat(motivos(s)).containsExactly("Se canceló");
    }

    /** RN-25 */
    @Test
    void soloSuDuenoEliminaUnBorrador() {
        assertError(como("bruno").pedir("DELETE", RUTA + "/14", null), 403, SIN_PERMISO);
        assertError(como("ana").pedir("DELETE", RUTA + "/13", null), 409, "La acción no está permitida en estado OPORTUNIDAD.");
        assertThat(como("ana").pedir("DELETE", RUTA + "/14", null).estado()).isEqualTo(204);
        assertError(como("ana").pedir("DELETE", RUTA + "/14", null), 404, "No existe o no puedes verla.");
        assertThat(textos("SELECT 'x' FROM documento WHERE solicitud_id = 14")).isEmpty();
    }

    // ---------- Corregir ----------

    @ParameterizedTest
    @CsvSource({"12, OPORTUNIDAD", "10, OBSERVADO"})
    void corregirDejaUnaFilaYNoCambiaElEstado(int id, String estado) {
        int antes = como("ana").get(RUTA + "/" + id).cuerpo().path("historial").size();
        String documento = id == 12 ? "20100000004" : "20100000002";
        JsonNode s = editar(id, completo().sin("archivos").con("cliente_numero_documento", documento).con("ingeniero_id", "3")).cuerpo();
        assertThat(s.path("estado").asText()).isEqualTo(estado);
        assertThat(s.path("proyecto").asText()).isEqualTo("Sala de espera");
        assertThat(s.path("historial")).hasSize(antes + 1);
        assertThat(motivos(s)).endsWith("Datos modificados");
    }

    /** RN-28 */
    @Test
    void cambiarDeClienteODeIngenieroQuedaEscrito() {
        assertThat(motivos(editar(12, completo().sin("archivos")).cuerpo()))
                .containsExactly("Datos modificados. Cliente cambiado a Clínica Santa Lucía SAC. Reasignado a Lucía Paredes");
        assertCampo(editar(3, completo().sin("archivos").con("cliente_numero_documento", "20100000002")), "cliente_numero_documento",
                "El cliente de una revisión no se puede cambiar.");
    }

    /** RN-18 */
    @Test
    void unaRegistradaConservaSuFechaVencida() {
        db.sql("UPDATE solicitud SET fecha_requerida = ?::date WHERE id = 13").param(dia(-3)).update();
        assertThat(editar(13, completo().con("fecha_requerida", dia(-3))).estado()).isEqualTo(200);
        assertCampo(editar(13, completo().con("fecha_requerida", dia(-2))), "fecha_requerida", "La fecha no puede ser anterior a hoy.");
    }

    /** RN-24 */
    @Test
    void unaRegistradaNoVuelveABorradorNiSeDescartaAlEditar() {
        assertCampo(editar(13, completo().con("borrador", "true")), "borrador", "Una solicitud registrada no puede volver a borrador.");
        assertCampo(editar(13, completo().con("evaluacion", "DESCARTAR").con("motivo_descarte", "x")), "evaluacion", "Usa la acción Descartar.");
    }

    /** RN-05, RN-06, RN-07 y RN-23. El permiso va antes que el estado, y los dos antes que los datos. */
    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
        "bruno | 13  | 403 | No tienes permiso para esta acción.", "diego | 13 | 403 | No tienes permiso para esta acción.",
        "bruno | 14  | 403 | No tienes permiso para esta acción.", "bruno | 8  | 403 | No tienes permiso para esta acción.",
        "ana   | 999 | 404 | No existe o no puedes verla.",        "ana   | 8  | 409 | La acción no está permitida en estado TRABAJANDO.",
        "ana   | 5   | 409 | La acción no está permitida en estado ADJUDICADO."})
    void quienYCuandoPuedeEditar(String usuario, int id, int estado, String mensaje) {
        assertError(como(usuario).enviar("PUT", RUTA + "/" + id, new FormularioDePrueba().con("proyecto", "x")), estado, mensaje);
    }

    /** RN-55 */
    @Test
    void dosRegistrosALaVezDelMismoBorradorDejanUnSoloCodigo() {
        Navegador ana = como("ana");
        var envios = Stream.generate(() -> CompletableFuture.supplyAsync(() -> ana.enviar("PUT", RUTA + "/14", completo()))).limit(4).toList();
        assertThat(envios.stream().map(e -> e.join().cuerpo().path("codigo").asText()).distinct()).containsExactly("SOL-0013");
        assertThat(textos("SELECT coalesce(motivo, 'registro') FROM historial_estado WHERE solicitud_id = 14 ORDER BY id"))
                .containsExactly("registro", "Datos modificados", "Datos modificados", "Datos modificados");
    }
}
