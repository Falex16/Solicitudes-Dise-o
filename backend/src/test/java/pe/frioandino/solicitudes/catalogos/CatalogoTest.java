package pe.frioandino.solicitudes.catalogos;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import pe.frioandino.solicitudes.ApiTest;

class CatalogoTest extends ApiTest {

    /** Todos los roles los consultan (docs/backend/01-reglas-y-permisos.md §4). */
    @ParameterizedTest
    @ValueSource(strings = {"ana", "diego", "carla"})
    void devuelveSectoresMarcasEIngenieros(String usuario) {
        var n = como(usuario);
        assertThat(n.get("/api/sectores").cuerpo().toString()).isEqualTo("""
            ["Administrador","Alimentos","Arquitectura","Automotriz","Banco","Cliente Final","Constructora","Educación","Horeca",\
            "Industria","Ingeniería","Inmobiliaria","Instalador","Mina","Retail","Salud","Transporte"]""");
        assertThat(n.get("/api/marcas").cuerpo().toString()).isEqualTo("""
            [{"nombre":"LG","tipos_oportunidad":["VRF_VRV","HVAC_R"]},{"nombre":"Midea","tipos_oportunidad":["VRF_VRV","HVAC_R"]},\
            {"nombre":"Daikin","tipos_oportunidad":["VRF_VRV","HVAC_R"]},{"nombre":"S&P","tipos_oportunidad":["VENTILACION_MECANICA","HVAC_R"]},\
            {"nombre":"Elgin","tipos_oportunidad":["REFRIGERACION","HVAC_R"]},{"nombre":"Copeland","tipos_oportunidad":["REFRIGERACION","HVAC_R"]}]""");
        assertThat(n.get("/api/ingenieros").cuerpo().toString()).isEqualTo("""
            [{"id":3,"nombre":"Diego Salas","rol":"INGENIERO"},{"id":4,"nombre":"Lucía Paredes","rol":"INGENIERO"}]""");
    }

    /** RN-17: un ingeniero inactivo no se puede elegir. */
    @Test
    void unIngenieroDesactivadoDejaDeAparecer() {
        db.sql("UPDATE usuario SET activo = false WHERE id = 4").update();
        assertThat(como("ana").get("/api/ingenieros").cuerpo()).hasSize(1);
    }
}
