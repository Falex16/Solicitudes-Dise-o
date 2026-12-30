# 01 · Reglas de negocio y permisos

Fuentes: `docs/SPEC.md` v1.5, `docs/contrato/openapi.yaml` 1.0.0 y `frontend/src/mocks/reglas.ts`. Todas las reglas se aplican en el servidor, en la capa service, salvo las que dicen otra cosa.
"Se rechaza" significa que no se guarda nada, ni siquiera en el historial.

## 1. Orden de evaluación

Cuando una petición incumple varias reglas, responde la primera de esta lista:

1. **401** sin sesión (RN-01).
2. **403** sin token CSRF (RN-02) o Gerencia escribiendo (RN-03).
3. **400** petición mal formada (RN-57) o **413** demasiado grande (RN-21).
4. **404** no existe (RN-07) y, en lecturas, borrador ajeno (RN-06).
5. **422** solo si `accion` es desconocida en `POST /solicitudes/{id}/acciones`: sin ella no se sabe qué permiso revisar.
6. **403** por rol o dueño (RN-04, RN-05).
7. **409** por estado (RN-30).
8. **422** por datos, con todos los campos incorrectos a la vez en `campos`.

## 2. Reglas

Numeradas por grupos; los saltos son a propósito.

### Acceso

| N.º | Regla | Si se incumple | HTTP | HU |
|---|---|---|---|---|
| RN-01 | Toda operación exige sesión de un usuario activo, salvo `POST /sesion`. Se comprueba en cada petición: si el usuario se desactiva, su sesión deja de valer | Se rechaza | 401 | todas |
| RN-02 | Toda escritura, salvo `POST /sesion`, exige la cabecera `X-XSRF-TOKEN` igual a la cookie `XSRF-TOKEN` | Se rechaza | 403 | todas |
| RN-03 | `GERENCIA` no escribe nada, exista o no el recurso, salvo `POST /sesion`, que usa para cambiar de usuario | Se rechaza | 403 | HU6 |
| RN-04 | Solo un `EJECUTIVO` registra solicitudes y borradores; queda como dueño | Se rechaza | 403 | HU1 |
| RN-05 | Sobre una solicitud solo escriben su Ejecutivo dueño y su Ingeniero asignado, cada uno en sus acciones (§4) | Se rechaza | 403 | HU3–HU6 |
| RN-06 | Un borrador solo lo ve su dueño, también sus archivos, y nunca aparece en la lista de otro | Al leer, como si no existiera; al escribir, sin permiso | 404 / 403 | HU1 |
| RN-07 | El recurso pedido debe existir | Se rechaza | 404 | todas |
| RN-08 | `POST /sesion` solo existe con el perfil `demo` y solo acepta el correo de un usuario de prueba activo | Correo inválido: 422. Sin el perfil, la ruta no existe y responde 401 | 422 / 401 | — |

### Registro y edición

