package pe.frioandino.solicitudes;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;

/** Un formulario multipart como el que arma el navegador, con saltos de línea \r\n. */
public class FormularioDePrueba {

    private static final String LIMITE = "limite-de-prueba";

    private record Parte(String campo, String archivo, byte[] contenido) {}

    private final List<Parte> partes = new ArrayList<>();

    /** Una solicitud completa y válida, con un cliente del ERP. */
    public static FormularioDePrueba completo() {
        return new FormularioDePrueba().con("cliente_numero_documento", "20100000001").con("proyecto", "Sala de espera")
                .con("tipo_proyecto", "SUMINISTRO").con("tipos_oportunidad", "VRF_VRV").con("marcas", "LG", "Daikin").con("ingeniero_id", "4")
                .con("fecha_requerida", dia(10)).con("prioridad", "ALTA").con("asunto", "Diseño VRF").con("descripcion", "Tres ambientes")
                .archivo("Plano.pdf", "plano");
    }

    /** Fecha de Lima, a n días de hoy. */
    public static String dia(int n) {
        return LocalDate.now(ZoneId.of("America/Lima")).plusDays(n).toString();
    }

    /** Reemplaza el campo. Sin valores, lo quita. */
    public FormularioDePrueba con(String campo, String... valores) {
        partes.removeIf(p -> p.campo.equals(campo));
        for (String v : valores) partes.add(new Parte(campo, null, v.getBytes(StandardCharsets.UTF_8)));
        return this;
    }

    public FormularioDePrueba sin(String... campos) {
        for (String c : campos) con(c);
        return this;
    }

    public FormularioDePrueba archivo(String nombre, String contenido) {
        return archivo(nombre, contenido.getBytes(StandardCharsets.UTF_8));
    }

    public FormularioDePrueba archivo(String nombre, byte[] contenido) {
        partes.add(new Parte("archivos", nombre, contenido));
        return this;
    }

    String tipoDeContenido() {
        return "multipart/form-data; boundary=" + LIMITE;
    }

    byte[] bytes() {
        var salida = new ByteArrayOutputStream();
        for (Parte p : partes) {
            String cabecera = "--" + LIMITE + "\r\nContent-Disposition: form-data; name=\"" + p.campo + "\""
                    + (p.archivo == null ? "" : "; filename=\"" + p.archivo + "\"\r\nContent-Type: application/octet-stream") + "\r\n\r\n";
            salida.writeBytes(cabecera.getBytes(StandardCharsets.UTF_8));
            salida.writeBytes(p.contenido);
            salida.writeBytes("\r\n".getBytes(StandardCharsets.UTF_8));
        }
        salida.writeBytes(("--" + LIMITE + "--\r\n").getBytes(StandardCharsets.UTF_8));
        return salida.toByteArray();
    }
}
