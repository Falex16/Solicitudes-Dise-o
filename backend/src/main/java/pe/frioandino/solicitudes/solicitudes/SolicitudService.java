package pe.frioandino.solicitudes.solicitudes;

import java.time.Clock;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Predicate;
import java.util.stream.Stream;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pe.frioandino.solicitudes.catalogos.CatalogoService;
import pe.frioandino.solicitudes.clientes.Cliente;
import pe.frioandino.solicitudes.clientes.ClienteService;
import pe.frioandino.solicitudes.config.ErrorApi;
import pe.frioandino.solicitudes.config.Textos;
import pe.frioandino.solicitudes.solicitudes.Detalle.Origen;
import pe.frioandino.solicitudes.solicitudes.Formulario.Archivo;
import pe.frioandino.solicitudes.solicitudes.Reglas.Accion;
import pe.frioandino.solicitudes.solicitudes.SolicitudRepository.Datos;
import pe.frioandino.solicitudes.usuarios.Usuario;
import pe.frioandino.solicitudes.usuarios.Usuario.Rol;
import pe.frioandino.solicitudes.usuarios.UsuarioService;

@Service
class SolicitudService {

    private static final String CORREO = "[^\\s@]+@[^\\s@]+\\.[^\\s@]+";
    private static final String TELEFONO = "\\+?([ ()-]*[0-9]){6,15}[ ()-]*";
    private static final Set<String> PRIORIDADES = Set.of("ALTA", "MEDIA", "BAJA");
    private static final Set<String> TIPOS_PROYECTO = Set.of("SUMINISTRO", "SUMINISTRO_E_INSTALACION");
    private static final Set<String> EVALUACIONES = Set.of("OPORTUNIDAD", "DESCARTAR");

    private final SolicitudRepository solicitudes;
    private final DocumentoRepository documentos;
    private final DocumentoService archivos;
    private final ArchivoStorage almacen;
    private final ClienteService clientes;
    private final UsuarioService usuarios;
    private final CatalogoService catalogos;
    private final Clock reloj;

    SolicitudService(SolicitudRepository solicitudes, DocumentoRepository documentos, DocumentoService archivos, ArchivoStorage almacen,
            ClienteService clientes, UsuarioService usuarios, CatalogoService catalogos, Clock reloj) {
        this.solicitudes = solicitudes;
        this.documentos = documentos;
        this.archivos = archivos;
        this.almacen = almacen;
        this.clientes = clientes;
        this.usuarios = usuarios;
        this.catalogos = catalogos;
        this.reloj = reloj;
    }

    /** RN-52 y RN-53 */
    @Transactional(readOnly = true)
    public List<Resumen> listar(String q, String tipo, List<String> estados, String alcance, Usuario u) {
        String elTipo = Textos.limpiar(tipo), elAlcance = Textos.limpiar(alcance);
        List<String> pedidos = estados.stream().map(Textos::limpiar).filter(Objects::nonNull).toList();
        Map<String, String> errores = new LinkedHashMap<>();
        if (elTipo != null && !catalogos.tiposOportunidad().contains(elTipo)) errores.put("tipo", "Valor desconocido.");
        if (!Stream.of(Estado.values()).map(Enum::name).toList().containsAll(pedidos)) errores.put("estado", "Valor desconocido.");
        if (elAlcance != null && !Set.of("MIAS", "TODAS").contains(elAlcance)) errores.put("alcance", "Valor desconocido.");
        if (!errores.isEmpty()) throw ErrorApi.invalido(errores);

        List<Estado> filtro = pedidos.isEmpty()
                ? Stream.of(Estado.values()).filter(e -> e != Estado.BORRADOR).toList()
                : pedidos.stream().map(Estado::valueOf).toList();
        boolean todas = elAlcance == null ? u.rol() == Rol.GERENCIA : elAlcance.equals("TODAS");
        LocalDate hoy = LocalDate.now(reloj);
        return solicitudes.listar(Textos.limpiar(q), elTipo, filtro, todas, u.id()).stream().map(s -> Resumen.de(s, hoy)).toList();
    }

    @Transactional(readOnly = true)
    public Detalle ver(long id, Usuario u) {
        Solicitud s = solicitudes.porId(id).filter(x -> Reglas.visible(x, u)).orElseThrow(ErrorApi::noExiste);
        LocalDate hoy = LocalDate.now(reloj);
        return new Detalle(Resumen.de(s, hoy), s.cliente(), s.ejecutivo(), s.asunto(), s.descripcion(), s.observaciones(), s.tipoProyecto(),
                s.marcas(), s.motivoObservacion(), solicitudes.seleccion(id).orElse(null), solicitudes.cotizacion(id).orElse(null),
                documentos.de(id), solicitudes.historial(id),
                s.numero() == null ? List.of() : solicitudes.revisiones(s.numero()).stream().map(r -> Resumen.de(r, hoy)).toList(),
                Reglas.permitidas(s, u));
    }

