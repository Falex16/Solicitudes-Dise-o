package pe.frioandino.solicitudes;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.dao.DataIntegrityViolationException;

/** Migraciones V1 y V2: catálogos y restricciones de docs/backend/03-modelo-datos.md §2. */
class EsquemaTest extends BaseDePruebas {

    /** Solicitud 1 en OPORTUNIDAD con un tipo y un archivo; solicitud 2 en BORRADOR. */
    @BeforeEach
    void datos() {
        db.sql("""
            INSERT INTO usuario (nombre, correo, rol) VALUES ('Ana', 'ana@prueba.test', 'EJECUTIVO'), ('Diego', 'diego@prueba.test', 'INGENIERO');
            INSERT INTO cliente (numero_documento, nombre, origen) VALUES ('20100000001', 'Cliente', 'ERP');
            INSERT INTO solicitud (numero, estado, cliente_id, ejecutivo_id, ingeniero_id, proyecto, asunto, descripcion, tipo_proyecto, prioridad, fecha_requerida)
              VALUES (1, 'OPORTUNIDAD', 1, 1, 2, 'P', 'A', 'D', 'SUMINISTRO', 'ALTA', '2027-01-31');
            INSERT INTO solicitud (estado, cliente_id, ejecutivo_id) VALUES ('BORRADOR', 1, 1);
            INSERT INTO solicitud_tipo (solicitud_id, tipo_oportunidad) VALUES (1, 'VRF_VRV'), (2, 'VRF_VRV');
            INSERT INTO solicitud_marca (solicitud_id, marca) VALUES (1, 'LG'), (2, 'LG');
            INSERT INTO documento (solicitud_id, nombre, ruta, origen) VALUES (1, 'a.pdf', 'r1', 'COMERCIAL'), (2, 'b.pdf', 'r2', 'COMERCIAL');
            """).update();
    }

    @Test
    void lasTresMigracionesSeAplicanDesdeCero() {
        assertThat(textos("SELECT version FROM flyway_schema_history WHERE success ORDER BY installed_rank")).containsExactly("1", "2", "3");
    }

    @Test
    void losCatalogosTienenElContenidoYElOrdenDeLaSpec() {
        assertThat(textos("SELECT nombre FROM sector ORDER BY id")).containsExactly("Administrador", "Alimentos", "Arquitectura",
                "Automotriz", "Banco", "Cliente Final", "Constructora", "Educación", "Horeca", "Industria", "Ingeniería",
                "Inmobiliaria", "Instalador", "Mina", "Retail", "Salud", "Transporte");
        assertThat(textos("SELECT codigo || '=' || nombre FROM tipo_oportunidad ORDER BY id")).containsExactly("VRF_VRV=VRF / VRV",
                "VENTILACION_MECANICA=Ventilación Mecánica", "REFRIGERACION=Refrigeración", "HVAC_R=HVAC-R");
        assertThat(textos("""
            SELECT m.nombre || '=' || string_agg(t.tipo_oportunidad, ',' ORDER BY t.id)
            FROM marca m JOIN marca_tipo t ON t.marca = m.nombre GROUP BY m.id ORDER BY m.id""")).containsExactly(
                "LG=VRF_VRV,HVAC_R", "Midea=VRF_VRV,HVAC_R", "Daikin=VRF_VRV,HVAC_R", "S&P=VENTILACION_MECANICA,HVAC_R",
                "Elgin=REFRIGERACION,HVAC_R", "Copeland=REFRIGERACION,HVAC_R");
    }

    @ParameterizedTest(name = "RN-22: número {0}, revisión {1} = {2}")
    @CsvSource({"12, 1, SOL-0012", "9999, 2, SOL-9999-R2", "10000, 1, SOL-10000", "12345, 10, SOL-12345-R10"})
    void elCodigoSeGenera(int numero, int revision, String codigo) {
        db.sql("UPDATE solicitud SET numero = ?, numero_revision = ? WHERE id = 1").params(numero, revision).update();
        assertThat(textos("SELECT codigo FROM solicitud WHERE id = 1")).containsExactly(codigo);
        assertThat(textos("SELECT coalesce(codigo, 'sin código') FROM solicitud WHERE id = 2")).containsExactly("sin código");
    }

    @Test
    void alBorrarUnBorradorSeBorranSusDatos() {
        db.sql("DELETE FROM solicitud WHERE id = 2").update();
        for (String tabla : List.of("solicitud_tipo", "solicitud_marca", "documento")) {
            assertThat(textos("SELECT solicitud_id::text FROM " + tabla)).as(tabla).containsExactly("1");
        }
    }

