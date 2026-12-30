-- Vistas y permisos del usuario lector (docs/backend/03-modelo-datos.md §5).
-- El rol solicitudes_lector se crea antes, a mano: docs/backend/05-conexiones.md §3.
-- security_barrier: sin él, una condición de quien consulta podría evaluarse sobre los borradores antes de excluirlos.

CREATE SCHEMA consulta;

CREATE VIEW consulta.solicitud WITH (security_barrier) AS
  SELECT t.id, t.numero, t.numero_revision, t.codigo, t.solicitud_origen_id, t.estado, t.cliente_id,
         t.ejecutivo_id, t.ingeniero_id, t.proyecto, t.asunto, t.descripcion, t.observaciones, t.tipo_proyecto,
         t.prioridad, t.fecha_requerida, t.motivo_observacion, t.creado_en
  FROM public.solicitud t
  WHERE t.estado <> 'BORRADOR';
COMMENT ON VIEW consulta.solicitud IS 'Solicitudes de diseño registradas. No incluye borradores.';
COMMENT ON COLUMN consulta.solicitud.id IS 'Identificador interno.';
COMMENT ON COLUMN consulta.solicitud.numero IS 'Número correlativo; las revisiones de una solicitud lo comparten.';
COMMENT ON COLUMN consulta.solicitud.numero_revision IS '1 en la original; 2 o más en sus revisiones.';
COMMENT ON COLUMN consulta.solicitud.codigo IS 'Código visible, como SOL-0001 o SOL-0001-R2.';
COMMENT ON COLUMN consulta.solicitud.solicitud_origen_id IS 'Revisión anterior: solicitud.id. Vacío en la original.';
COMMENT ON COLUMN consulta.solicitud.estado IS 'OPORTUNIDAD, OBSERVADO, TRABAJANDO, ATENDIDO, ENVIADO (abiertas); ADJUDICADO, PERDIDO, REVISION, DESCARTADO (cerradas).';
COMMENT ON COLUMN consulta.solicitud.cliente_id IS 'Cliente: cliente.id.';
COMMENT ON COLUMN consulta.solicitud.ejecutivo_id IS 'Ejecutivo Comercial dueño: usuario.id.';
COMMENT ON COLUMN consulta.solicitud.ingeniero_id IS 'Ingeniero de Diseño asignado: usuario.id.';
COMMENT ON COLUMN consulta.solicitud.proyecto IS 'Nombre del proyecto.';
COMMENT ON COLUMN consulta.solicitud.asunto IS 'Asunto del requerimiento.';
COMMENT ON COLUMN consulta.solicitud.descripcion IS 'Descripción del requerimiento.';
COMMENT ON COLUMN consulta.solicitud.observaciones IS 'Notas opcionales del Ejecutivo.';
COMMENT ON COLUMN consulta.solicitud.tipo_proyecto IS 'SUMINISTRO o SUMINISTRO_E_INSTALACION.';
COMMENT ON COLUMN consulta.solicitud.prioridad IS 'ALTA, MEDIA o BAJA.';
COMMENT ON COLUMN consulta.solicitud.fecha_requerida IS 'Fecha en que se necesita la respuesta. Una abierta con fecha pasada está atrasada.';
COMMENT ON COLUMN consulta.solicitud.motivo_observacion IS 'Qué debe corregir el Ejecutivo, cuando está en OBSERVADO.';
COMMENT ON COLUMN consulta.solicitud.creado_en IS 'Cuándo se creó, incluso si nació como borrador. La fecha de registro es la primera de historial_estado.';

CREATE VIEW consulta.solicitud_tipo WITH (security_barrier) AS
  SELECT t.id, t.solicitud_id, t.tipo_oportunidad, t.creado_en
  FROM public.solicitud_tipo t
  WHERE EXISTS (SELECT 1 FROM public.solicitud s WHERE s.id = t.solicitud_id AND s.estado <> 'BORRADOR');
COMMENT ON VIEW consulta.solicitud_tipo IS 'Tipos de oportunidad de cada solicitud. Una solicitud puede tener varios.';
COMMENT ON COLUMN consulta.solicitud_tipo.id IS 'Identificador interno.';
COMMENT ON COLUMN consulta.solicitud_tipo.solicitud_id IS 'Solicitud: solicitud.id.';
COMMENT ON COLUMN consulta.solicitud_tipo.tipo_oportunidad IS 'Tipo: tipo_oportunidad.codigo.';
COMMENT ON COLUMN consulta.solicitud_tipo.creado_en IS 'Cuándo se registró la fila.';

CREATE VIEW consulta.solicitud_marca WITH (security_barrier) AS
  SELECT t.id, t.solicitud_id, t.marca, t.creado_en
  FROM public.solicitud_marca t
  WHERE EXISTS (SELECT 1 FROM public.solicitud s WHERE s.id = t.solicitud_id AND s.estado <> 'BORRADOR');
