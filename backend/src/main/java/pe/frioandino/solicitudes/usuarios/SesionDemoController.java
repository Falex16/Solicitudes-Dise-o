package pe.frioandino.solicitudes.usuarios;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** Elegir el usuario de prueba sin clave (ADR-0002, RN-08). Se elimina al migrar a GESTOR. */
@RestController
@Profile("demo")
class SesionDemoController {

    record UsuarioDemo(String correo) {}

    private final UsuarioService usuarios;

    SesionDemoController(UsuarioService usuarios) {
        this.usuarios = usuarios;
    }

    @PostMapping("/api/sesion")
    Usuario abrir(@RequestBody UsuarioDemo entrada, HttpServletRequest peticion) {
        Usuario usuario = usuarios.deDemostracion(entrada.correo());
        HttpSession anterior = peticion.getSession(false);
        if (anterior != null) anterior.invalidate();
        peticion.getSession(true).setAttribute(UsuarioService.USUARIO_ID, usuario.id());
        return usuario;
    }
}
