package pe.frioandino.solicitudes.solicitudes;

import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.regex.Pattern;
import org.springframework.util.MultiValueMap;
import org.springframework.web.multipart.MultipartFile;
import pe.frioandino.solicitudes.config.ErrorApi;
import pe.frioandino.solicitudes.config.Textos;

/** Lee un formulario multipart y reúne los errores de todos sus campos antes de responder. */
class Formulario {

    static final String OBLIGATORIO = "Este dato es obligatorio.";

    private static final Pattern EXTENSIONES = Pattern.compile("(?is).*\\.(pdf|png|jpe?g|webp|docx?|xlsx?|pptx?)");
    private static final long MAX_ARCHIVO = 10L * 1024 * 1024;
    private static final int MAX_NOMBRE = 255, MAX_ARCHIVOS = 10;

    record Archivo(String nombre, MultipartFile contenido) {}

    private final MultiValueMap<String, String> valores;
    private final MultiValueMap<String, MultipartFile> partes;
    private final Map<String, String> textos = new HashMap<>();
    private final Map<String, String> errores = new LinkedHashMap<>();

    Formulario(MultiValueMap<String, String> valores, MultiValueMap<String, MultipartFile> partes) {
        this.valores = valores;
        this.partes = partes;
    }

    /** Nulo si no llegó o está vacío. */
    String texto(String campo) {
        return textos.computeIfAbsent(campo, c -> Textos.limpiar(valores.getFirst(c)));
    }

    /** RN-19 */
    void maximo(String campo, int largo) {
        if (texto(campo) != null && texto(campo).length() > largo) error(campo, "Máximo %d caracteres.".formatted(largo));
    }

    /** Sin vacíos ni repetidos. */
    List<String> lista(String campo) {
        return valores.getOrDefault(campo, List.of()).stream().map(Textos::limpiar).filter(Objects::nonNull).distinct().toList();
    }

    /** RN-20 */
    List<Archivo> archivos(String campo) {
        List<Archivo> archivos = partes.getOrDefault(campo, List.of()).stream()
                .map(p -> new Archivo(Objects.requireNonNullElse(Textos.limpiar(p.getOriginalFilename()), ""), p))
                .filter(a -> !a.nombre().isEmpty() || !a.contenido().isEmpty()).toList();
        if (archivos.stream().anyMatch(a -> !EXTENSIONES.matcher(a.nombre()).matches()))
            error(campo, "Solo se aceptan PDF, imágenes y archivos de Office.");
        else if (archivos.stream().anyMatch(a -> a.contenido().getSize() > MAX_ARCHIVO)) error(campo, "Cada archivo puede pesar hasta 10 MB.");
        else if (archivos.stream().anyMatch(a -> a.nombre().length() > MAX_NOMBRE))
            error(campo, "El nombre de cada archivo puede tener hasta %d caracteres.".formatted(MAX_NOMBRE));
        else if (archivos.size() > MAX_ARCHIVOS) error(campo, "Máximo %d archivos por envío.".formatted(MAX_ARCHIVOS));
        return archivos;
    }

    void error(String campo, String mensaje) {
        errores.put(campo, mensaje);
    }

    /** Un error de formato ya anotado tiene prioridad. */
    void falta(String campo, String mensaje) {
        errores.putIfAbsent(campo, mensaje);
    }

    void obligatorio(String campo) {
        if (texto(campo) == null) falta(campo, OBLIGATORIO);
    }

    void exigirValido() {
        if (!errores.isEmpty()) throw ErrorApi.invalido(errores);
    }
}
