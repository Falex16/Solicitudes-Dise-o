# 04 · Contrato y errores

El contrato es `docs/contrato/openapi.yaml` 1.0.0; este documento lo resume y lo une con las reglas. Un endpoint que no está allí no se programa.
Todas las rutas empiezan con `/api`.

## 1. Códigos

| Código | Cuándo | Mensaje (`mensaje`) |
|---|---|---|
| 200 / 201 / 204 | Bien / creada con `POST /solicitudes` / borrado sin cuerpo | — |
| 400 | Petición mal formada (RN-57) | La petición no se pudo leer. |
| 401 | Sin sesión (RN-01) | No hay una sesión abierta. Recarga la página. |
| 403 | CSRF (RN-02) | La petición no trae un token CSRF válido. |
| 403 | Gerencia (RN-03) | Gerencia solo puede consultar. |
| 403 | Registrar sin ser Ejecutivo (RN-04) | Solo un Ejecutivo Comercial puede registrar solicitudes. |
| 403 | Rol o dueño (RN-05) | No tienes permiso para esta acción. |
| 404 | No existe o es un borrador ajeno (RN-06, RN-07) | No existe o no puedes verla. |
| 404 | Cliente (RN-07) | El cliente no existe en el ERP. |
| 409 | Estado (RN-30) | La acción no está permitida en estado {ESTADO}. |
| 409 | Único archivo (RN-26) | Es el único archivo: adjunta otro antes de eliminarlo. |
| 404 / 405 | Ruta que no existe / método no admitido, con sesión abierta | No existe o no puedes verla. / Método no admitido. |
| 413 | Más de 50 MB en archivos (RN-21), o más partes que las admitidas | El envío supera 50 MB en total. Adjunta los archivos en partes. |
| 422 | Datos inválidos | Revisa los datos marcados. |
| 422 | Usuario de demostración (RN-08) | El usuario de prueba no existe. |
| 500 | Fallo inesperado | Ocurrió un error inesperado. |

## 2. Formato del error

```json
{ "codigo": "ERROR_422", "mensaje": "Revisa los datos marcados.", "campos": { "asunto": "Este dato es obligatorio." } }
```

- `codigo` es `ERROR_` más el código HTTP. `campos` solo va en 422, con el nombre del campo tal como lo envía el cliente. El frontend muestra `mensaje` arriba y cada texto de `campos` junto a su control.
- El 500 se registra en el servidor con su traza; la respuesta no incluye clases, SQL ni rutas.
- También responden con este formato los errores que nacen antes del controller: 401, 403, 400 y 413. La excepción es el rechazo de CORS, un 403 en texto plano de Spring: el navegador no deja que la página lo lea.

**Textos por campo**

| Situación | Texto |
|---|---|
| Falta un dato | Este dato es obligatorio. |
| Excede el largo | Máximo {n} caracteres. |
| Documento del cliente | Ingresa un DNI (8 dígitos) o un RUC (11 dígitos). |
| Cliente nuevo sin nombre | Es un cliente nuevo: ingresa su nombre. |
| Otro cliente en una revisión | El cliente de una revisión no se puede cambiar. |
| Correo / teléfono | Ingresa un correo válido. / Ingresa un teléfono válido, de 6 a 15 dígitos. |
| Sector / prioridad | Elige un sector de la lista. / Elige una prioridad válida. |
| Tipo de proyecto / tipos de oportunidad / evaluación | Elige un tipo válido. / Elige tipos válidos. / Elige una evaluación válida. |
| Marcas | Elige marcas que correspondan a los tipos de oportunidad. |
| Ingeniero, también si falta en Reasignar / es el actual | Elige un ingeniero activo. / Ya es el responsable. |
| Fecha inválida / pasada | Ingresa una fecha válida. / La fecha no puede ser anterior a hoy. |
| `borrador` / `evaluacion` en una registrada | Una solicitud registrada no puede volver a borrador. / Usa la acción Descartar. |
| Archivos: ninguno | Adjunta al menos un archivo. En la cotización: Adjunta la cotización. |
| Archivos: extensión / peso | Solo se aceptan PDF, imágenes y archivos de Office. / Cada archivo puede pesar hasta 10 MB. |
| Archivos: nombre / cantidad | El nombre de cada archivo puede tener hasta 255 caracteres. / Máximo 10 archivos por envío. |
| Acción / motivo vacío | Acción desconocida. / Escribe el motivo. |
| Monto / moneda | Ingresa un monto mayor que cero. / Elige PEN o USD. |
| Resultado / motivo de pérdida | Elige un resultado. / Elige el motivo de la pérdida. |
| `correo` en `POST /sesion` | Elige un usuario de prueba. |
| `tipo`, `estado` o `alcance` en la lista | Valor desconocido. |

Si un campo incumple varias reglas, el error de formato tiene prioridad sobre el de obligatorio.

## 3. Operaciones

Salvo `POST /sesion`, todas pueden responder **401** (RN-01), y todas las escrituras **403** por CSRF o Gerencia (RN-02, RN-03) y **400** (RN-57). La tabla agrega los demás errores.

