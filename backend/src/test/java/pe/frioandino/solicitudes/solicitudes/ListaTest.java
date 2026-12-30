package pe.frioandino.solicitudes.solicitudes;

import static org.assertj.core.api.Assertions.assertThat;
import static pe.frioandino.solicitudes.FormularioDePrueba.dia;

import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import pe.frioandino.solicitudes.ApiTest;
import pe.frioandino.solicitudes.Navegador.Respuesta;

/** HU2: lista y detalle con los datos ficticios. */
class ListaTest extends ApiTest {

    private static final String LISTA = "/api/solicitudes";

    /** RN-06, RN-52 y RN-53: ids en el orden recibido. */
    @ParameterizedTest
    @CsvSource(delimiter = '|', nullValues = "-", value = {
        "ana    | -                                      | 13 12 10 9 8 7 6 5 4 3 2 1",
        "bruno  | -                                      | 11",
        "diego  | -                                      | 13 12 10 9 8 7 6 5 4 3 2 1",
        "lucia  | -                                      | 11",
        "carla  | -                                      | 13 12 11 10 9 8 7 6 5 4 3 2 1",
        "carla  | ?alcance=MIAS                          | ''",
        "bruno  | ?alcance=TODAS                         | 13 12 11 10 9 8 7 6 5 4 3 2 1",
        "ana    | ?estado=BORRADOR                       | 14",
        "bruno  | ?estado=BORRADOR&alcance=TODAS         | ''",
        "carla  | ?estado=BORRADOR                       | ''",
        "diego  | ?estado=BORRADOR&alcance=TODAS         | ''",
        "ana    | ?estado=TRABAJANDO&estado=OBSERVADO    | 10 9 8",
        "ana    | ?tipo=REFRIGERACION                    | 10 9 4",
        "ana    | ?q=sol-0002                            | 3 2",
        "ana    | ?q=CL%C3%8DNICA                        | 13 7 3 2",
        "ana    | ?q=%20quir%C3%B3fanos%20               | 13",
        "ana    | ?q=%25                                 | ''",
        "ana    | ?q=x'%20OR%201=1%20--                  | ''",
        "ana    | ?q=_                                   | ''",
        "ana    | ?q=%5C                                 | ''",
        "ana    | ?q=cl%C3%ADnica&estado=ATENDIDO&tipo=VRF_VRV | 7",
        "ana    | ?q=&tipo=&estado=&alcance=             | 13 12 10 9 8 7 6 5 4 3 2 1"})
    void listaSegunElUsuarioYLosFiltros(String usuario, String filtros, String ids) {
        Respuesta r = como(usuario).get(LISTA + (filtros == null ? "" : filtros));
        assertThat(r.estado()).isEqualTo(200);
        assertThat(String.join(" ", ids(r))).isEqualTo(ids);
    }

    private static List<String> ids(Respuesta r) {
        var ids = new ArrayList<String>();
        r.cuerpo().forEach(s -> ids.add(s.path("id").asText()));
        return ids;
    }

    @ParameterizedTest
    @CsvSource({"tipo, OTRO", "estado, ABIERTO", "alcance, TODOS"})
    void unFiltroDesconocidoSeRechaza(String filtro, String valor) {
        assertInvalido(como("ana").get(LISTA + "?" + filtro + "=" + valor), "Revisa los datos marcados.", filtro, "Valor desconocido.");
    }

    /** El objeto completo: ni más ni menos campos que SolicitudResumen. */
    @Test
    void elResumenTieneLosCamposDelContrato() {
        assertThat(como("ana").get(LISTA + "?q=SOL-0002-R2").cuerpo().toString()).isEqualTo("""
            [{"id":3,"codigo":"SOL-0002-R2","proyecto":"Farmacia central","cliente_nombre":"Clínica Santa Lucía SAC",\
            "tipos_oportunidad":["VRF_VRV"],"estado":"OPORTUNIDAD","prioridad":"ALTA","fecha_requerida":"%s","semaforo":"A_TIEMPO",\
            "ingeniero":{"id":3,"nombre":"Diego Salas","rol":"INGENIERO"}}]""".formatted(dia(6)));
    }

