package pe.frioandino.solicitudes.usuarios;

import java.util.List;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class UsuarioController {

    private final UsuarioService usuarios;

    UsuarioController(UsuarioService usuarios) {
        this.usuarios = usuarios;
    }

    @GetMapping("/api/sesion")
    Usuario actual(@AuthenticationPrincipal Usuario usuario) {
        return usuario;
    }

    @GetMapping("/api/ingenieros")
    List<Usuario> ingenieros() {
        return usuarios.ingenieros();
    }
}