| # | Método y ruta | HU | Entrada | Éxito | Errores propios |
|---|---|---|---|---|---|
| 1 | `POST /sesion` (solo perfil `demo`) | — | JSON: `correo` | 200 Usuario y cookies | 400 RN-57 · 422 RN-08 |
| 2 | `GET /sesion` | — | — | 200 Usuario | — |
| 3 | `GET /ingenieros` | HU1, HU6 | — | 200 lista de activos | — |
| 4 | `GET /marcas` | HU1 | — | 200 lista de Marca | — |
| 5 | `GET /sectores` | HU1 | — | 200 lista de nombres | — |
| 6 | `GET /clientes/{numero_documento}` | HU1 | ruta | 200 Cliente | 404 RN-07 · 422 RN-10 |
| 7 | `GET /solicitudes` | HU2 | `q`, `tipo`, `estado` (repetible), `alcance` | 200 lista de SolicitudResumen | 422 RN-53 |
| 8 | `POST /solicitudes` | HU1 | multipart SolicitudNueva | 201 Solicitud | 403 RN-04 · 413 RN-21 · 422 RN-10, RN-12 a RN-20 |
| 9 | `GET /solicitudes/{id}` | HU6 | ruta | 200 Solicitud | 400 RN-57 · 404 RN-06, RN-07 |
| 10 | `PUT /solicitudes/{id}` | HU1, HU3 | multipart SolicitudNueva | 200 Solicitud | 403 RN-05 · 404 RN-07 · 409 RN-23 · 413 RN-21 · 422 RN-10, RN-12 a RN-20, RN-24, RN-28 |
| 11 | `DELETE /solicitudes/{id}` | HU1 | ruta | 204 | 403 RN-05 · 404 RN-07 · 409 RN-25 |
| 12 | `POST /solicitudes/{id}/acciones` | HU3, HU6 | JSON Accion | 200 Solicitud | 403 RN-05 · 404 RN-07 · 409 RN-30 · 422 RN-17, RN-19, RN-31, RN-43, RN-44 y acción desconocida |
| 13 | `PUT /solicitudes/{id}/seleccion` | HU3 | multipart: `asunto`, `descripcion`, `archivos` | 200 Solicitud | 403 RN-05 · 404 RN-07 · 409 RN-30 · 413 RN-21 · 422 RN-19, RN-20, RN-33 |
| 14 | `PUT /solicitudes/{id}/cotizacion` | HU4 | multipart: `correo_destino`, `asunto`, `descripcion`, `monto_centimos`, `moneda`, `archivo` | 200 Solicitud | 403 RN-05 · 404 RN-07 · 409 RN-36 · 413 RN-21 · 422 RN-19, RN-20, RN-36 |
| 15 | `POST /solicitudes/{id}/cotizacion/envio` | HU4 | sin cuerpo | 200 Solicitud | 403 RN-05 · 404 RN-07 · 409 RN-36, RN-39 · 422 RN-38 |
| 16 | `POST /solicitudes/{id}/resultado` | HU5 | JSON: `resultado`, `motivo`, `comentario` | 200 Solicitud (la nueva si es `REVISION`) | 403 RN-05 · 404 RN-07 · 409 RN-30 · 422 RN-19, RN-40, RN-41 |
| 17 | `GET /documentos/{id}` | HU6 | ruta | 200 archivo | 400 RN-57 · 404 RN-06, RN-07 |
| 18 | `DELETE /documentos/{id}` | HU6 | ruta | 204 | 403 RN-05, RN-27 · 404 RN-07 · 409 RN-26, RN-27 |

## 4. Cómo leer la entrada

- **Listas en multipart:** `tipos_oportunidad`, `marcas` y `archivos` repiten la clave. En la consulta, `estado` también se repite (`?estado=ATENDIDO&estado=ENVIADO`). Los valores repetidos se quitan. Si llegan varios `archivo` en la cotización, se usa el primero.
- **Textos**, también `q` y los de JSON: `\r\n` se convierte en `\n`, se quita el carácter nulo y se recortan los espacios de los extremos antes de validar. Vacío equivale a no enviado.
- **Valor ilegible en un formulario o en la consulta** (`ingeniero_id=abc`, `monto_centimos=10.5`, `estado=X`): 422 con su campo. Se reciben como texto y los convierte el service.
- **En JSON:** una enumeración desconocida también es 422 con su campo, así que se recibe como texto. Un tipo equivocado (`"ingeniero_id": "abc"`) o un JSON ilegible es 400. Se acepta lo que Jackson convierte sin pérdida (`"3"`), pero no `1.5` como entero (`spring.jackson.deserialization.accept-float-as-int: false`).
- **`borrador`:** solo `true` cuenta como verdadero.
- **`PUT /solicitudes/{id}`** reemplaza los datos de la solicitud: lo que no llega queda vacío, y por eso solo pasa en un borrador o un descarte. Los archivos nuevos se suman a los guardados; se quitan con `DELETE /documentos/{id}`.

## 5. Cómo se escribe la salida

- Un campo sin valor se omite. Las listas vacías se devuelven como `[]`.
- `fecha_hora` y `fecha_envio` van en ISO 8601 con zona (`2026-12-30T15:04:05Z`); el navegador las muestra en su hora. `fecha_requerida`, `YYYY-MM-DD`.
- `documentos`, `tipos_oportunidad`, `marcas` y `GET /ingenieros` van en orden de `id` (el de llegada).
- El historial va del más antiguo al más reciente; `revisiones`, por número de revisión.
- `GET /documentos/{id}` responde `application/octet-stream` con `Content-Disposition: attachment` y el nombre original. Si la fila existe pero el archivo falta en el disco, responde 404 y lo registra.

## 6. Diferencias con el simulador

El simulador (`frontend/src/mocks/`) cumple las mismas reglas, salvo en casos que la interfaz nunca provoca:

| Caso | Simulador | Backend |
|---|---|---|
| Documento mal escrito en `GET /clientes/{numero_documento}` | 404 | 422 |
| `tipo`, `estado` o `alcance` desconocidos | se tratan como un filtro más | 422 |
| Id que no es número | 404 | 400 |
| JSON ilegible | falla sin respuesta con formato | 400 |
