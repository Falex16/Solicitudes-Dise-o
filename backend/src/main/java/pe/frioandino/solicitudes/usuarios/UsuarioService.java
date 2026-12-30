package pe.frioandino.solicitudes.usuarios;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.stereotype.Service;
import pe.frioandino.solicitudes.config.ErrorApi;
import pe.frioandino.solicitudes.config.Textos;

@Service
public class UsuarioService {

    /** Atributo de la sesión HTTP con el id del usuario. */
    public static final String USUARIO_ID = "usuario_id";

    private final UsuarioRepository usuarios;

    UsuarioService(UsuarioRepository usuarios) {
        this.usuarios = usuarios;
    }

    public Optional<Usuario> activo(long id) {
        return usuarios.activoPorId(id);
    }

    List<Usuario> ingenieros() {
        return usuarios.ingenierosActivos();
    }

    /** RN-17. Vacío si el texto no es el id de un ingeniero activo. */
    public Optional<Usuario> ingenieroActivo(String id) {
        return usuarios.ingenierosActivos().stream().filter(u -> String.valueOf(u.id()).equals(id)).findFirst();
    }

    /** RN-08 */
    Usuario deDemostracion(String correo) {
        return Optional.ofNullable(Textos.limpiar(correo)).flatMap(usuarios::activoPorCorreo)
                .orElseThrow(() -> ErrorApi.invalido("El usuario de prueba no existe.", Map.of("correo", "Elige un usuario de prueba.")));
    }
}
