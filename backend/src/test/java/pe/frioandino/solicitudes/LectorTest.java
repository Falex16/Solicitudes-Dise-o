package pe.frioandino.solicitudes;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.sql.SQLException;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.SingleConnectionDataSource;

/** Migración V3: qué puede y qué no puede hacer solicitudes_lector (docs/backend/03-modelo-datos.md §5). */
class LectorTest extends BaseDePruebas {

    private static final String SIN_PERMISO = "42501";

    @Value("${spring.datasource.url}")
    String url;
    @Value("${DB_LECTOR_USER}")
    String usuario;
    @Value("${DB_LECTOR_PASSWORD}")
    String clave;

    SingleConnectionDataSource conexion;
    JdbcClient lector;

    @BeforeEach
    void datosYConexion() {
        db.sql("""
            INSERT INTO usuario (nombre, correo, rol) VALUES ('Ana', 'ana@prueba.test', 'EJECUTIVO'), ('Diego', 'diego@prueba.test', 'INGENIERO');
            INSERT INTO cliente (numero_documento, nombre, origen) VALUES ('20100000001', 'Cliente', 'ERP');
            INSERT INTO solicitud (numero, estado, cliente_id, ejecutivo_id, ingeniero_id, proyecto, asunto, descripcion, tipo_proyecto, prioridad, fecha_requerida)
              VALUES (1, 'ENVIADO', 1, 1, 2, 'P', 'A', 'D', 'SUMINISTRO', 'ALTA', '2027-01-31');
            INSERT INTO solicitud (estado, cliente_id, ejecutivo_id, proyecto) VALUES ('BORRADOR', 1, 1, 'SECRETO');
            INSERT INTO solicitud_tipo (solicitud_id, tipo_oportunidad) VALUES (1, 'VRF_VRV'), (2, 'VRF_VRV');
            INSERT INTO solicitud_marca (solicitud_id, marca) VALUES (1, 'LG'), (2, 'LG');
            INSERT INTO documento (solicitud_id, nombre, ruta, origen) VALUES (1, '100', 'r1', 'COMERCIAL'), (2, 'SECRETO', 'r2', 'COMERCIAL');
            INSERT INTO seleccion (solicitud_id, asunto, descripcion) VALUES (1, 'A', 'D');
            INSERT INTO cotizacion (solicitud_id, codigo, monto_centimos, moneda) VALUES (1, 'COT-0001', 150000, 'PEN');
            INSERT INTO historial_estado (solicitud_id, estado, usuario_id) VALUES (1, 'OPORTUNIDAD', 1);
            """).update();
        conexion = new SingleConnectionDataSource(url, usuario, clave, true);
        lector = JdbcClient.create(conexion);
    }

    @AfterEach
    void cerrar() {
        conexion.destroy();
    }

    @ParameterizedTest
    @ValueSource(strings = {"solicitud", "solicitud_tipo", "solicitud_marca", "documento"})
    void noVeLosBorradores(String vista) {
        String columna = vista.equals("solicitud") ? "id" : "solicitud_id";
        assertThat(lector.sql("SELECT " + columna + " FROM " + vista).query(Long.class).list()).containsExactly(1L);
    }

    /** Sin security_barrier, el error de conversión mostraría el nombre del archivo del borrador. */
    @Test
    void unaCondicionNoRevelaUnBorrador() {
        assertThat(lector.sql("SELECT solicitud_id FROM documento WHERE nombre::int = 100").query(Long.class).list()).containsExactly(1L);
    }

    @ParameterizedTest
    @ValueSource(strings = {"usuario", "cliente", "seleccion", "cotizacion", "historial_estado", "sector", "tipo_oportunidad", "marca", "marca_tipo"})
    void leeLasDemasVistasCompletas(String vista) {
        assertThat(lector.sql("SELECT count(*) FROM " + vista).query(Long.class).single()).isPositive()
                .isEqualTo(db.sql("SELECT count(*) FROM public." + vista).query(Long.class).single());
    }

    /** El modo de solo lectura lo puede apagar la propia sesión: los permisos deben bastar sin él. */
    @ParameterizedTest
    @ValueSource(strings = {
        "SELECT * FROM public.solicitud", "SELECT * FROM public.usuario", "SELECT * FROM public.flyway_schema_history",
        "UPDATE solicitud SET proyecto = 'x'", "INSERT INTO sector (nombre) VALUES ('x')", "DELETE FROM marca",
        "CREATE TABLE public.x (i int)", "CREATE TABLE consulta.x (i int)", "SELECT nextval('public.solicitud_numero_seq')"})
    void losPermisosBastanSinElModoDeSoloLectura(String sql) {
        lector.sql("SET default_transaction_read_only = off").update();
        assertThatThrownBy(() -> {
            if (sql.startsWith("SELECT")) lector.sql(sql).query().listOfRows();
            else lector.sql(sql).update();
        }).rootCause().isInstanceOfSatisfying(SQLException.class, e -> assertThat(e.getSQLState()).isEqualTo(SIN_PERMISO));
    }

    @Test
    void noTienePermisosSobreNingunaTabla() {
        assertThat(db.sql("""
            SELECT relname FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind = 'r'
              AND has_table_privilege(:rol, oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE')""")
                .param("rol", usuario).query(String.class).list()).isEmpty();
    }

    @Test
    void tieneSusLimitesPorDefecto() {
        List<String> valores = List.of("search_path", "default_transaction_read_only", "statement_timeout").stream()
                .map(v -> lector.sql("SHOW " + v).query(String.class).single()).toList();
        assertThat(valores).containsExactly("consulta", "on", "5s");
    }

    @Test
    void lasVistasOcultanCorreoYRuta() {
        assertThat(columnas("consulta.usuario")).containsExactly("id", "nombre", "rol", "activo", "creado_en");
        assertThat(columnas("consulta.documento")).containsExactly("id", "solicitud_id", "nombre", "origen", "creado_en");
    }

    @Test
    void cadaVistaYColumnaTieneComentario() {
        assertThat(db.sql("""
            SELECT c.relname || '.' || coalesce(a.attname, '') FROM pg_class c
              LEFT JOIN LATERAL (SELECT attname, attnum FROM pg_attribute WHERE attrelid = c.oid AND attnum > 0
                                 UNION ALL SELECT NULL, 0) a ON true
            WHERE c.relnamespace = 'consulta'::regnamespace AND c.relkind = 'v'
              AND (CASE WHEN a.attnum = 0 THEN obj_description(c.oid) ELSE col_description(c.oid, a.attnum) END) IS NULL""")
                .query(String.class).list()).isEmpty();
    }

    private List<String> columnas(String vista) {
        return db.sql("SELECT attname FROM pg_attribute WHERE attrelid = ?::regclass AND attnum > 0 ORDER BY attnum")
                .param(vista).query(String.class).list();
    }
}
