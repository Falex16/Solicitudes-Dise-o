package pe.frioandino.solicitudes;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.net.CookieManager;
import java.net.HttpCookie;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublisher;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.net.http.HttpResponse.BodyHandlers;

/** Hace peticiones HTTP reales como el frontend: guarda las cookies y copia XSRF-TOKEN en la cabecera al escribir. */
public class Navegador {

    private static final ObjectMapper JSON = new ObjectMapper();

    public record Respuesta(int estado, JsonNode cuerpo, HttpResponse<String> http) {
        public String mensaje() {
            return cuerpo.path("mensaje").asText();
        }
    }

    private final String raiz;
    private final CookieManager cookies = new CookieManager();
    private final HttpClient http = HttpClient.newBuilder().cookieHandler(cookies).build();

    Navegador(int puerto) {
        raiz = "http://localhost:" + puerto;
    }

    public Respuesta get(String ruta) {
        return pedir("GET", ruta, null);
    }

    /** El cuerpo sin convertir, para comparar archivos. */
    public byte[] descargar(String ruta) {
        try {
            return http.send(HttpRequest.newBuilder(URI.create(raiz + ruta)).build(), BodyHandlers.ofByteArray()).body();
        } catch (IOException e) {
            throw new IllegalStateException(e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(e);
        }
    }

    public Respuesta pedir(String metodo, String ruta, String json) {
        String token = cookie("XSRF-TOKEN");
        return token == null || metodo.equals("GET") ? pedirSinToken(metodo, ruta, json) : pedirSinToken(metodo, ruta, json, "X-XSRF-TOKEN", token);
    }

    public Respuesta pedirSinToken(String metodo, String ruta, String json, String... cabeceras) {
        return enviar(metodo, ruta, json == null ? BodyPublishers.noBody() : BodyPublishers.ofString(json),
                json == null ? null : "application/json", cabeceras);
    }

    /** Envía el formulario como multipart/form-data. */
    public Respuesta enviar(String metodo, String ruta, FormularioDePrueba f) {
        return enviar(metodo, ruta, BodyPublishers.ofByteArray(f.bytes()), f.tipoDeContenido(), "X-XSRF-TOKEN", cookie("XSRF-TOKEN"));
    }

    private Respuesta enviar(String metodo, String ruta, BodyPublisher cuerpo, String tipoDeContenido, String... cabeceras) {
        var peticion = HttpRequest.newBuilder(URI.create(raiz + ruta)).method(metodo, cuerpo);
        if (tipoDeContenido != null) peticion.setHeader("Content-Type", tipoDeContenido);
        for (int i = 0; i < cabeceras.length; i += 2) peticion.setHeader(cabeceras[i], cabeceras[i + 1]);
        try {
            HttpResponse<String> r = http.send(peticion.build(), BodyHandlers.ofString());
            boolean esJson = r.headers().firstValue("Content-Type").orElse("").startsWith("application/json");
            return new Respuesta(r.statusCode(), esJson ? JSON.readTree(r.body()) : JSON.nullNode(), r);
        } catch (IOException e) {
            throw new IllegalStateException(e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(e);
        }
    }

    public Respuesta entrar(String usuario) {
        return pedir("POST", "/api/sesion", "{\"correo\": \"%s@frioandino.test\"}".formatted(usuario));
    }

    public String cookie(String nombre) {
        return cookies.getCookieStore().getCookies().stream().filter(c -> c.getName().equals(nombre)).map(HttpCookie::getValue).findFirst().orElse(null);
    }
}
