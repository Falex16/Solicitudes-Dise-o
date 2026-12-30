package pe.frioandino.solicitudes.clientes;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import pe.frioandino.solicitudes.ApiTest;

class ClienteTest extends ApiTest {

    @Test
    void devuelveElCliente() {
        assertThat(como("ana").get("/api/clientes/20100000001").cuerpo().toString()).isEqualTo("""
            {"numero_documento":"20100000001","nombre":"Clínica Santa Lucía SAC","sector":"Salud","correo":"compras@santalucia.test",\
            "telefono":"01 555 0101","origen":"ERP"}""");
    }

    @Test
    void omiteLosDatosQueFaltan() {
        assertThat(como("diego").get("/api/clientes/20100000005").cuerpo().toString()).isEqualTo("""
            {"numero_documento":"20100000005","nombre":"Hotel Costa Serena SAC","correo":"compras@costaserena.test","origen":"ERP"}""");
    }

    /** RN-07 */
    @ParameterizedTest
    @ValueSource(strings = {"20999999991", "12345678"})
    void noExiste(String documento) {
        assertError(como("ana").get("/api/clientes/" + documento), 404, "El cliente no existe en el ERP.");
    }

    /** RN-10 */
    @ParameterizedTest
    @ValueSource(strings = {"1234567", "123456789", "2010000000A", "201000000011", "12345678%20", "'%20OR%201=1"})
    void documentoMalEscrito(String documento) {
        assertInvalido(como("ana").get("/api/clientes/" + documento), "Revisa los datos marcados.", "numero_documento",
                "Ingresa un DNI (8 dígitos) o un RUC (11 dígitos).");
    }
}
