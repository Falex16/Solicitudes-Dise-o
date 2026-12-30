package pe.frioandino.solicitudes.config;

import jakarta.servlet.RequestDispatcher;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.boot.web.servlet.error.ErrorController;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Da el mismo formato a los errores que ocurren en un filtro, antes de llegar a un controller. */
@RestController
class ErrorFueraDeSpringController implements ErrorController {

    @RequestMapping("/error")
    void error(HttpServletRequest peticion) {
        Object estado = peticion.getAttribute(RequestDispatcher.ERROR_STATUS_CODE);
        // Sin estado, alguien pidió /error directamente.
        throw ErroresHandler.deEstado(estado instanceof Integer n ? n : 404);
    }
}
