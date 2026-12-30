package pe.frioandino.solicitudes.config;

import jakarta.servlet.DispatcherType;
import java.util.List;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfException;
import org.springframework.security.web.csrf.CsrfFilter;
import org.springframework.security.web.csrf.CsrfTokenRequestAttributeHandler;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import org.springframework.web.servlet.HandlerExceptionResolver;
import pe.frioandino.solicitudes.usuarios.UsuarioService;

/** RN-01 a RN-03, en ese orden: 401 sin sesión, 403 sin token CSRF y 403 si Gerencia escribe. */
@Configuration
class SeguridadConfig {

    @Bean
    SecurityFilterChain seguridad(HttpSecurity http, UsuarioService usuarios, Environment entorno,
            @Qualifier("handlerExceptionResolver") HandlerExceptionResolver errores) throws Exception {
        boolean demo = entorno.acceptsProfiles(Profiles.of("demo"));

        var cookieCsrf = CookieCsrfTokenRepository.withHttpOnlyFalse();
        cookieCsrf.setCookieCustomizer(c -> c.sameSite("Lax"));
        // Con null, el token se carga en cada petición y la cookie sale desde la primera respuesta.
        var tokenSinEnmascarar = new CsrfTokenRequestAttributeHandler();
        tokenSinEnmascarar.setCsrfRequestAttributeName(null);

        AccessDeniedHandler sinPermiso = (peticion, respuesta, e) -> errores.resolveException(peticion, respuesta, null,
                !haySesion() ? sinSesion()
                        : new ErrorApi(403, e instanceof CsrfException ? "La petición no trae un token CSRF válido." : "Gerencia solo puede consultar."));

        return http
                .cors(Customizer.withDefaults())
                .csrf(c -> {
                    c.csrfTokenRepository(cookieCsrf).csrfTokenRequestHandler(tokenSinEnmascarar);
                    if (demo) c.ignoringRequestMatchers("/api/sesion");
                })
                // Antes del filtro CSRF, para responder 401 aunque también falte el token.
                .addFilterBefore(new SesionFilter(usuarios), CsrfFilter.class)
                // La sesión la abre POST /sesion. Con esto activo, Spring Security la renovaría en cada petición.
                .sessionManagement(AbstractHttpConfigurer::disable)
                // Un 401 no debe crear una sesión para recordar la petición.
                .requestCache(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable)
                .authorizeHttpRequests(a -> {
                    a.dispatcherTypeMatchers(DispatcherType.ERROR).permitAll();
                    if (demo) a.requestMatchers(HttpMethod.POST, "/api/sesion").permitAll();
                    a.requestMatchers(HttpMethod.GET).authenticated();
                    a.requestMatchers(HttpMethod.HEAD).authenticated();
                    a.requestMatchers(HttpMethod.OPTIONS).authenticated();
                    a.anyRequest().hasAnyRole("EJECUTIVO", "INGENIERO");
                })
                .exceptionHandling(e -> e
                        .authenticationEntryPoint((peticion, respuesta, x) -> errores.resolveException(peticion, respuesta, null, sinSesion()))
                        .accessDeniedHandler(sinPermiso))
                .build();
    }

    @Bean
    UrlBasedCorsConfigurationSource corsConfigurationSource(@Value("${CORS_ORIGIN}") String origen) {
        var cors = new CorsConfiguration();
        cors.setAllowedOrigins(List.of(origen));
        cors.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE"));
        cors.setAllowedHeaders(List.of("Content-Type", "X-XSRF-TOKEN"));
        cors.setAllowCredentials(true);
        var rutas = new UrlBasedCorsConfigurationSource();
        rutas.registerCorsConfiguration("/**", cors);
        return rutas;
    }

    private static ErrorApi sinSesion() {
        return new ErrorApi(401, "No hay una sesión abierta. Recarga la página.");
    }

    private static boolean haySesion() {
        Authentication actual = SecurityContextHolder.getContext().getAuthentication();
        return actual != null && !(actual instanceof AnonymousAuthenticationToken);
    }
}
