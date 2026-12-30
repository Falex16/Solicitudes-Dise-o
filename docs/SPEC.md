# SPEC · Control de Solicitudes de Diseño

Caso propio (Camino B) · Autor: Fabrizio Peña · Versión: v1.5 · Fecha: 30-dic-2026

> Datos ficticios. Este documento manda: si el código y la SPEC no coinciden, se corrige uno de los dos a propósito.

## 1. Problema y objetivo

Las solicitudes de diseño entre Comercial e Ingeniería se manejan por correo, mensajería y hojas de cálculo: no se sabe en qué estado está cada una, se pierden documentos y las cotizaciones quedan sin seguimiento.
Con el sistema, cada solicitud tiene un responsable, un estado, un plazo, sus archivos y su historial en un solo lugar.

## 2. Usuarios y roles

| Rol | Qué necesita | Pantallas |
|---|---|---|
| Ejecutivo Comercial (`EJECUTIVO`) | Registrar, corregir, cotizar, cerrar, descartar y reasignar | Solicitudes, Registro, Detalle |
| Ingeniero de Diseño (`INGENIERO`) | Atender, observar y subir la selección técnica | Solicitudes, Detalle |
| Gerencia (`GERENCIA`) | Consultar todo, sin modificar nada | Solicitudes, Detalle |

Esta versión no tiene inicio de sesión (ADR-0002): es una demostración. Al abrir, entra con el Ejecutivo de prueba y el selector "Ver como" del menú cambia entre los usuarios ficticios, uno o más por rol; la elección se conserva al recargar. Al migrar a GESTOR, el usuario vendrá de la sesión que ya existe allí (usuarios del ERP).
El rol decide lo que cada uno puede hacer, y siempre lo valida el servidor.

## 3. Historias de usuario del MVP

### HU1 · Registrar solicitud
Como Ejecutivo Comercial quiero registrar el requerimiento de un cliente para que Ingeniería lo atienda.
- CA1: busco al cliente por DNI o RUC; si existe se completan sus datos y si no, lo registro. El documento identifica al cliente y no se corrige; sector, correo y teléfono se pueden completar o corregir, y también el nombre si el cliente es de origen `NUEVO`. El nombre de un cliente del ERP está bloqueado. La corrección vale para todas sus solicitudes.
- CA2: para registrar como oportunidad, corregir o reenviar, todo es obligatorio excepto observaciones: del cliente, documento, nombre, sector, correo y teléfono; de la solicitud, proyecto, tipo de proyecto, tipos de oportunidad, marcas, ingeniero, fecha requerida, prioridad, asunto, descripción y al menos un archivo. Cada dato que falta se marca con su mensaje. La fecha requerida no puede ser anterior a hoy, salvo que una solicitud ya registrada conserve la que tenía.
- CA3: si hay un solo ingeniero activo, aparece preseleccionado.
- CA4: al registrar obtiene el código `SOL-0001` y el estado `OPORTUNIDAD`; si la evaluación es descarte, exige solo cliente (documento y nombre), proyecto, descripción y motivo, y queda `DESCARTADO`, también con código.
- CA5: puedo guardar un borrador, visible solo para mí y sin código, con datos incompletos (mínimo el cliente); puedo completarlo y registrarlo, o eliminarlo.
- CA6: puedo elegir varios tipos de oportunidad; las marcas disponibles son las de esos tipos (§6). Al quitar un tipo se quitan sus marcas.
- CA7: antes de salir de un formulario con cambios sin guardar, el sistema avisa.

### HU2 · Ver solicitudes en tablero y lista
Como usuario quiero ver las solicitudes en tablero o en lista para saber qué está pendiente y atrasado.
- CA1: un botón cambia entre Tablero y Lista; ambas usan los mismos filtros.
- CA2: el tablero tiene columnas `OPORTUNIDAD`, `OBSERVADO`, `TRABAJANDO`, `ATENDIDO` y `ENVIADO`; las cerradas se ven con el filtro "Ver cerradas" y mis borradores con "Mis borradores" (solo Ejecutivo).
- CA3: las tarjetas no se arrastran; al abrirlas se llega al detalle.
- CA4: cada solicitud muestra semáforo con texto: vencida, por vencer (2 días o menos) o a tiempo. No lo llevan los borradores ni las cerradas.
- CA5: la lista permite buscar por código, cliente o proyecto, filtrar y ordenar.
- CA6: el Ingeniero ve por defecto las asignadas a él; el Ejecutivo, las suyas; Gerencia, todas. Un filtro cambia entre "Mis solicitudes" y "Todas".

