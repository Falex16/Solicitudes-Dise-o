package pe.frioandino.solicitudes.solicitudes;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pe.frioandino.solicitudes.config.ErrorApi;
import pe.frioandino.solicitudes.solicitudes.Detalle.Origen;
import pe.frioandino.solicitudes.solicitudes.DocumentoRepository.Guardado;
import pe.frioandino.solicitudes.solicitudes.Formulario.Archivo;
import pe.frioandino.solicitudes.solicitudes.Reglas.Accion;
import pe.frioandino.solicitudes.usuarios.Usuario;

@Service
class DocumentoService {

    private static final Logger log = LoggerFactory.getLogger(DocumentoService.class);

    record Descarga(String nombre, Resource contenido) {}

    private final DocumentoRepository documentos;
    private final SolicitudRepository solicitudes;
    private final ArchivoStorage archivos;

    DocumentoService(DocumentoRepository documentos, SolicitudRepository solicitudes, ArchivoStorage archivos) {
        this.documentos = documentos;
        this.solicitudes = solicitudes;
        this.archivos = archivos;
    }

    @Transactional(readOnly = true)
    public Descarga descargar(long id, Usuario u) {
        Guardado d = documentos.porId(id).orElseThrow(ErrorApi::noExiste);
        if (!Reglas.visible(solicitudes.porId(d.solicitudId()).orElseThrow(ErrorApi::noExiste), u)) throw ErrorApi.noExiste();
        return new Descarga(d.nombre(), archivos.leer(d.ruta()).orElseThrow(() -> {
            log.error("Falta en el disco el archivo del documento {}", id);
            return ErrorApi.noExiste();
        }));
    }

    @Transactional
    public void eliminar(long id, Usuario u) {
        long solicitudId = documentos.porId(id).orElseThrow(ErrorApi::noExiste).solicitudId();
        Solicitud s = solicitudes.bloquear(solicitudId).orElseThrow(ErrorApi::noExiste);
        // Se vuelve a leer con la solicitud bloqueada: otra petición pudo borrarlo.
        Guardado d = documentos.porId(id).orElseThrow(ErrorApi::noExiste);
        // RN-27
        Reglas.autorizar(s, u, switch (d.origen()) {
            case COMERCIAL -> Accion.EDITAR;
            case INGENIERIA -> Accion.MODIFICAR_SELECCION;
            case COTIZACION -> Accion.COTIZAR;
        });
        boolean borrador = s.estado() == Estado.BORRADOR;
        // RN-26
        if (!borrador && d.origen() != Origen.COTIZACION && documentos.contar(s.id(), d.origen()) == 1)
            throw new ErrorApi(409, "Es el único archivo: adjunta otro antes de eliminarlo.");
        documentos.eliminar(id);
        archivos.borrarAlConfirmar(List.of(d.ruta()));
        if (!borrador) solicitudes.anotar(s.id(), s.estado(), s.estado(), u.id(), "Archivo eliminado: " + d.nombre(), null);
    }

    /** Dentro de la transacción de quien guarda la solicitud. */
    void adjuntar(long solicitudId, List<Archivo> nuevos, Origen origen) {
        for (Archivo a : nuevos) {
            try {
                documentos.insertar(solicitudId, a.nombre(), archivos.guardar(a.contenido().getInputStream()), origen);
            } catch (IOException e) {
                throw new UncheckedIOException(e);
            }
        }
    }
}
