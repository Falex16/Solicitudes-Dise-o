package pe.frioandino.solicitudes.catalogos;

import java.util.List;
import org.springframework.stereotype.Service;

@Service
public class CatalogoService {

    private final CatalogoRepository catalogos;

    CatalogoService(CatalogoRepository catalogos) {
        this.catalogos = catalogos;
    }

    public List<String> sectores() {
        return catalogos.sectores();
    }

    public List<String> tiposOportunidad() {
        return catalogos.tiposOportunidad();
    }

    public List<Marca> marcas() {
        return catalogos.marcas();
    }
}