### HU3 · Atender o devolver la solicitud
Como Ingeniero de Diseño quiero atender la solicitud o devolverla para no trabajar con información incompleta.
- CA1: "Atender" pasa de `OPORTUNIDAD` a `TRABAJANDO`.
- CA2: "Observar" exige motivo y pasa a `OBSERVADO`.
- CA3: el Ejecutivo corrige y reenvía; vuelve a `OPORTUNIDAD`. También puede editar mientras siga en `OPORTUNIDAD`; puede incluso pasarla a otro cliente (otro DNI o RUC), salvo en una revisión. Si cambia el cliente o el ingeniero, el historial lo dice.
- CA4: la selección técnica exige asunto, descripción y archivo, y pasa a `ATENDIDO`.
- CA5: en `ATENDIDO` puedo modificarla; si la elimino, vuelve a `TRABAJANDO` y se borran sus archivos y la cotización guardada sin enviar, porque se basaba en ella.

### HU4 · Cotizar y enviar
Como Ejecutivo Comercial quiero registrar y enviar la cotización para responder al cliente.
- CA1: solo disponible en `ATENDIDO`.
- CA2: puedo guardarla sin enviar.
- CA3: para enviar son obligatorios correo, asunto, descripción, archivo, monto y moneda (`PEN` o `USD`).
- CA4: el envío es simulado en local y pasa a `ENVIADO`; no se puede enviar dos veces.

### HU5 · Registrar resultado y revisiones
Como Ejecutivo Comercial quiero registrar la respuesta del cliente para cerrar la oportunidad o revisarla.
- CA1: desde `ENVIADO`: `ADJUDICADO`, `PERDIDO` o `REVISION`.
- CA2: `PERDIDO` exige motivo; el comentario es opcional y queda en el historial junto al motivo.
- CA3: `REVISION` deja la original en ese estado y crea `SOL-0001-R2` en `OPORTUNIDAD`, con los datos y los archivos de Comercial copiados; la selección y la cotización empiezan de cero. Hereda la fecha requerida aunque esté vencida.

### HU6 · Detalle, historial y control
Como usuario quiero ver todo sobre una solicitud en una página para no depender del correo.
- CA1: muestra barra de avance, datos, archivos, selección, cotización, revisiones e historial con usuario, fecha, motivo y comentario.
- CA2: un solo botón principal según estado y rol.
- CA3: el Ejecutivo dueño puede descartar (con motivo) y reasignar a otro ingeniero activo, mientras no esté cerrada ni sea borrador.
- CA4: Gerencia no tiene acciones; el servidor rechaza cualquier intento con 403.
- CA5: quien puede modificar una parte puede quitar sus archivos, pero no el único que queda en los de Comercial de una solicitud registrada o en los de la selección.

## 4. Estados y transiciones

| Desde | Acción | Quién | Hacia |
|---|---|---|---|
| (nuevo) | Registrar / registrar como descarte | Ejecutivo | `OPORTUNIDAD` / `DESCARTADO` |
| (nuevo) | Guardar borrador | Ejecutivo | `BORRADOR` |
| `BORRADOR` | Registrar / registrar como descarte | Ejecutivo dueño | `OPORTUNIDAD` / `DESCARTADO` |
| `BORRADOR` | Eliminar | Ejecutivo dueño | (se borra) |
| `OPORTUNIDAD` | Atender | Ingeniero | `TRABAJANDO` |
| `OPORTUNIDAD`, `TRABAJANDO` | Observar | Ingeniero | `OBSERVADO` |
| `OBSERVADO` | Reenviar | Ejecutivo | `OPORTUNIDAD` |
| `TRABAJANDO` | Registrar selección | Ingeniero | `ATENDIDO` |
| `ATENDIDO` | Eliminar selección | Ingeniero | `TRABAJANDO` |
| `ATENDIDO` | Enviar cotización | Ejecutivo | `ENVIADO` |
| `ENVIADO` | Resultado | Ejecutivo | `ADJUDICADO`, `PERDIDO`, `REVISION` |
| No cerrada, salvo `BORRADOR` | Descartar | Ejecutivo dueño | `DESCARTADO` |
| `BORRADOR`, `OPORTUNIDAD`, `OBSERVADO` | Editar | Ejecutivo dueño | (no cambia) |
| `ATENDIDO` | Modificar selección | Ingeniero | (no cambia) |
| `ATENDIDO` | Guardar cotización sin enviar | Ejecutivo | (no cambia) |
| No cerrada, salvo `BORRADOR` | Reasignar | Ejecutivo dueño | (no cambia) |

