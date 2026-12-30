package pe.frioandino.solicitudes.solicitudes;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Archivos en UPLOADS_DIR con un UUID como nombre; el nombre original solo está en documento.nombre. */
@Component
class ArchivoStorage {

    private final Path carpeta;

    ArchivoStorage(@Value("${UPLOADS_DIR}") Path carpeta) throws IOException {
        this.carpeta = Files.createDirectories(carpeta);
    }

    /** Devuelve la ruta que se guarda en documento.ruta. */
    String guardar(InputStream contenido) throws IOException {
        String ruta = UUID.randomUUID().toString();
        Files.copy(contenido, carpeta.resolve(ruta));
        return ruta;
    }

    void borrar(String ruta) throws IOException {
        Files.deleteIfExists(carpeta.resolve(ruta));
    }
}
