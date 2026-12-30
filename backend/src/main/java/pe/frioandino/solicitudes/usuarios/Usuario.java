package pe.frioandino.solicitudes.usuarios;

public record Usuario(long id, String nombre, Rol rol) {

    public enum Rol { EJECUTIVO, INGENIERO, GERENCIA }
}