| N.º | Regla | Si se incumple | HTTP | HU |
|---|---|---|---|---|
| RN-10 | `cliente_numero_documento` tiene 8 dígitos (DNI) u 11 (RUC). Es obligatorio siempre, también en un borrador | Se rechaza | 422 | HU1 |
| RN-11 | En un cliente existente se corrigen sector, correo y teléfono, y el nombre solo si su origen es `NUEVO`. Un dato vacío no borra el guardado. La corrección vale para todas sus solicitudes, y ocurre también al guardar un borrador. Si dos la corrigen a la vez, gana la última | El nombre enviado para un cliente `ERP` se ignora, sin error | — | HU1 |
| RN-12 | Un cliente que no existe se crea con origen `NUEVO` y exige nombre. Si otro lo creó en ese instante, se usa ese y se aplica RN-11 | Se rechaza | 422 | HU1 |
| RN-13 | Para registrar o corregir es obligatorio todo menos `observaciones`: del cliente, nombre, sector, correo y teléfono (vale lo ya guardado); de la solicitud, proyecto, tipo de proyecto, al menos un tipo de oportunidad y una marca, ingeniero, fecha, prioridad, asunto, descripción y al menos un archivo de Comercial (guardado o nuevo) | Se rechaza | 422 | HU1, HU3 |
| RN-14 | Con `evaluacion=DESCARTAR` solo se exigen cliente (documento y nombre), proyecto, descripción y `motivo_descarte`; queda `DESCARTADO`, con código | Se rechaza | 422 | HU1 |
| RN-15 | Un formato inválido o un valor fuera de catálogo se rechaza siempre, también en un borrador: correo (`^[^\s@]+@[^\s@]+\.[^\s@]+$`, no `@Email`), teléfono (6 a 15 dígitos, patrón del contrato), sector, prioridad, tipo de proyecto, tipos, evaluación y fecha `YYYY-MM-DD` que exista | Se rechaza | 422 | HU1 |
| RN-16 | Cada marca corresponde a alguno de los tipos de oportunidad elegidos | Se rechaza | 422 | HU1 |
| RN-17 | El ingeniero elegido existe, tiene rol `INGENIERO` y está activo | Se rechaza | 422 | HU1, HU6 |
| RN-18 | La fecha requerida no es anterior a hoy (Lima). No se aplica en un borrador ni en un descarte, ni cuando una solicitud registrada conserva la que tenía | Se rechaza | 422 | HU1 |
| RN-19 | Longitudes máximas: proyecto y asunto 150; descripción 4000; observaciones 2000; motivo, `motivo_descarte` y comentario 1000; nombre del cliente 200; correo 254; teléfono 30. Antes de contar y guardar, `\r\n` se convierte en `\n`, porque el navegador envía así los saltos de un formulario, y se quita el carácter nulo, que PostgreSQL no admite | Se rechaza | 422 | HU1, HU3–HU5 |
| RN-20 | Archivos: extensión pdf, png, jpg, jpeg, webp, doc, docx, xls, xlsx, ppt o pptx, en mayúsculas o minúsculas; hasta 10 MB cada uno (1 MB = 1 048 576 bytes, también en RN-21); nombre de hasta 255 caracteres; 10 por petición. Las partes sin nombre y sin contenido se ignoran | Se rechaza | 422 | HU1, HU3, HU4 |
| RN-21 | Los archivos de una petición no suman más de 50 MB. Solo se aplica a formularios | Se rechaza | 413 | HU1, HU3, HU4 |
| RN-22 | Al registrar (también un descarte) se asigna el siguiente número: `SOL-0001`; desde el 10000 usa los dígitos que necesite. Un borrador no tiene código. Puede haber saltos en la numeración | — | — | HU1 |
| RN-23 | Se edita solo en `BORRADOR`, `OPORTUNIDAD` u `OBSERVADO`. Editar no cambia el estado, salvo registrar un borrador | Se rechaza | 409 | HU1, HU3 |
| RN-24 | Una solicitud registrada no vuelve a borrador (`borrador=true`) ni se descarta por `PUT` (`evaluacion=DESCARTAR`): se usa la acción Descartar | Se rechaza | 422 | HU1 |
| RN-25 | Solo se elimina un `BORRADOR`. Se borra con sus archivos; el cliente que creó se conserva | Se rechaza | 409 | HU1 |
| RN-26 | No se elimina el único archivo de Comercial de una solicitud registrada ni el único de la selección. En un borrador y en la cotización sí | Se rechaza | 409 | HU6 |
| RN-27 | Quitar un archivo sigue el permiso y el estado de su origen: `COMERCIAL` como Editar, `INGENIERIA` como Modificar selección, `COTIZACION` como Cotizar | Se rechaza | 403 / 409 | HU6 |
| RN-28 | Una solicitud en `OPORTUNIDAD` u `OBSERVADO` puede pasar a otro cliente enviando otro documento. En una revisión no: todas tienen el mismo cliente | Se rechaza | 422 | HU3 |

### Estados

