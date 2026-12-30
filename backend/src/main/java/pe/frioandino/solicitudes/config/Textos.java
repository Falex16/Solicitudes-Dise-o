package pe.frioandino.solicitudes.config;

public final class Textos {

    private Textos() {}

    /** RN-19: saltos de línea como \n, sin el carácter nulo y sin espacios en los extremos. Vacío equivale a no enviado. */
    public static String limpiar(String texto) {
        if (texto == null) return null;
        String limpio = texto.replace("\r\n", "\n").replace("\0", "").strip();
        return limpio.isEmpty() ? null : limpio;
    }
}