COMMENT ON VIEW consulta.solicitud_marca IS 'Marcas de cada solicitud. Una solicitud puede tener varias.';
COMMENT ON COLUMN consulta.solicitud_marca.id IS 'Identificador interno.';
COMMENT ON COLUMN consulta.solicitud_marca.solicitud_id IS 'Solicitud: solicitud.id.';
COMMENT ON COLUMN consulta.solicitud_marca.marca IS 'Marca: marca.nombre.';
COMMENT ON COLUMN consulta.solicitud_marca.creado_en IS 'Cuándo se registró la fila.';

CREATE VIEW consulta.documento WITH (security_barrier) AS
  SELECT t.id, t.solicitud_id, t.nombre, t.origen, t.creado_en
  FROM public.documento t
  WHERE EXISTS (SELECT 1 FROM public.solicitud s WHERE s.id = t.solicitud_id AND s.estado <> 'BORRADOR');
COMMENT ON VIEW consulta.documento IS 'Archivos adjuntos de las solicitudes registradas.';
COMMENT ON COLUMN consulta.documento.id IS 'Identificador interno.';
COMMENT ON COLUMN consulta.documento.solicitud_id IS 'Solicitud: solicitud.id.';
COMMENT ON COLUMN consulta.documento.nombre IS 'Nombre del archivo.';
COMMENT ON COLUMN consulta.documento.origen IS 'Quién lo adjuntó: COMERCIAL, INGENIERIA (selección técnica) o COTIZACION.';
COMMENT ON COLUMN consulta.documento.creado_en IS 'Cuándo se registró la fila.';

CREATE VIEW consulta.usuario AS
  SELECT t.id, t.nombre, t.rol, t.activo, t.creado_en
  FROM public.usuario t;
COMMENT ON VIEW consulta.usuario IS 'Usuarios del sistema. Sin su correo.';
COMMENT ON COLUMN consulta.usuario.id IS 'Identificador interno.';
COMMENT ON COLUMN consulta.usuario.nombre IS 'Nombre completo.';
COMMENT ON COLUMN consulta.usuario.rol IS 'EJECUTIVO, INGENIERO o GERENCIA.';
COMMENT ON COLUMN consulta.usuario.activo IS 'false si ya no usa el sistema.';
COMMENT ON COLUMN consulta.usuario.creado_en IS 'Cuándo se registró la fila.';

CREATE VIEW consulta.cliente AS
  SELECT t.id, t.numero_documento, t.nombre, t.sector, t.correo, t.telefono, t.origen, t.creado_en
  FROM public.cliente t;
COMMENT ON VIEW consulta.cliente IS 'Clientes.';
COMMENT ON COLUMN consulta.cliente.id IS 'Identificador interno.';
COMMENT ON COLUMN consulta.cliente.numero_documento IS 'DNI de 8 dígitos o RUC de 11.';
COMMENT ON COLUMN consulta.cliente.nombre IS 'Nombre o razón social.';
COMMENT ON COLUMN consulta.cliente.sector IS 'Sector: sector.nombre.';
COMMENT ON COLUMN consulta.cliente.correo IS 'Correo de contacto.';
COMMENT ON COLUMN consulta.cliente.telefono IS 'Teléfono de contacto.';
COMMENT ON COLUMN consulta.cliente.origen IS 'ERP o NUEVO (creado en este sistema).';
COMMENT ON COLUMN consulta.cliente.creado_en IS 'Cuándo se registró la fila.';

CREATE VIEW consulta.seleccion AS
  SELECT t.id, t.solicitud_id, t.asunto, t.descripcion, t.creado_en
  FROM public.seleccion t;
COMMENT ON VIEW consulta.seleccion IS 'Selección técnica del Ingeniero. Como máximo una por solicitud.';
COMMENT ON COLUMN consulta.seleccion.id IS 'Identificador interno.';
COMMENT ON COLUMN consulta.seleccion.solicitud_id IS 'Solicitud: solicitud.id.';
COMMENT ON COLUMN consulta.seleccion.asunto IS 'Asunto.';
COMMENT ON COLUMN consulta.seleccion.descripcion IS 'Descripción de la selección.';
COMMENT ON COLUMN consulta.seleccion.creado_en IS 'Cuándo se registró la fila.';

CREATE VIEW consulta.cotizacion AS
  SELECT t.id, t.solicitud_id, t.codigo, t.correo_destino, t.asunto, t.descripcion, t.monto_centimos, t.moneda,
         t.fecha_envio, t.creado_en
  FROM public.cotizacion t;