| N.º | Regla | Si se incumple | HTTP | HU |
|---|---|---|---|---|
| RN-30 | Solo se permiten las transiciones de §3. `ADJUDICADO`, `PERDIDO`, `REVISION` y `DESCARTADO` están cerradas: no admiten ninguna acción | Se rechaza | 409 | todas |
| RN-31 | Observar exige motivo; queda en `motivo_observacion` y en el historial | Se rechaza | 422 | HU3 |
| RN-32 | Reenviar vacía `motivo_observacion`. No vuelve a validar los datos: `PUT` ya no permite guardarlos incompletos | — | — | HU3 |
| RN-33 | La selección exige asunto, descripción y al menos un archivo de Ingeniería (guardado o nuevo). En `TRABAJANDO` pasa a `ATENDIDO`; en `ATENDIDO` la modifica sin cambiar el estado ni la cotización guardada | Se rechaza | 422 | HU3 |
| RN-35 | Eliminar la selección vuelve a `TRABAJANDO` y borra la selección, sus archivos, la cotización guardada y el archivo de esta | — | — | HU3 |
| RN-36 | Se cotiza solo en `ATENDIDO`. Guardar sin enviar acepta datos incompletos, pero no inválidos: correo, moneda `PEN` o `USD` y monto entero en céntimos, mayor que cero y hasta 9007199254740991 | Estado: se rechaza. Datos: se rechaza | 409 / 422 | HU4 |
| RN-37 | Cada guardado reemplaza todos los datos de la cotización: lo que no llega queda vacío. El archivo es uno: el nuevo reemplaza al anterior y, si no llega ninguno, se conserva | — | — | HU4 |
| RN-38 | Enviar exige correo, asunto, descripción, monto, moneda y archivo ya guardados. El correo es simulado: solo se registra `fecha_envio` | Se rechaza | 422 | HU4 |
| RN-39 | Una cotización se envía una sola vez, aunque lleguen dos peticiones a la vez (RN-55) | La segunda se rechaza | 409 | HU4 |
| RN-40 | El resultado es `ADJUDICADO`, `PERDIDO` o `REVISION`; el comentario es opcional | Se rechaza | 422 | HU5 |
| RN-41 | `PERDIDO` exige un motivo: `PRECIO`, `PLAZO`, `COMPETENCIA`, `SIN_RESPUESTA` u `OTRO`. En los otros resultados el motivo se ignora | Se rechaza | 422 | HU5 |
| RN-42 | `REVISION` cierra la original y crea la siguiente revisión (`SOL-0001-R2`) en `OPORTUNIDAD`, con los mismos dueño, ingeniero, cliente y datos (también la fecha, aunque esté vencida) y copia de los archivos de Comercial; sin selección, cotización ni observación. Responde con la nueva. Si falta en el disco un archivo por copiar, no se guarda nada y responde 500 | — | — | HU5 |
| RN-43 | Descartar exige motivo | Se rechaza | 422 | HU6 |
| RN-44 | Reasignar exige un ingeniero activo distinto del actual. No cambia el estado | Se rechaza | 422 | HU6 |

### Transversales

| N.º | Regla | Si se incumple | HTTP | HU |
|---|---|---|---|---|
| RN-50 | Cada escritura sobre una solicitud registrada agrega exactamente una fila al historial, con usuario y fecha. Los cambios de un borrador no se registran (textos en §5) | — | — | HU6 |
| RN-51 | Semáforo, con la fecha de Lima: `VENCIDA` si la fecha requerida ya pasó, `POR_VENCER` si faltan 2 días o menos, `A_TIEMPO` en los demás casos. Solo en estados abiertos | — | — | HU2 |
| RN-52 | Sin `alcance`: `TODAS` para Gerencia, `MIAS` para los demás. `MIAS` = donde soy Ejecutivo dueño o Ingeniero asignado; para Gerencia está vacía | — | — | HU2 |
| RN-53 | `q` busca en código, cliente y proyecto, sin distinguir mayúsculas. Sin `estado`, devuelve todas menos los borradores. Las más recientes primero, por `id` descendente. Un `tipo`, `estado` o `alcance` desconocido se rechaza | Se rechaza | 422 | HU2 |
| RN-54 | `acciones_permitidas` se calcula con la misma tabla que autoriza (§3 y §4) | — | — | HU6 |
| RN-55 | Cada escritura es una transacción con la solicitud bloqueada: todo o nada, y dos a la vez se atienden en orden | La segunda ve el estado nuevo | 409 | todas |
| RN-56 | Código, número, estado, dueño, fechas de registro y de envío, semáforo y código de cotización los calcula el servidor. Si llegan en la petición, se ignoran | — | — | todas |
| RN-57 | La petición debe poder leerse: JSON válido con valores convertibles a su tipo, id numérico y tipo de contenido esperado | Se rechaza | 400 | todas |

