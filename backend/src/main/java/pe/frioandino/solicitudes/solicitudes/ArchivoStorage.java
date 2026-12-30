package pe.frioandino.solicitudes.solicitudes;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Collection;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.PathResource;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/** Archivos en UPLOADS_DIR con un UUID como nombre; el nombre original solo está en documento.nombre. */
@Component
class ArchivoStorage {

    private static final Logger log = LoggerFactory.getLogger(ArchivoStorage.class);

    private final Path carpeta;

    ArchivoStorage(@Value("${UPLOADS_DIR}") Path carpeta) throws IOException {
        this.carpeta = Files.createDirectories(carpeta);
    }

    /** Devuelve la ruta que se guarda en documento.ruta. Si la transacción se deshace, borra lo escrito. */
    String guardar(InputStream contenido) {
        String ruta = UUID.randomUUID().toString();
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int estado) {
                if (estado == STATUS_ROLLED_BACK) borrar(ruta);
            }
        });
        try (contenido) {
            Files.copy(contenido, carpeta.resolve(ruta));
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        return ruta;
    }

    /** Solo cuando la transacción se confirma: nunca queda una fila sin su archivo. */
    void borrarAlConfirmar(Collection<String> rutas) {
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                rutas.forEach(ArchivoStorage.this::borrar);
            }
        });
    }

    /** Vacío si el archivo falta en el disco. */
    Optional<Resource> leer(String ruta) {
        Resource archivo = new PathResource(carpeta.resolve(ruta));
        return archivo.isReadable() ? Optional.of(archivo) : Optional.empty();
    }

    /** Un archivo que no se pudo borrar solo ocupa espacio: no debe hacer fallar una operación ya guardada. */
    private void borrar(String ruta) {
        try {
            Files.deleteIfExists(carpeta.resolve(ruta));
        } catch (IOException e) {
            log.warn("No se pudo borrar el archivo {}", ruta, e);
        }
    }
}
