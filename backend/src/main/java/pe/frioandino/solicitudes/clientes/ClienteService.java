package pe.frioandino.solicitudes.clientes;

import java.util.Map;
import java.util.Optional;
import org.springframework.stereotype.Service;
import pe.frioandino.solicitudes.config.ErrorApi;

@Service
public class ClienteService {

    private final ClienteRepository clientes;

    ClienteService(ClienteRepository clientes) {
        this.clientes = clientes;
    }

    public static final String DOCUMENTO_INVALIDO = "Ingresa un DNI (8 dígitos) o un RUC (11 dígitos).";

    /** RN-10 */
    public static boolean esDocumento(String texto) {
        return texto != null && texto.matches("[0-9]{8}|[0-9]{11}");
    }

    public Optional<Cliente> existente(String numeroDocumento) {
        return clientes.porDocumento(numeroDocumento);
    }

    /** RN-11 y RN-12: crea el cliente o corrige los datos que llegan. Devuelve su id. */
    public long guardar(Cliente datos) {
        return clientes.guardar(datos);
    }

    Cliente buscar(String numeroDocumento) {
        if (!esDocumento(numeroDocumento)) throw ErrorApi.invalido(Map.of("numero_documento", DOCUMENTO_INVALIDO));
        return clientes.porDocumento(numeroDocumento).orElseThrow(() -> new ErrorApi(404, "El cliente no existe en el ERP."));
    }
}
