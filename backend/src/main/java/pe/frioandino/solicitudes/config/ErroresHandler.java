package pe.frioandino.solicitudes.config;

import java.util.Map;
import org.apache.tomcat.util.http.fileupload.impl.FileCountLimitExceededException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.TypeMismatchException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.ErrorResponse;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.MultipartException;

/** Único lugar que escribe errores, con el formato de docs/backend/04-contrato-errores.md §2. */
@RestControllerAdvice
class ErroresHandler {

    private static final Logger log = LoggerFactory.getLogger(ErroresHandler.class);

    record Cuerpo(String codigo, String mensaje, Map<String, String> campos) {}

    @ExceptionHandler
    ResponseEntity<Cuerpo> responder(Exception e) {
        ErrorApi error = traducir(e);
        HttpHeaders cabeceras = e instanceof ErrorResponse r ? r.getHeaders() : HttpHeaders.EMPTY;
        return ResponseEntity.status(error.estado()).headers(cabeceras).contentType(MediaType.APPLICATION_JSON)
                .body(new Cuerpo("ERROR_" + error.estado(), error.getMessage(), error.campos()));
    }

    private ErrorApi traducir(Exception e) {
        if (e instanceof ErrorApi error) return error;
        if (e instanceof HttpMessageNotReadableException || e instanceof TypeMismatchException) return ErrorApi.malFormada();
        if (e instanceof MultipartException) return superaLimite(e) ? ErrorApi.muyGrande() : ErrorApi.malFormada();
        // Los demás errores de Spring MVC sobre la petición: ruta, método, tipo de contenido.
        if (e instanceof ErrorResponse r && r.getStatusCode().is4xxClientError()) return deEstado(r.getStatusCode().value());
        log.error("Error inesperado", e);
        return ErrorApi.inesperado();
    }

    /** Por tamaño o por cantidad de partes: Spring solo distingue el primero. */
    private static boolean superaLimite(Throwable e) {
        for (Throwable causa = e; causa != null; causa = causa.getCause()) {
            if (causa instanceof MaxUploadSizeExceededException || causa instanceof FileCountLimitExceededException) return true;
        }
        return false;
    }

    static ErrorApi deEstado(int estado) {
        return switch (estado) {
            case 404 -> ErrorApi.noExiste();
            case 405 -> new ErrorApi(405, "Método no admitido.");
            default -> estado >= 400 && estado < 500 ? ErrorApi.malFormada() : ErrorApi.inesperado();
        };
    }
}