Cerradas: `ADJUDICADO`, `PERDIDO`, `DESCARTADO`, `REVISION`. Una transición no listada responde 409.
Solo escriben el Ejecutivo dueño y el Ingeniero asignado; cualquier otro recibe 403, que se evalúa antes que el 409. Leer un borrador ajeno responde 404.

## 5. Pantallas

| Pantalla | HU | Estados de UI | Datos |
|---|---|---|---|
| Solicitudes (tablero y lista) | HU2 | cargando, vacío, error, éxito | código, cliente, proyecto, estado, prioridad, semáforo, responsable |
| Registro / edición | HU1, HU3 | cargando, error, éxito | cliente, proyecto, ingeniero, fecha, prioridad, archivos |
| Detalle (con formularios de selección, cotización y resultado) | HU3–HU6 | cargando, vacío, error, éxito | todo lo de la solicitud |

**Prototipo:** `docs/prototipo/index.html`, navegable y aprobado el 23-dic-2026 (tablero, lista, registro y detalle). Su pantalla de ingreso ya no aplica.

## 6. Entidades

| Entidad | Campos principales | Relación |
|---|---|---|
| `usuario` | nombre, correo, rol, activo | |
| `cliente` | numero_documento (único; 8 dígitos = DNI, 11 = RUC), nombre, sector, correo, telefono, origen (`ERP`, `NUEVO`) | 1:N solicitud |
| `solicitud` | codigo, numero_revision, proyecto, asunto, descripcion, tipo_proyecto, estado, prioridad, fecha_requerida | cliente, ejecutivo, ingeniero, solicitud_origen |
| `solicitud_tipo`, `solicitud_marca` | tipo de oportunidad y marca | N:M |
| `sector`, `tipo_oportunidad`, `marca`, `marca_tipo` | catálogos | |
| `seleccion` | asunto, descripcion | 1:1 solicitud |
| `cotizacion` | codigo, correo_destino, asunto, descripcion, monto_centimos, moneda, fecha_envio | 1:1 solicitud |
| `documento` | nombre, ruta, origen | N:1 solicitud |
| `historial_estado` | estado, estado_anterior, usuario, fecha_hora, motivo, comentario | N:1 solicitud |

**Catálogos** (los sirve la API):
- Sector: Administrador, Alimentos, Arquitectura, Automotriz, Banco, Cliente Final, Constructora, Educación, Horeca, Industria, Ingeniería, Inmobiliaria, Instalador, Mina, Retail, Salud, Transporte.
- Marcas por tipo de oportunidad:

| Tipo | Marcas |
|---|---|
| VRF / VRV (`VRF_VRV`) | LG, Midea, Daikin |
| Ventilación Mecánica (`VENTILACION_MECANICA`) | S&P |
| Refrigeración (`REFRIGERACION`) | Elgin, Copeland |
| HVAC-R (`HVAC_R`) | todas las anteriores |

El modelo completo está en `docs/backend/03-modelo-datos.md`.

Convenciones: `snake_case`, montos en céntimos enteros, fechas `YYYY-MM-DD`, enumeraciones en MAYÚSCULAS.

## 7. Preguntas en lenguaje natural (Módulo 3)

- "¿Qué solicitudes llevan más de 3 días sin atender?" → solicitud, historial_estado
- "¿Cuánto se adjudicó este mes por tipo de oportunidad?" → solicitud, cotizacion, solicitud_tipo (separado por moneda)
- "¿Cuál es el motivo más frecuente de pérdida?" → historial_estado
- "¿Cuál es el tiempo promedio de atención?" → historial_estado

Consultas de solo lectura y respetando lo que cada rol puede ver: todos ven todo menos los borradores, que el usuario lector no lee.

## 8. Funcionalidad para los agentes (Módulo 4)

Panel de indicadores: solicitudes abiertas, atrasadas, días promedio de atención y porcentaje adjudicado.

## 9. Fuera de alcance del curso

Integración real con el ERP (se simula con clientes ficticios), correo real y n8n, seguimiento automático, Power BI, inicio de sesión, administración de usuarios y catálogos, migración a GESTOR, app móvil.

## 10. Requisitos no funcionales

Permisos validados en el servidor · demostración local, no se publica en internet · PostgreSQL con migraciones · secretos en `.env` · tipos y tamaño de archivo validados (PDF, imagen, Office; 10 MB por archivo, 10 archivos y 50 MB por envío) · accesibilidad básica · diseño adaptable · cero datos reales.

## 11. Supuestos confirmados (30-dic-2026)

- "Por vencer" = 2 días o menos.
- Límite de 10 MB por archivo.
- El tiempo de atención va desde el registro hasta el primer `ATENDIDO`. Cada revisión se mide aparte.
- "Hoy" es la fecha de Lima, calculada en el servidor.
