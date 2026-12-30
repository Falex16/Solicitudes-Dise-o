package pe.frioandino.solicitudes.clientes;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

@RestController
class ClienteController {

    private final ClienteService clientes;

    ClienteController(ClienteService clientes) {
        this.clientes = clientes;
    }

    @GetMapping("/api/clientes/{numero_documento}")
    Cliente buscar(@PathVariable("numero_documento") String numeroDocumento) {
        return clientes.buscar(numeroDocumento);
    }
}