## 3. Transiciones

| Desde | Acción (`AccionPermitida`) | Quién | Hacia |
|---|---|---|---|
| (nuevo) | Registrar / registrar como descarte | Ejecutivo | `OPORTUNIDAD` / `DESCARTADO` |
| (nuevo) | Guardar borrador | Ejecutivo | `BORRADOR` |
| `BORRADOR` | `EDITAR` con `borrador=true` | Dueño | `BORRADOR` |
| `BORRADOR` | `EDITAR` con `borrador=false` | Dueño | `OPORTUNIDAD` / `DESCARTADO` |
| `BORRADOR` | `ELIMINAR_BORRADOR` | Dueño | (se borra) |
| `OPORTUNIDAD`, `OBSERVADO` | `EDITAR` | Dueño | (no cambia) |
| `OPORTUNIDAD` | `ATENDER` | Asignado | `TRABAJANDO` |
| `OPORTUNIDAD`, `TRABAJANDO` | `OBSERVAR` | Asignado | `OBSERVADO` |
| `OBSERVADO` | `REENVIAR` | Dueño | `OPORTUNIDAD` |
| `TRABAJANDO` | `REGISTRAR_SELECCION` | Asignado | `ATENDIDO` |
| `ATENDIDO` | `MODIFICAR_SELECCION` | Asignado | (no cambia) |
| `ATENDIDO` | `ELIMINAR_SELECCION` | Asignado | `TRABAJANDO` |
| `ATENDIDO` | `COTIZAR`: guardar | Dueño | (no cambia) |
| `ATENDIDO` | `COTIZAR`: enviar | Dueño | `ENVIADO` |
| `ENVIADO` | `REGISTRAR_RESULTADO` | Dueño | `ADJUDICADO`, `PERDIDO`, `REVISION` |
| `OPORTUNIDAD`, `OBSERVADO`, `TRABAJANDO`, `ATENDIDO`, `ENVIADO` | `DESCARTAR` | Dueño | `DESCARTADO` |
| `OPORTUNIDAD`, `OBSERVADO`, `TRABAJANDO`, `ATENDIDO`, `ENVIADO` | `REASIGNAR` | Dueño | (no cambia) |

## 4. Matriz de permisos

El MVP no tiene inicio de sesión (ADR-0002): con el perfil `demo` se elige un usuario ficticio, y su rol se valida igual que si lo hubiera. "Asignado" es el Ingeniero de la solicitud; "dueño", su Ejecutivo.

| Acción | Ejecutivo dueño | Otro Ejecutivo | Ingeniero asignado | Otro Ingeniero | Gerencia | Sin sesión |
|---|---|---|---|---|---|---|
| Ver lista, detalle y archivos de solicitudes registradas | Sí | Sí | Sí | Sí | Sí | No (401) |
| Ver un borrador | Sí | No (404) | No (404) | No (404) | No (404) | No (401) |
| Consultar clientes, ingenieros y catálogos | Sí | Sí | Sí | Sí | Sí | No (401) |
| Registrar o guardar borrador | Sí | Sí (queda como dueño) | No | No | No | No (401) |
| Editar, reenviar, eliminar borrador | Sí | No | No | No | No | No (401) |
| Atender, observar | No | No | Sí | No | No | No (401) |
| Registrar, modificar o eliminar selección | No | No | Sí | No | No | No (401) |
| Guardar y enviar cotización, registrar resultado | Sí | No | No | No | No | No (401) |
| Descartar, reasignar | Sí | No | No | No | No | No (401) |
| Quitar archivos de Comercial o de la cotización | Sí | No | No | No | No | No (401) |
| Quitar archivos de Ingeniería | No | No | Sí | No | No | No (401) |

