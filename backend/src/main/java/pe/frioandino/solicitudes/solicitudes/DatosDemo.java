package pe.frioandino.solicitudes.solicitudes;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.io.Resource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Los mismos datos ficticios de frontend/src/mocks/datos.ts, con fechas relativas a hoy. Solo con el perfil demo y la base vacía,
 * o con --reiniciar-datos, que antes borra lo que haya.
 */
@Component
@Profile("demo")
class DatosDemo implements ApplicationRunner {

    private static final long ANA = 1, BRUNO = 2, DIEGO = 3, LUCIA = 4;
    private static final long CLINICA = 1, VALLE = 2, HORIZONTE = 3, UNIVERSIDAD = 4;

    private static final List<String> CAMINO = List.of("OPORTUNIDAD", "TRABAJANDO", "ATENDIDO", "ENVIADO");
    private static final Map<String, String> MARCA = Map.of(
            "VRF_VRV", "LG", "HVAC_R", "LG", "VENTILACION_MECANICA", "S&P", "REFRIGERACION", "Elgin");

    static final String REINICIAR = "reiniciar-datos";

    private static final Logger log = LoggerFactory.getLogger(DatosDemo.class);

    private static final byte[] PDF = """
            %PDF-1.4
            1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
            2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
            3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 420 200]/Contents 4 0 R/Resources<</Font<</F 5 0 R>>>>>>endobj
            4 0 obj<</Length 58>>stream
            BT /F 18 Tf 40 100 Td (Archivo ficticio de prueba) Tj ET\s\s
            endstream endobj
            5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj
            trailer<</Root 1 0 R>>
            %%EOF""".getBytes(StandardCharsets.US_ASCII);

    private final JdbcClient db;
    private final TransactionTemplate transaccion;
    private final ArchivoStorage archivos;
    private final Clock reloj;
    private final byte[] excel;

    DatosDemo(JdbcClient db, TransactionTemplate transaccion, ArchivoStorage archivos, Clock reloj,
            @Value("classpath:demo/Especificaciones.xlsx") Resource excel) throws IOException {
        this.db = db;
        this.transaccion = transaccion;
        this.archivos = archivos;
        this.reloj = reloj;
        this.excel = excel.getContentAsByteArray();
    }

    @Override
    public void run(ApplicationArguments args) {
        if (args.containsOption(REINICIAR)) reiniciar();
        else cargar();
    }

    /** Borra todas las solicitudes, clientes y usuarios, con sus archivos, y vuelve a cargar los ficticios. Los catálogos quedan. */
    private void reiniciar() {
        transaccion.executeWithoutResult(t -> {
            String base = db.sql("SELECT current_database()").query(String.class).single();
            boolean ajenos = db.sql("SELECT EXISTS (SELECT 1 FROM usuario WHERE correo NOT LIKE '%@frioandino.test')").query(Boolean.class).single();
            exigirBaseDeDemostracion(base, ajenos);
            archivos.borrarAlConfirmar(db.sql("SELECT ruta FROM documento").query(String.class).list());
            db.sql("""
                    TRUNCATE historial_estado, cotizacion, seleccion, documento, solicitud_marca, solicitud_tipo, solicitud, cliente, usuario
                    RESTART IDENTITY""").update();
            insertar();
            log.info("Datos de demostración reiniciados en {}", base);
        });
    }

    static void exigirBaseDeDemostracion(String base, boolean hayUsuariosAjenos) {
        if (!base.equals("solicitudes_diseno") && !base.endsWith("_test") || hayUsuariosAjenos)
            throw new IllegalStateException("No se borró nada: %s no es la base de la demostración o tiene usuarios que no son de prueba.".formatted(base));
    }

    void cargar() {
        transaccion.executeWithoutResult(t -> {
            if (!db.sql("SELECT EXISTS (SELECT 1 FROM usuario)").query(Boolean.class).single()) insertar();
        });
    }