COMMENT ON VIEW consulta.cotizacion IS 'Cotización de cada solicitud. Como máximo una por solicitud.';
COMMENT ON COLUMN consulta.cotizacion.id IS 'Identificador interno.';
COMMENT ON COLUMN consulta.cotizacion.solicitud_id IS 'Solicitud: solicitud.id.';
COMMENT ON COLUMN consulta.cotizacion.codigo IS 'Código visible, como COT-0001.';
COMMENT ON COLUMN consulta.cotizacion.correo_destino IS 'Correo del cliente al que se envía.';
COMMENT ON COLUMN consulta.cotizacion.asunto IS 'Asunto.';
COMMENT ON COLUMN consulta.cotizacion.descripcion IS 'Descripción.';
COMMENT ON COLUMN consulta.cotizacion.monto_centimos IS 'Monto en céntimos: dividir entre 100. No sumar monedas distintas.';
COMMENT ON COLUMN consulta.cotizacion.moneda IS 'PEN (soles) o USD (dólares).';
COMMENT ON COLUMN consulta.cotizacion.fecha_envio IS 'Cuándo se envió. Vacía si solo está guardada.';
COMMENT ON COLUMN consulta.cotizacion.creado_en IS 'Cuándo se registró la fila.';

CREATE VIEW consulta.historial_estado AS
  SELECT t.id, t.solicitud_id, t.estado, t.estado_anterior, t.usuario_id, t.fecha_hora, t.motivo, t.comentario
  FROM public.historial_estado t;
COMMENT ON VIEW consulta.historial_estado IS 'Cambios y notas de cada solicitud, en orden de id. Es cambio de estado solo si estado_anterior IS DISTINCT FROM estado.';
COMMENT ON COLUMN consulta.historial_estado.id IS 'Identificador interno.';
COMMENT ON COLUMN consulta.historial_estado.solicitud_id IS 'Solicitud: solicitud.id.';
COMMENT ON COLUMN consulta.historial_estado.estado IS 'Estado que queda tras la acción.';
COMMENT ON COLUMN consulta.historial_estado.estado_anterior IS 'Estado previo. Vacío si la solicitud nace en esta fila; igual a estado si es una nota.';
COMMENT ON COLUMN consulta.historial_estado.usuario_id IS 'Quién lo hizo: usuario.id.';
COMMENT ON COLUMN consulta.historial_estado.fecha_hora IS 'Cuándo ocurrió.';
COMMENT ON COLUMN consulta.historial_estado.motivo IS 'Texto del motivo. Con estado PERDIDO: PRECIO, PLAZO, COMPETENCIA, SIN_RESPUESTA u OTRO.';
COMMENT ON COLUMN consulta.historial_estado.comentario IS 'Comentario opcional del resultado.';

CREATE VIEW consulta.sector AS
  SELECT t.id, t.nombre, t.creado_en
  FROM public.sector t;
COMMENT ON VIEW consulta.sector IS 'Catálogo de sectores de los clientes.';
COMMENT ON COLUMN consulta.sector.id IS 'Identificador interno.';
COMMENT ON COLUMN consulta.sector.nombre IS 'Nombre del sector.';
COMMENT ON COLUMN consulta.sector.creado_en IS 'Cuándo se registró la fila.';

CREATE VIEW consulta.tipo_oportunidad AS
  SELECT t.id, t.codigo, t.nombre, t.creado_en
  FROM public.tipo_oportunidad t;
COMMENT ON VIEW consulta.tipo_oportunidad IS 'Catálogo de tipos de oportunidad.';
COMMENT ON COLUMN consulta.tipo_oportunidad.id IS 'Identificador interno.';
COMMENT ON COLUMN consulta.tipo_oportunidad.codigo IS 'Código, como VRF_VRV.';
COMMENT ON COLUMN consulta.tipo_oportunidad.nombre IS 'Nombre para mostrar.';
COMMENT ON COLUMN consulta.tipo_oportunidad.creado_en IS 'Cuándo se registró la fila.';

CREATE VIEW consulta.marca AS
  SELECT t.id, t.nombre, t.creado_en
  FROM public.marca t;
COMMENT ON VIEW consulta.marca IS 'Catálogo de marcas.';
COMMENT ON COLUMN consulta.marca.id IS 'Identificador interno.';
COMMENT ON COLUMN consulta.marca.nombre IS 'Nombre de la marca.';
COMMENT ON COLUMN consulta.marca.creado_en IS 'Cuándo se registró la fila.';

CREATE VIEW consulta.marca_tipo AS
  SELECT t.id, t.marca, t.tipo_oportunidad, t.creado_en
  FROM public.marca_tipo t;
COMMENT ON VIEW consulta.marca_tipo IS 'Qué marcas corresponden a cada tipo de oportunidad.';
COMMENT ON COLUMN consulta.marca_tipo.id IS 'Identificador interno.';
COMMENT ON COLUMN consulta.marca_tipo.marca IS 'Marca: marca.nombre.';
COMMENT ON COLUMN consulta.marca_tipo.tipo_oportunidad IS 'Tipo: tipo_oportunidad.codigo.';
COMMENT ON COLUMN consulta.marca_tipo.creado_en IS 'Cuándo se registró la fila.';

GRANT USAGE ON SCHEMA consulta TO solicitudes_lector;
GRANT SELECT ON ALL TABLES IN SCHEMA consulta TO solicitudes_lector;
