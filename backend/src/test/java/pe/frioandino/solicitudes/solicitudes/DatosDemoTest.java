package pe.frioandino.solicitudes.solicitudes;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.DefaultApplicationArguments;
import org.springframework.dao.DataAccessException;
import pe.frioandino.solicitudes.ApiTest;
import pe.frioandino.solicitudes.FormularioDePrueba;

class DatosDemoTest extends ApiTest {

    private static final Path CARPETA = Path.of("target/uploads-pruebas");

    @Autowired
    DatosDemo datos;

    @Test
    void cargaLasSolicitudesDelSimulador() {
        assertThat(textos("""
            SELECT concat_ws(' ', s.codigo, s.estado, (s.fecha_requerida - (now() AT TIME ZONE 'America/Lima')::date), count(h.id))
            FROM solicitud s LEFT JOIN historial_estado h ON h.solicitud_id = s.id GROUP BY s.id ORDER BY s.id""")).containsExactly(
                "SOL-0001 DESCARTADO -20 2", "SOL-0002 REVISION -5 5", "SOL-0002-R2 OPORTUNIDAD 6 1", "SOL-0003 PERDIDO -12 5",
                "SOL-0004 ADJUDICADO -8 5", "SOL-0005 ENVIADO 12 4", "SOL-0006 ATENDIDO 5 3", "SOL-0007 TRABAJANDO -1 2",
                "SOL-0008 TRABAJANDO 2 2", "SOL-0009 OBSERVADO 1 2", "SOL-0010 OPORTUNIDAD 15 1", "SOL-0011 OPORTUNIDAD 9 1",
                "SOL-0012 OPORTUNIDAD 3 1", "BORRADOR 20 0");
        assertThat(textos("SELECT codigo || ' ' || monto_centimos || ' ' || moneda FROM cotizacion ORDER BY id")).containsExactly(
                "COT-0002 2730000 PEN", "COT-0003 2730000 PEN", "COT-0004 2730000 PEN", "COT-0005 4850000 USD");
        assertThat(textos("SELECT r.codigo || ' de ' || o.codigo FROM solicitud r JOIN solicitud o ON o.id = r.solicitud_origen_id"))
                .containsExactly("SOL-0002-R2 de SOL-0002");
    }

    @Test
    void elHistorialEsCoherenteConElEstado() {
        assertThat(textos("""
            SELECT s.codigo FROM solicitud s JOIN LATERAL (SELECT estado FROM historial_estado WHERE solicitud_id = s.id ORDER BY id DESC LIMIT 1) h ON true
            WHERE h.estado <> s.estado""")).isEmpty();
        assertThat(textos("""
            SELECT 'x' FROM (SELECT estado_anterior, lag(estado) OVER (PARTITION BY solicitud_id ORDER BY id) AS previo FROM historial_estado) h
            WHERE estado_anterior IS DISTINCT FROM previo""")).isEmpty();
    }

    @Test
    void cadaDocumentoTieneSuArchivoYLaSiguienteEsLa13() {
        assertThat(textos("SELECT ruta FROM documento")).hasSize(37).doesNotHaveDuplicates().allSatisfy(r -> assertThat(CARPETA.resolve(r)).exists());
        assertThat(db.sql("SELECT nextval('solicitud_numero_seq')").query(Long.class).single()).isEqualTo(13);
    }

    @Test
    void elContenidoCorrespondeALaExtension() throws IOException {
        assertThat(rutas("pdf")).hasSize(23).allSatisfy(r -> assertThat(Files.readString(r)).startsWith("%PDF-1.4\n").endsWith("%%EOF"));
        assertThat(rutas("xlsx")).hasSize(14).allSatisfy(r -> {
            try (var libro = new ZipFile(r.toFile())) {
                assertThat(libro.stream().map(ZipEntry::getName)).contains("[Content_Types].xml", "xl/workbook.xml", "xl/worksheets/sheet1.xml");
            }
        });
    }

    private List<Path> rutas(String extension) {
        return db.sql("SELECT ruta FROM documento WHERE nombre LIKE ?").param("%." + extension).query(String.class).list().stream()
                .map(CARPETA::resolve).toList();
    }

    @Test
    void reiniciarBorraLoRegistradoYVuelveAlPrincipio() throws IOException {
        long antes = contarArchivos();
        var ana = como("ana");
        assertThat(ana.enviar("POST", "/api/solicitudes", FormularioDePrueba.completo()).estado()).isEqualTo(201);
        db.sql("UPDATE solicitud SET fecha_requerida = '2020-01-01'").update();
        List<String> viejas = textos("SELECT ruta FROM documento");
        datos.run(new DefaultApplicationArguments("--" + DatosDemo.REINICIAR));
        cargaLasSolicitudesDelSimulador();
        cadaDocumentoTieneSuArchivoYLaSiguienteEsLa13();
        assertThat(textos("SELECT min(id) || '-' || max(id) FROM solicitud")).containsExactly("1-14");
        assertThat(viejas).allSatisfy(r -> assertThat(CARPETA.resolve(r)).doesNotExist());
        assertThat(contarArchivos()).isEqualTo(antes);
        assertThat(textos("SELECT nombre FROM sector")).hasSize(17);
    }

    @Test
    void reiniciarSeNiegaSiHayUsuariosQueNoSonDePrueba() {
        db.sql("INSERT INTO usuario (nombre, correo, rol, activo) VALUES ('Otro', 'otro@empresa.test', 'EJECUTIVO', true)").update();
        assertThatThrownBy(() -> datos.run(new DefaultApplicationArguments("--" + DatosDemo.REINICIAR))).isInstanceOf(IllegalStateException.class);
        assertThat(textos("SELECT 'x' FROM solicitud")).hasSize(14);
        assertThatThrownBy(() -> DatosDemo.exigirBaseDeDemostracion("otra_base", false)).isInstanceOf(IllegalStateException.class);
        assertThatCode(() -> DatosDemo.exigirBaseDeDemostracion("solicitudes_diseno", false)).doesNotThrowAnyException();
    }

    @Test
    void noVuelveACargarSiYaHayUsuarios() throws IOException {
        datos.cargar();
        assertThat(textos("SELECT 'x' FROM solicitud")).hasSize(14);
    }

    @Test
    void siFallaNoDejaFilasNiArchivos() throws IOException {
        borrarDatos();
        long antes = contarArchivos();
        db.sql("ALTER TABLE cotizacion RENAME TO oculta").update();
        try {
            assertThatThrownBy(datos::cargar).isInstanceOf(DataAccessException.class);
        } finally {
            db.sql("ALTER TABLE oculta RENAME TO cotizacion").update();
        }
        assertThat(textos("SELECT nombre FROM usuario")).isEmpty();
        assertThat(contarArchivos()).isEqualTo(antes);
    }

    private static long contarArchivos() throws IOException {
        try (var archivos = Files.list(CARPETA)) {
            return archivos.count();
        }
    }

    private List<String> textos(String sql) {
        return db.sql(sql).query(String.class).list();
    }
}