    private void insertar() {
        db.sql("""
                INSERT INTO usuario (id, nombre, correo, rol, activo) OVERRIDING SYSTEM VALUE VALUES
                  (1, 'Ana Torres', 'ana@frioandino.test', 'EJECUTIVO', true),
                  (2, 'Bruno Quispe', 'bruno@frioandino.test', 'EJECUTIVO', true),
                  (3, 'Diego Salas', 'diego@frioandino.test', 'INGENIERO', true),
                  (4, 'Lucía Paredes', 'lucia@frioandino.test', 'INGENIERO', true),
                  (5, 'Carla Montes', 'carla@frioandino.test', 'GERENCIA', true),
                  (6, 'Raúl Vega', 'raul@frioandino.test', 'INGENIERO', false);
                -- El quinto no tiene sector ni teléfono, para probar que se pueden completar.
                INSERT INTO cliente (id, numero_documento, nombre, sector, correo, telefono, origen) OVERRIDING SYSTEM VALUE VALUES
                  (1, '20100000001', 'Clínica Santa Lucía SAC', 'Salud', 'compras@santalucia.test', '01 555 0101', 'ERP'),
                  (2, '20100000002', 'Supermercados El Valle SA', 'Retail', 'proyectos@elvalle.test', '01 555 0102', 'ERP'),
                  (3, '20100000003', 'Constructora Horizonte SAC', 'Constructora', 'obras@horizonte.test', '01 555 0103', 'ERP'),
                  (4, '20100000004', 'Universidad del Pacífico Sur', 'Educación', 'infraestructura@pacificosur.test', '01 555 0104', 'ERP'),
                  (5, '20100000005', 'Hotel Costa Serena SAC', NULL, 'compras@costaserena.test', NULL, 'ERP');
                ALTER TABLE usuario ALTER id RESTART WITH 7;
                ALTER TABLE cliente ALTER id RESTART WITH 6;
                ALTER SEQUENCE solicitud_numero_seq RESTART WITH 13;
                """).update();

        // De la más antigua a la más reciente: la lista ordena por id.
        List<Semilla> semillas = List.of(
                new Semilla(1, HORIZONTE, "Caseta de ventas", "HVAC_R", "DESCARTADO", "BAJA", -20).motivo("El cliente canceló el proyecto."),
                new Semilla(2, CLINICA, "Farmacia central", "VRF_VRV", "REVISION", "ALTA", -5).comentario("Pide reducir el número de equipos."),
                new Semilla(2, CLINICA, "Farmacia central", "VRF_VRV", "OPORTUNIDAD", "ALTA", 6).revisionDos("Revisión de SOL-0002"),
                new Semilla(3, VALLE, "Almacén de lácteos", "REFRIGERACION", "PERDIDO", "MEDIA", -12).motivo("PRECIO")
                        .comentario("El cliente eligió una oferta menor."),
                new Semilla(4, HORIZONTE, "Oficinas torre B", "VENTILACION_MECANICA", "ADJUDICADO", "MEDIA", -8),
                new Semilla(5, UNIVERSIDAD, "Auditorio central", "VRF_VRV", "ENVIADO", "BAJA", 12).monto(4850000, "USD"),
                new Semilla(6, CLINICA, "Ala de hospitalización", "VRF_VRV", "ATENDIDO", "MEDIA", 5),
                new Semilla(7, HORIZONTE, "Extracción de sótanos", "VENTILACION_MECANICA", "TRABAJANDO", "ALTA", -1),
                new Semilla(8, VALLE, "Sala de procesos", "REFRIGERACION", "TRABAJANDO", "MEDIA", 2),
                new Semilla(9, VALLE, "Cámara de conservación", "REFRIGERACION", "OBSERVADO", "ALTA", 1)
                        .motivo("Falta el plano de planta con medidas."),
                new Semilla(10, VALLE, "Tienda Los Olivos", "HVAC_R", "OPORTUNIDAD", "BAJA", 15).de(BRUNO, LUCIA),
                new Semilla(11, UNIVERSIDAD, "Aulas pabellón C", "VRF_VRV", "OPORTUNIDAD", "MEDIA", 9),
                new Semilla(12, CLINICA, "Climatización de quirófanos", "VRF_VRV", "OPORTUNIDAD", "ALTA", 3),
                new Semilla(null, UNIVERSIDAD, "Laboratorio de química", "VENTILACION_MECANICA", "BORRADOR", "MEDIA", 20));
        semillas.forEach(this::insertar);
    }

