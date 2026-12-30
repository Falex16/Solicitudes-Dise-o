package pe.frioandino.solicitudes.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import java.io.IOException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;
import pe.frioandino.solicitudes.usuarios.UsuarioService;

/** RN-01: la sesión guarda solo el id; en cada petición se comprueba que el usuario siga activo. */
class SesionFilter extends OncePerRequestFilter {

    private final UsuarioService usuarios;

    SesionFilter(UsuarioService usuarios) {
        this.usuarios = usuarios;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest peticion, HttpServletResponse respuesta, FilterChain cadena)
            throws ServletException, IOException {
        HttpSession sesion = peticion.getSession(false);
        if (sesion != null && sesion.getAttribute(UsuarioService.USUARIO_ID) instanceof Long id) {
            usuarios.activo(id).ifPresent(u -> {
                var contexto = SecurityContextHolder.createEmptyContext();
                contexto.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(
                        u, null, AuthorityUtils.createAuthorityList("ROLE_" + u.rol())));
                SecurityContextHolder.setContext(contexto);
            });
        }
        cadena.doFilter(peticion, respuesta);
    }
}