    @Transactional
    public Detalle registrar(Formulario f, Usuario u) {
        // RN-04
        if (u.rol() != Rol.EJECUTIVO) throw new ErrorApi(403, "Solo un Ejecutivo Comercial puede registrar solicitudes.");
        return guardar(f, null, u);
    }

    @Transactional
    public Detalle editar(long id, Formulario f, Usuario u) {
        Solicitud previa = solicitudes.bloquear(id).orElseThrow(ErrorApi::noExiste);
        Reglas.autorizar(previa, u, Accion.EDITAR);
        return guardar(f, previa, u);
    }

    /** RN-25 */
    @Transactional
    public void eliminarBorrador(long id, Usuario u) {
        Reglas.autorizar(solicitudes.bloquear(id).orElseThrow(ErrorApi::noExiste), u, Accion.ELIMINAR_BORRADOR);
        almacen.borrarAlConfirmar(documentos.rutas(id));
        solicitudes.eliminar(id);
    }

    /** Registrar, guardar borrador, descartar o corregir. previa es nula si la solicitud es nueva. */
    private Detalle guardar(Formulario f, Solicitud previa, Usuario u) {
        boolean porRegistrar = previa == null || previa.estado() == Estado.BORRADOR;
        boolean borrador = "true".equals(f.texto("borrador"));
        boolean descartar = !borrador && "DESCARTAR".equals(f.texto("evaluacion"));

        String documento = f.texto("cliente_numero_documento");
        Cliente cliente = ClienteService.esDocumento(documento) ? clientes.existente(documento).orElse(null) : null;
        // RN-11: el nombre de un cliente del ERP se ignora.
        boolean nombreEditable = cliente == null || !"ERP".equals(cliente.origen());
        List<Archivo> nuevos = f.archivos("archivos");
        LocalDate fecha = validarFormatos(f, previa, cliente, nombreEditable);
        Usuario ingeniero = f.texto("ingeniero_id") == null ? null : usuarios.ingenieroActivo(f.texto("ingeniero_id")).orElse(null);
        if (f.texto("ingeniero_id") != null && ingeniero == null) f.error("ingeniero_id", "Elige un ingeniero activo.");

        // RN-18: una registrada puede conservar su fecha aunque haya vencido.
        if (fecha != null && !borrador && !descartar && fecha.isBefore(LocalDate.now(reloj))
                && (porRegistrar || !fecha.equals(previa.fechaRequerida())))
            f.error("fecha_requerida", "La fecha no puede ser anterior a hoy.");
        // RN-24
        if (!porRegistrar && borrador) f.error("borrador", "Una solicitud registrada no puede volver a borrador.");
        if (!porRegistrar && "DESCARTAR".equals(f.texto("evaluacion"))) f.error("evaluacion", "Usa la acción Descartar.");

        if (descartar) {
            // RN-14
            Stream.of("proyecto", "descripcion", "motivo_descarte").forEach(f::obligatorio);
        } else if (!borrador) {
            validarCompleta(f, previa, cliente, nuevos);
        }
        f.exigirValido();

        long clienteId = clientes.guardar(new Cliente(documento, nombreEditable ? f.texto("cliente_nombre") : null,
                f.texto("cliente_sector"), f.texto("cliente_correo"), f.texto("cliente_telefono"), null));
        Estado estado = !porRegistrar ? previa.estado() : borrador ? Estado.BORRADOR : descartar ? Estado.DESCARTADO : Estado.OPORTUNIDAD;
        Integer numero = !porRegistrar ? previa.numero() : borrador ? null : (Integer) solicitudes.siguienteNumero();
        var datos = new Datos(numero, estado, clienteId, u.id(), ingeniero == null ? null : ingeniero.id(), f.texto("proyecto"),
                f.texto("asunto"), f.texto("descripcion"), f.texto("observaciones"), f.texto("tipo_proyecto"), f.lista("tipos_oportunidad"),
                f.lista("marcas"), f.texto("prioridad"), fecha);
        long id;
        if (previa == null) {
            id = solicitudes.insertar(datos);
        } else {
            id = previa.id();
            solicitudes.actualizar(id, datos);
        }
        archivos.adjuntar(id, nuevos, Origen.COMERCIAL);

        // RN-50: un borrador no deja historial.
        if (!porRegistrar) solicitudes.anotar(id, estado, estado, u.id(), cambios(previa, id), null);
        else if (!borrador)
            solicitudes.anotar(id, estado, previa == null ? null : Estado.BORRADOR, u.id(), descartar ? f.texto("motivo_descarte") : null, null);
        return ver(id, u);
    }

