package pe.frioandino.solicitudes.solicitudes;

import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import pe.frioandino.solicitudes.usuarios.Usuario;

@RestController
@RequestMapping("/api/solicitudes")
class SolicitudController {

    private final SolicitudService solicitudes;

    SolicitudController(SolicitudService solicitudes) {
        this.solicitudes = solicitudes;
    }

    @GetMapping
    List<Resumen> listar(@RequestParam(required = false) String q, @RequestParam(required = false) String tipo,
            @RequestParam(defaultValue = "") List<String> estado, @RequestParam(required = false) String alcance,
            @AuthenticationPrincipal Usuario u) {
        return solicitudes.listar(q, tipo, estado, alcance, u);
    }

    @GetMapping("/{id}")
    Detalle ver(@PathVariable long id, @AuthenticationPrincipal Usuario u) {
        return solicitudes.ver(id, u);
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    Detalle registrar(@RequestParam MultiValueMap<String, String> valores, @RequestParam MultiValueMap<String, MultipartFile> archivos,
            @AuthenticationPrincipal Usuario u) {
        return solicitudes.registrar(new Formulario(valores, archivos), u);
    }

    @PutMapping(path = "/{id}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    Detalle editar(@PathVariable long id, @RequestParam MultiValueMap<String, String> valores,
            @RequestParam MultiValueMap<String, MultipartFile> archivos, @AuthenticationPrincipal Usuario u) {
        return solicitudes.editar(id, new Formulario(valores, archivos), u);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void eliminarBorrador(@PathVariable long id, @AuthenticationPrincipal Usuario u) {
        solicitudes.eliminarBorrador(id, u);
    }
}