    private void insertar(Semilla s) {
        LocalDate hoy = LocalDate.now(reloj);
        List<String> pasos = s.pasos();
        long id = db.sql("""
                INSERT INTO solicitud (numero, numero_revision, solicitud_origen_id, estado, cliente_id, ejecutivo_id, ingeniero_id, proyecto,
                  asunto, descripcion, tipo_proyecto, prioridad, fecha_requerida, motivo_observacion, creado_en)
                VALUES (:numero, :revision, (SELECT id FROM solicitud WHERE numero = :numero AND numero_revision = :revision - 1), :estado,
                  :cliente, :ejecutivo, :ingeniero, :proyecto, :asunto, 'Climatización de ambientes según planos adjuntos.',
                  'SUMINISTRO_E_INSTALACION', :prioridad, :fecha, :observacion, :creado)
                RETURNING id""")
                .param("numero", s.numero, java.sql.Types.INTEGER).param("revision", s.revision).param("estado", s.estado)
                .param("cliente", s.cliente).param("ejecutivo", s.ejecutivo).param("ingeniero", s.ingeniero)
                .param("proyecto", s.proyecto).param("asunto", "Diseño para " + s.proyecto.toLowerCase()).param("prioridad", s.prioridad)
                .param("fecha", hoy.plusDays(s.vence)).param("observacion", s.estado.equals("OBSERVADO") ? s.motivo : null)
                .param("creado", pasos.isEmpty() ? OffsetDateTime.now(reloj) : momento(hoy, -pasos.size() - 1))
                .query(Long.class).single();
        db.sql("INSERT INTO solicitud_tipo (solicitud_id, tipo_oportunidad) VALUES (?, ?)").params(id, s.tipo).update();
        db.sql("INSERT INTO solicitud_marca (solicitud_id, marca) VALUES (?, ?)").params(id, MARCA.get(s.tipo)).update();
        documento(id, "Plano_general.pdf", "COMERCIAL");
        documento(id, "Especificaciones.xlsx", "COMERCIAL");

        for (int i = 0; i < pasos.size(); i++) {
            String paso = pasos.get(i);
            boolean ultimo = i == pasos.size() - 1;
            OffsetDateTime cuando = momento(hoy, i - pasos.size() - 1);
            db.sql("""
                    INSERT INTO historial_estado (solicitud_id, estado, estado_anterior, usuario_id, fecha_hora, motivo, comentario)
                    VALUES (?, ?, ?, ?, ?, ?, ?)""")
                    .params(id, paso, i == 0 ? null : pasos.get(i - 1),
                            List.of("TRABAJANDO", "ATENDIDO", "OBSERVADO").contains(paso) ? s.ingeniero : s.ejecutivo,
                            cuando, ultimo ? s.motivo : null, ultimo ? s.comentario : null)
                    .update();
            if (paso.equals("ATENDIDO")) {
                db.sql("INSERT INTO seleccion (solicitud_id, asunto, descripcion) VALUES (?, 'Selección de equipos', ?)")
                        .params(id, "Equipos dimensionados según la carga térmica calculada.").update();
                documento(id, "Seleccion_tecnica.pdf", "INGENIERIA");
            }
            if (paso.equals("ENVIADO")) {
                db.sql("""
                        INSERT INTO cotizacion (solicitud_id, codigo, correo_destino, asunto, descripcion, monto_centimos, moneda, fecha_envio)
                        SELECT s.id, replace(s.codigo, 'SOL', 'COT'), c.correo, 'Cotización: ' || s.proyecto,
                          'Adjuntamos la cotización solicitada.', ?, ?, ?
                        FROM solicitud s JOIN cliente c ON c.id = s.cliente_id WHERE s.id = ?""")
                        .params(s.monto, s.moneda, cuando, id).update();
                documento(id, "Cotizacion.pdf", "COTIZACION");
            }
        }
    }

    private void documento(long solicitud, String nombre, String origen) {
        db.sql("INSERT INTO documento (solicitud_id, nombre, ruta, origen) VALUES (?, ?, ?, ?)")
                .params(solicitud, nombre, archivos.guardar(new ByteArrayInputStream(nombre.endsWith(".xlsx") ? excel : PDF)), origen).update();
    }

    private OffsetDateTime momento(LocalDate hoy, int dias) {
        return hoy.plusDays(dias).atTime(LocalTime.of(9, 30)).atZone(reloj.getZone()).toOffsetDateTime();
    }

    private static class Semilla {
        final Integer numero;
        final long cliente;
        final String proyecto, tipo, estado, prioridad;
        final int vence;
        int revision = 1;
        long ejecutivo = ANA, ingeniero = DIEGO, monto = 2730000;
        String moneda = "PEN", motivo, comentario;

        Semilla(Integer numero, long cliente, String proyecto, String tipo, String estado, String prioridad, int vence) {
            this.numero = numero;
            this.cliente = cliente;
            this.proyecto = proyecto;
            this.tipo = tipo;
            this.estado = estado;
            this.prioridad = prioridad;
            this.vence = vence;
        }

        Semilla motivo(String texto) { motivo = texto; return this; }
        Semilla comentario(String texto) { comentario = texto; return this; }
        Semilla revisionDos(String texto) { revision = 2; return motivo(texto); }
        Semilla monto(long centimos, String moneda) { monto = centimos; this.moneda = moneda; return this; }
        Semilla de(long ejecutivo, long ingeniero) { this.ejecutivo = ejecutivo; this.ingeniero = ingeniero; return this; }

        /** Las cerradas recorrieron todo el camino, salvo la descartada; esa y la observada solo pasaron por OPORTUNIDAD. */
        List<String> pasos() {
            if (estado.equals("BORRADOR")) return List.of();
            int avance = CAMINO.indexOf(estado);
            if (avance >= 0) return CAMINO.subList(0, avance + 1);
            List<String> pasos = new ArrayList<>(List.of("OBSERVADO", "DESCARTADO").contains(estado) ? CAMINO.subList(0, 1) : CAMINO);
            pasos.add(estado);
            return pasos;
        }
    }
}
