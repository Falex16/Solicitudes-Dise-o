package pe.frioandino.solicitudes.solicitudes;

import java.nio.charset.StandardCharsets;
import org.springframework.core.io.Resource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import pe.frioandino.solicitudes.usuarios.Usuario;

@RestController
@RequestMapping("/api/documentos/{id}")
class DocumentoController {

    private final DocumentoService documentos;

    DocumentoController(DocumentoService documentos) {
        this.documentos = documentos;
    }

    /** Siempre como descarga: el navegador no lo abre ni lo interpreta. */
    @GetMapping
    ResponseEntity<Resource> descargar(@PathVariable long id, @AuthenticationPrincipal Usuario u) {
        var d = documentos.descargar(id, u);
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_OCTET_STREAM)
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(d.nombre(), StandardCharsets.UTF_8).build().toString())
                .body(d.contenido());
    }

    @DeleteMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void eliminar(@PathVariable long id, @AuthenticationPrincipal Usuario u) {
        documentos.eliminar(id, u);
    }
}