    /** RN-51, con los límites: ayer, hoy, 2 y 3 días. */
    @ParameterizedTest
    @CsvSource(nullValues = "-", value = {"-1, OPORTUNIDAD, VENCIDA", "0, OPORTUNIDAD, POR_VENCER", "2, OPORTUNIDAD, POR_VENCER",
        "3, OPORTUNIDAD, A_TIEMPO", "-1, DESCARTADO, -", "-1, REVISION, -", "-1, BORRADOR, -"})
    void semaforo(int dias, String estado, String esperado) {
        long id = estado.equals("BORRADOR") ? 14 : 13;
        db.sql("UPDATE solicitud SET estado = ?, fecha_requerida = ?::date WHERE id = ?").params(estado, dia(dias), id).update();
        assertThat(como("ana").get(LISTA + "/" + id).cuerpo().path("semaforo").asText(null)).isEqualTo(esperado);
    }

    @Test
    void elDetalleTraeTodoLoGuardado() {
        var s = como("ana").get(LISTA + "/6").cuerpo();
        assertThat(s.path("codigo").asText()).isEqualTo("SOL-0005");
        assertThat(s.path("cliente").toString()).isEqualTo("""
            {"numero_documento":"20100000004","nombre":"Universidad del Pacífico Sur","sector":"Educación",\
            "correo":"infraestructura@pacificosur.test","telefono":"01 555 0104","origen":"ERP"}""");
        assertThat(s.path("ejecutivo").toString()).isEqualTo("{\"id\":1,\"nombre\":\"Ana Torres\",\"rol\":\"EJECUTIVO\"}");
        assertThat(s.path("seleccion").path("asunto").asText()).isEqualTo("Selección de equipos");
        assertThat(s.path("cotizacion").path("codigo").asText()).isEqualTo("COT-0005");
        assertThat(s.path("cotizacion").path("monto_centimos").isIntegralNumber()).isTrue();
        assertThat(s.path("cotizacion").path("monto_centimos").asLong()).isEqualTo(4850000);
        assertThat(s.path("cotizacion").path("fecha_envio").asText()).matches("\\d{4}-\\d\\d-\\d\\dT14:30:00Z");
        assertThat(s.path("documentos").findValuesAsText("origen")).containsExactly("COMERCIAL", "COMERCIAL", "INGENIERIA", "COTIZACION");
        assertThat(s.path("historial").findValuesAsText("estado")).containsExactly("OPORTUNIDAD", "TRABAJANDO", "ATENDIDO", "ENVIADO");
        assertThat(s.path("historial").findValuesAsText("usuario")).containsExactly("Ana Torres", "Diego Salas", "Diego Salas", "Ana Torres");
        assertThat(s.toString()).doesNotContain("ruta", "null");
    }

    @Test
    void elDetalleTraeTodasSusRevisiones() {
        for (int id : new int[] {2, 3})
            assertThat(como("diego").get(LISTA + "/" + id).cuerpo().path("revisiones").findValuesAsText("codigo")).containsExactly("SOL-0002", "SOL-0002-R2");
    }

    /** RN-54 */
    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
        "ana   | 14 | EDITAR ELIMINAR_BORRADOR", "ana   | 13 | EDITAR DESCARTAR REASIGNAR", "ana   | 10 | EDITAR REENVIAR DESCARTAR REASIGNAR",
        "ana   | 8  | DESCARTAR REASIGNAR", "ana   | 7  | COTIZAR DESCARTAR REASIGNAR", "ana   | 6  | REGISTRAR_RESULTADO DESCARTAR REASIGNAR",
        "ana   | 5  | ''", "ana   | 11 | ''", "diego | 13 | ATENDER OBSERVAR", "diego | 8  | OBSERVAR REGISTRAR_SELECCION",
        "diego | 7  | MODIFICAR_SELECCION ELIMINAR_SELECCION", "diego | 10 | ''", "diego | 11 | ''", "lucia | 13 | ''", "carla | 13 | ''"})
    void accionesPermitidas(String usuario, int id, String acciones) {
        var permitidas = new ArrayList<String>();
        como(usuario).get(LISTA + "/" + id).cuerpo().path("acciones_permitidas").forEach(a -> permitidas.add(a.asText()));
        assertThat(String.join(" ", permitidas)).isEqualTo(acciones);
    }

    /** RN-06 y RN-07: un borrador ajeno responde igual que uno que no existe. */
    @ParameterizedTest
    @CsvSource({"bruno, 14", "diego, 14", "carla, 14", "ana, 999"})
    void loQueNoPuedesVerNoExiste(String usuario, int id) {
        assertError(como(usuario).get(LISTA + "/" + id), 404, "No existe o no puedes verla.");
    }

    @Test
    void unIdQueNoEsNumeroResponde400() {
        assertError(como("ana").get(LISTA + "/abc"), 400, "La petición no se pudo leer.");
    }
}