Un "No" sin código responde 403. Que todos vean los montos de todas las solicitudes registradas es a propósito (HU2 CA6): lo único privado son los borradores.

## 5. Textos del historial

`estado` es el que queda. La columna Motivo es el texto exacto; "—" significa vacío.

| Escritura | Motivo | Comentario |
|---|---|---|
| Registrar, atender, reenviar, registrar selección, enviar cotización | — | — |
| Registrar como descarte, descartar, observar | el que escribió el usuario | — |
| Editar una registrada | `Datos modificados`; si cambió el cliente agrega `. Cliente cambiado a {nombre}` y, si cambió el ingeniero, `. Reasignado a {nombre}`, en ese orden | — |
| Modificar selección | `Selección técnica modificada` | — |
| Eliminar selección | `Selección técnica eliminada` o, si había cotización, `Selección técnica y cotización guardada eliminadas` | — |
| Guardar cotización | `Cotización guardada` | — |
| Resultado | el código (`PRECIO`…) si es `PERDIDO` | el del usuario |
| Nueva revisión (en la nueva) | `Revisión de {código de la original}` | — |
| Reasignar | `Reasignado a {nombre}` | — |
| Quitar archivo | `Archivo eliminado: {nombre}` | — |

## 6. Criterios de aceptación y sus reglas

| Criterio | Reglas |
|---|---|
| HU1 CA1 | RN-07, RN-10, RN-11, RN-12 |
| HU1 CA2 | RN-13, RN-15, RN-18, RN-19, RN-20, RN-21 |
| HU1 CA3 | RN-17 (la preselección la hace el frontend con `GET /ingenieros`) |
| HU1 CA4 | RN-04, RN-14, RN-22 |
| HU1 CA5 | RN-06, RN-10, RN-12, RN-23, RN-25 |
| HU1 CA6 | RN-16 |
| HU1 CA7 | solo frontend |
| HU2 CA1, CA3 | solo frontend |
| HU2 CA2 | RN-06, RN-53 |
| HU2 CA4 | RN-51 |
| HU2 CA5 | RN-53 (el orden elegido lo aplica el frontend) |
| HU2 CA6 | RN-52 |
| HU3 CA1 | RN-05, RN-30 |
| HU3 CA2 | RN-31 |
| HU3 CA3 | RN-13, RN-23, RN-28, RN-32, RN-50 |
| HU3 CA4 | RN-20, RN-33 |
| HU3 CA5 | RN-33, RN-35 |
| HU4 CA1 | RN-36 |
| HU4 CA2 | RN-36, RN-37 |
| HU4 CA3 | RN-38 |
| HU4 CA4 | RN-38, RN-39 |
| HU5 CA1 | RN-30, RN-40 |
| HU5 CA2 | RN-41 |
| HU5 CA3 | RN-42 |
| HU6 CA1 | RN-50 |
| HU6 CA2 | RN-54 |
| HU6 CA3 | RN-43, RN-44 |
| HU6 CA4 | RN-03 |
| HU6 CA5 | RN-26, RN-27 |

## 7. Límites conocidos del MVP

- Un borrador crea o corrige el cliente para todos en cuanto se guarda; al eliminarlo, el cliente queda.
- Cualquier Ejecutivo puede corregir los datos de cualquier cliente.
- Si dos Ejecutivos corrigen a la vez al mismo cliente, gana el último que guarda, sin aviso. El formulario envía todos los datos del cliente, así que puede reponer uno viejo.
- La revisión puede nacer con la fecha vencida o con un ingeniero que ya no está activo: el Ejecutivo la edita o reasigna.
- Un Ejecutivo no puede ceder sus solicitudes a otro.