    /** RN-10, RN-12, RN-15, RN-16, RN-19 y RN-28: valen también para un borrador. Devuelve la fecha, o nulo si no llegó o es inválida. */
    private LocalDate validarFormatos(Formulario f, Solicitud previa, Cliente cliente, boolean nombreEditable) {
        f.maximo("proyecto", 150);
        f.maximo("asunto", 150);
        f.maximo("descripcion", 4000);
        f.maximo("observaciones", 2000);
        f.maximo("motivo_descarte", 1000);
        f.maximo("cliente_correo", 254);
        f.maximo("cliente_telefono", 30);
        if (nombreEditable) f.maximo("cliente_nombre", 200);

        String documento = f.texto("cliente_numero_documento");
        if (!ClienteService.esDocumento(documento)) f.error("cliente_numero_documento", ClienteService.DOCUMENTO_INVALIDO);
        else if (previa != null && previa.numeroRevision() > 1 && !documento.equals(previa.cliente().numeroDocumento()))
            f.error("cliente_numero_documento", "El cliente de una revisión no se puede cambiar.");
        else if (cliente == null && f.texto("cliente_nombre") == null) f.error("cliente_nombre", "Es un cliente nuevo: ingresa su nombre.");

        exigirFormato(f, "cliente_correo", v -> v.matches(CORREO), "Ingresa un correo válido.");
        exigirFormato(f, "cliente_telefono", v -> v.matches(TELEFONO), "Ingresa un teléfono válido, de 6 a 15 dígitos.");
        exigirFormato(f, "cliente_sector", catalogos.sectores()::contains, "Elige un sector de la lista.");
        exigirFormato(f, "prioridad", PRIORIDADES::contains, "Elige una prioridad válida.");
        exigirFormato(f, "tipo_proyecto", TIPOS_PROYECTO::contains, "Elige un tipo válido.");
        exigirFormato(f, "evaluacion", EVALUACIONES::contains, "Elige una evaluación válida.");

        List<String> tipos = f.lista("tipos_oportunidad");
        if (!catalogos.tiposOportunidad().containsAll(tipos)) f.error("tipos_oportunidad", "Elige tipos válidos.");
        List<String> admitidas = catalogos.marcas().stream().filter(m -> m.tiposOportunidad().stream().anyMatch(tipos::contains))
                .map(m -> m.nombre()).toList();
        if (!admitidas.containsAll(f.lista("marcas"))) f.error("marcas", "Elige marcas que correspondan a los tipos de oportunidad.");

        String fecha = f.texto("fecha_requerida");
        if (fecha == null) return null;
        try {
            if (fecha.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}")) return LocalDate.parse(fecha);
        } catch (DateTimeParseException e) {
            // Un día que no existe, como 2026-02-30.
        }
        f.error("fecha_requerida", "Ingresa una fecha válida.");
        return null;
    }

    private static void exigirFormato(Formulario f, String campo, Predicate<String> valido, String mensaje) {
        String valor = f.texto(campo);
        if (valor != null && !valido.test(valor)) f.error(campo, mensaje);
    }

    /** RN-13: del cliente vale lo que ya está guardado; de los archivos, también. */
    private void validarCompleta(Formulario f, Solicitud previa, Cliente cliente, List<Archivo> nuevos) {
        Stream.of("proyecto", "tipo_proyecto", "asunto", "descripcion", "ingeniero_id", "fecha_requerida", "prioridad").forEach(f::obligatorio);
        if (cliente == null || cliente.nombre() == null) f.obligatorio("cliente_nombre");
        if (cliente == null || cliente.sector() == null) f.obligatorio("cliente_sector");
        if (cliente == null || cliente.correo() == null) f.obligatorio("cliente_correo");
        if (cliente == null || cliente.telefono() == null) f.obligatorio("cliente_telefono");
        if (f.lista("tipos_oportunidad").isEmpty()) f.falta("tipos_oportunidad", Formulario.OBLIGATORIO);
        if (f.lista("marcas").isEmpty()) f.falta("marcas", Formulario.OBLIGATORIO);
        if (nuevos.isEmpty() && (previa == null || documentos.contar(previa.id(), Origen.COMERCIAL) == 0))
            f.falta("archivos", "Adjunta al menos un archivo.");
    }

    private String cambios(Solicitud previa, long id) {
        Solicitud ahora = solicitudes.porId(id).orElseThrow();
        List<String> cambios = new ArrayList<>(List.of("Datos modificados"));
        if (!ahora.cliente().numeroDocumento().equals(previa.cliente().numeroDocumento()))
            cambios.add("Cliente cambiado a " + ahora.cliente().nombre());
        if (!Objects.equals(ahora.ingeniero(), previa.ingeniero())) cambios.add("Reasignado a " + ahora.ingeniero().nombre());
        return String.join(". ", cambios);
    }
}
