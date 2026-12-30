package pe.frioandino.solicitudes.catalogos;

import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class CatalogoController {

    private final CatalogoService catalogos;

    CatalogoController(CatalogoService catalogos) {
        this.catalogos = catalogos;
    }

    @GetMapping("/api/sectores")
    List<String> sectores() {
        return catalogos.sectores();
    }

    @GetMapping("/api/marcas")
    List<Marca> marcas() {
        return catalogos.marcas();
    }
}