    @ParameterizedTest(name = "{0}")
    @CsvSource(delimiter = '|', textBlock = """
        usuario_rol_check                      | INSERT INTO usuario (nombre, correo, rol) VALUES ('X', 'x@prueba.test', 'ADMIN')
        usuario_correo_key                     | INSERT INTO usuario (nombre, correo, rol) VALUES ('X', 'ana@prueba.test', 'GERENCIA')
        cliente_numero_documento_check         | INSERT INTO cliente (numero_documento, nombre, origen) VALUES ('123456789', 'X', 'ERP')
        cliente_numero_documento_key           | INSERT INTO cliente (numero_documento, nombre, origen) VALUES ('20100000001', 'X', 'NUEVO')
        cliente_origen_check                   | UPDATE cliente SET origen = 'OTRO'
        cliente_sector_fkey                    | UPDATE cliente SET sector = 'Otro'
        solicitud_estado_check                 | UPDATE solicitud SET estado = 'OTRO' WHERE id = 1
        solicitud_numero_check                 | UPDATE solicitud SET estado = 'BORRADOR' WHERE id = 1
        solicitud_numero_check                 | UPDATE solicitud SET estado = 'DESCARTADO' WHERE id = 2
        solicitud_completa_check               | UPDATE solicitud SET fecha_requerida = NULL WHERE id = 1
        solicitud_observada_check              | UPDATE solicitud SET estado = 'OBSERVADO' WHERE id = 1
        solicitud_prioridad_check              | UPDATE solicitud SET prioridad = 'NULA' WHERE id = 1
        solicitud_tipo_proyecto_check          | UPDATE solicitud SET tipo_proyecto = 'OTRO' WHERE id = 1
        solicitud_numero_revision_check        | UPDATE solicitud SET numero_revision = 0 WHERE id = 1
        solicitud_numero_numero_revision_key   | INSERT INTO solicitud (numero, estado, cliente_id, ejecutivo_id) VALUES (1, 'DESCARTADO', 1, 1)
        solicitud_tipo_tipo_oportunidad_fkey   | INSERT INTO solicitud_tipo (solicitud_id, tipo_oportunidad) VALUES (1, 'OTRO')
        solicitud_tipo_solicitud_id_tipo_oportunidad_key | INSERT INTO solicitud_tipo (solicitud_id, tipo_oportunidad) VALUES (1, 'VRF_VRV')
        solicitud_marca_marca_fkey             | INSERT INTO solicitud_marca (solicitud_id, marca) VALUES (1, 'Otra')
        solicitud_marca_solicitud_id_marca_key | INSERT INTO solicitud_marca (solicitud_id, marca) VALUES (1, 'LG')
        documento_origen_check                 | UPDATE documento SET origen = 'OTRO'
        documento_ruta_key                     | UPDATE documento SET ruta = 'r1' WHERE id = 2
        cotizacion_enviada_check               | INSERT INTO cotizacion (solicitud_id, codigo, fecha_envio) VALUES (1, 'COT-0001', now())
        cotizacion_monto_centimos_check        | INSERT INTO cotizacion (solicitud_id, codigo, monto_centimos) VALUES (1, 'COT-0001', 0)
        cotizacion_monto_centimos_check        | INSERT INTO cotizacion (solicitud_id, codigo, monto_centimos) VALUES (1, 'COT-0001', 9007199254740992)
        cotizacion_moneda_check                | INSERT INTO cotizacion (solicitud_id, codigo, moneda) VALUES (1, 'COT-0001', 'EUR')
        historial_estado_estado_check          | INSERT INTO historial_estado (solicitud_id, estado, usuario_id) VALUES (1, 'BORRADOR', 1)
        historial_perdida_check                | INSERT INTO historial_estado (solicitud_id, estado, usuario_id, motivo) VALUES (1, 'PERDIDO', 1, 'Caro')
        historial_perdida_check                | INSERT INTO historial_estado (solicitud_id, estado, usuario_id) VALUES (1, 'PERDIDO', 1)
        """)
    void laBaseRechazaDatosIncoherentes(String restriccion, String sql) {
        assertThatThrownBy(() -> db.sql(sql).update())
                .isInstanceOf(DataIntegrityViolationException.class).hasMessageMatching("(?s).*[\"«]" + restriccion + "[\"»].*");
    }

    @Test
    void existenLosIndicesDeLasClavesForaneas() {
        assertThat(textos("SELECT indexname FROM pg_indexes WHERE schemaname = 'public'")).contains("solicitud_ejecutivo_id_idx",
                "solicitud_ingeniero_id_idx", "solicitud_cliente_id_idx", "documento_solicitud_id_idx", "historial_estado_solicitud_id_idx");
    }

    private List<String> textos(String sql) {
        return db.sql(sql).query(String.class).list();
    }
}
