package pe.frioandino.solicitudes.clientes;

import java.util.Map;
import org.springframework.stereotype.Service;
import pe.frioandino.solicitudes.config.ErrorApi;

@Service
public class ClienteService {

    private final ClienteRepository clientes;

    ClienteService(ClienteRepository clientes) {
        this.clientes = clientes;
    }

    Cliente buscar(String numeroDocumento) {
        // RN-10
        if (!numeroDocumento.matches("[0-9]{8}|[0-9]{11}"))
            throw ErrorApi.invalido(Map.of("numero_documento", "Ingresa un DNI (8 dígitos) o un RUC (11 dígitos)."));
        return clientes.porDocumento(numeroDocumento).orElseThrow(() -> new ErrorApi(404, "El cliente no existe en el ERP."));
    }
}
