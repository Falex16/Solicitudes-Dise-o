package pe.frioandino.solicitudes.config;

import java.util.Map;

/** Error previsto. Los textos son los de docs/backend/04-contrato-errores.md. */
public class ErrorApi extends RuntimeException {

    private final int estado;
    private final Map<String, String> campos;

    private ErrorApi(int estado, String mensaje, Map<String, String> campos) {
        super(mensaje);
        this.estado = estado;
        this.campos = campos;
    }

    public ErrorApi(int estado, String mensaje) {
        this(estado, mensaje, null);
    }

    public static ErrorApi malFormada() {
        return new ErrorApi(400, "La petición no se pudo leer.");
    }

    public static ErrorApi noExiste() {
        return new ErrorApi(404, "No existe o no puedes verla.");
    }

    public static ErrorApi invalido(Map<String, String> campos) {
        return invalido("Revisa los datos marcados.", campos);
    }

    public static ErrorApi invalido(String mensaje, Map<String, String> campos) {
        return new ErrorApi(422, mensaje, campos);
    }

    public static ErrorApi muyGrande() {
        return new ErrorApi(413, "El envío supera 50 MB en total. Adjunta los archivos en partes.");
    }

    static ErrorApi inesperado() {
        return new ErrorApi(500, "Ocurrió un error inesperado.");
    }

    public int estado() {
        return estado;
    }

    public Map<String, String> campos() {
        return campos;
    }
}
