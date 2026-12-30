package pe.frioandino.solicitudes.config;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.Collection;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.multipart.MultipartHttpServletRequest;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/** RN-21: antes de buscar el recurso, los archivos de un formulario no suman más de 50 MB. */
@Configuration
class WebConfig implements WebMvcConfigurer {

    private static final long MAXIMO = 50L * 1024 * 1024;

    @Override
    public void addInterceptors(InterceptorRegistry registro) {
        registro.addInterceptor(new HandlerInterceptor() {
            @Override
            public boolean preHandle(HttpServletRequest peticion, HttpServletResponse respuesta, Object manejador) {
                if (peticion instanceof MultipartHttpServletRequest m && m.getMultiFileMap().values().stream()
                        .flatMap(Collection::stream).mapToLong(MultipartFile::getSize).sum() > MAXIMO) throw ErrorApi.muyGrande();
                return true;
            }
        });
    }
}
