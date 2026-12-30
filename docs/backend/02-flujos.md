# 02 · Flujos

Las reglas (RN) y sus códigos están en `01-reglas-y-permisos.md`. Para verlos, pega un bloque en https://mermaid.live.

## 1. Mapa general

```mermaid
flowchart LR
  A[HU1 Registrar] --> O[OPORTUNIDAD]
  A -->|guardar borrador| B[BORRADOR]
  B -->|registrar| O
  B -->|eliminar| X((se borra))
  A -->|evaluación: descartar| D[DESCARTADO]
  B -->|evaluación: descartar| D
  O -->|HU3 atender| T[TRABAJANDO]
  O -->|HU3 observar| V[OBSERVADO]
  T -->|HU3 observar| V
  V -->|HU3 reenviar| O
  T -->|HU3 selección| N[ATENDIDO]
  N -->|HU3 eliminar selección| T
  N -->|HU4 enviar cotización| E[ENVIADO]
  E -->|HU5| G[ADJUDICADO]
  E -->|HU5| P[PERDIDO]
  E -->|HU5| R[REVISION]
  R -->|crea la siguiente revisión| O2[OPORTUNIDAD, -R2]
```

HU2 (tablero y lista) y HU6 (detalle) leen en cualquier estado. Desde cualquier estado abierto, el Ejecutivo dueño puede descartar o reasignar (HU6).

## 2. Entrada común

Pasa por aquí toda operación menos `POST /sesion`. Los flujos siguientes empiezan en "Sigue".

```mermaid
flowchart TD
  A[Petición a /api] --> B{¿Sesión de un usuario activo?}
  B -- No --> E1[401 · RN-01]
  B -- Sí --> C{¿Es una escritura?}
  C -- No --> F{¿Se puede leer?}
  C -- Sí --> D{¿Token CSRF correcto?}
  D -- No --> E2[403 · RN-02]
  D -- Sí --> G{¿Es GERENCIA?}
  G -- Sí --> E3[403 · RN-03]
  G -- No --> H{¿Sus archivos suman 50 MB o menos?}
  H -- No --> E4[413 · RN-21]
  H -- Sí --> F
  F -- No --> E5[400 · RN-57]
  F -- Sí --> S[Sigue]
```

### Abrir la sesión de demostración

```mermaid
flowchart TD
  A[POST /sesion] --> B{¿Perfil demo activo?}
  B -- No --> E1[401 · RN-08: la ruta no existe]
  B -- Sí --> F{¿Se puede leer?}
  F -- No --> E3[400 · RN-57]
  F -- Sí --> C{¿Correo de un usuario activo?}
  C -- No --> E2[422 · RN-08]
  C -- Sí --> D[Nueva sesión y cookies SOLICITUDES_SESION y XSRF-TOKEN] --> R[200 Usuario]
```

## 3. HU1 · Registrar solicitud

### Buscar el cliente

```mermaid
flowchart TD
  A[GET /clientes/numero_documento] --> B{¿8 u 11 dígitos?}
  B -- No --> E1[422 · RN-10]
  B -- Sí --> C{¿Existe?}
  C -- No --> E2[404 · RN-07: se registrará como nuevo]
  C -- Sí --> R[200 Cliente]
```

### Registrar, guardar borrador o descartar

```mermaid
flowchart TD
  A[POST /solicitudes] --> B{¿Es EJECUTIVO?}
  B -- No --> E1[403 · RN-04]
  B -- Sí --> C{¿Formatos, catálogos, longitudes y archivos válidos?}
  C -- No --> E2[422 · RN-10, RN-15, RN-16, RN-17, RN-19, RN-20]
  C -- Sí --> D{¿Cliente existente o con nombre?}
  D -- No --> E3[422 · RN-12]
  D -- Sí --> F{¿borrador = true?}
  F -- Sí --> G[Crear o corregir cliente · RN-11] --> H[Guardar en BORRADOR, sin código ni historial] --> R1[201]
  F -- No --> I{¿evaluacion = DESCARTAR?}
  I -- Sí --> J{¿Proyecto, descripción y motivo?}
  J -- No --> E4[422 · RN-14]
  J -- Sí --> K[Crear o corregir cliente, asignar código · RN-22] --> L[DESCARTADO, historial con motivo] --> R2[201]
  I -- No --> M{¿Está completo?}
  M -- No --> E5[422 · RN-13]
  M -- Sí --> N{¿Fecha de hoy en adelante?}
  N -- No --> E6[422 · RN-18]
  N -- Sí --> O[Crear o corregir cliente, asignar código · RN-22] --> P[OPORTUNIDAD, historial] --> R3[201]
```

Los rombos que terminan en 422 se evalúan todos antes de responder: `campos` trae todos los errores juntos.

### Editar un borrador o registrarlo

```mermaid
flowchart TD
  A[PUT /solicitudes/id] --> B{¿Existe?}
  B -- No --> E1[404 · RN-07]
  B -- Sí --> C{¿Es el Ejecutivo dueño?}
  C -- No --> E2[403 · RN-05, RN-06]
  C -- Sí --> D{¿BORRADOR, OPORTUNIDAD u OBSERVADO?}
  D -- No --> E3[409 · RN-23]
  D -- Sí --> F{¿Es BORRADOR?}
  F -- Sí --> G[Mismas validaciones y resultado que POST /solicitudes; responde 200]
  F -- No --> H[Continúa en HU3, Corregir]
```

### Eliminar un borrador

```mermaid
flowchart TD
  A[DELETE /solicitudes/id] --> B{¿Existe?}
  B -- No --> E1[404 · RN-07]
  B -- Sí --> C{¿Es el Ejecutivo dueño?}
  C -- No --> E2[403 · RN-05, RN-06]
  C -- Sí --> D{¿Es BORRADOR?}
  D -- No --> E3[409 · RN-25]
  D -- Sí --> F[Borrar solicitud y archivos; el cliente se conserva] --> R[204]
```

## 4. HU2 · Ver solicitudes

```mermaid
flowchart TD
  A[GET /solicitudes] --> B{¿tipo, estado y alcance válidos?}
  B -- No --> E1[422 · RN-53]
  B -- Sí --> C{¿Llegó alcance?}
  C -- Sí --> F[Usar el pedido]
  C -- No --> D{¿Es GERENCIA?}
  D -- Sí --> G[TODAS · RN-52]
  D -- No --> H[MIAS · RN-52]
  F --> I[Quitar borradores ajenos · RN-06]
  G --> I
  H --> I
  I --> J[Filtrar por q, tipo y estado · RN-53] --> K[Calcular semáforo · RN-51] --> R[200, lista que puede estar vacía]
```

## 5. HU3 · Atender o devolver

### Atender, observar y reenviar

```mermaid
flowchart TD
  A[POST /solicitudes/id/acciones] --> B{¿Existe?}
  B -- No --> E1[404 · RN-07]
  B -- Sí --> C{¿Acción conocida?}
  C -- No --> E2[422 · RN-30: accion]
  C -- Sí --> D{¿Le corresponde por rol y solicitud?}
  D -- No --> E3[403 · RN-05]
  D -- Sí --> F{¿El estado la permite?}
  F -- No --> E4[409 · RN-30]
  F -- Sí --> G{¿Qué acción es?}
  G -- ATENDER --> T[TRABAJANDO, historial] --> R[200 Solicitud]
  G -- REENVIAR --> V[OPORTUNIDAD, vacía motivo_observacion, historial · RN-32] --> R
  G -- OBSERVAR --> H{¿Motivo de 1 a 1000 caracteres?}
  H -- No --> E5[422 · RN-31, RN-19]
  H -- Sí --> I[OBSERVADO, guarda motivo_observacion, historial] --> R
  G -- ELIMINAR_SELECCION --> J[Borrar selección, cotización guardada y sus archivos · RN-35] --> K[TRABAJANDO, historial] --> R
  G -- DESCARTAR o REASIGNAR --> L[Continúa en HU6]
```

### Corregir

```mermaid
flowchart TD
  A[PUT /solicitudes/id en OPORTUNIDAD u OBSERVADO] --> B{¿borrador = true o evaluacion = DESCARTAR?}
  B -- Sí --> E1[422 · RN-24]
  B -- No --> K{¿Es una revisión con otro cliente?}
  K -- Sí --> E5[422 · RN-28]
  K -- No --> C{¿Formatos, catálogos, longitudes y archivos válidos?}
  C -- No --> E2[422 · RN-10, RN-15, RN-16, RN-17, RN-19, RN-20]
  C -- Sí --> D{¿Está completo, contando los archivos guardados?}
  D -- No --> E3[422 · RN-12, RN-13]
  D -- Sí --> F{¿Conserva la fecha, o es de hoy en adelante?}
  F -- No --> E4[422 · RN-18]
  F -- Sí --> G{¿Cambió el cliente o el ingeniero?}
  G -- Sí --> H[Guardar; historial: Datos modificados, más el cambio · RN-50]
  G -- No --> I[Guardar; historial: Datos modificados]
  H --> R[200, mismo estado]
  I --> R
```

"Guardar y reenviar" son dos peticiones: este `PUT` y luego la acción `REENVIAR`. Si la segunda falla, los datos ya quedaron guardados y se puede reintentar.

### Registrar o modificar la selección

```mermaid
flowchart TD
  A[PUT /solicitudes/id/seleccion] --> B{¿Existe?}
  B -- No --> E1[404 · RN-07]
  B -- Sí --> C{¿Es el Ingeniero asignado?}
  C -- No --> E2[403 · RN-05]
  C -- Sí --> D{¿TRABAJANDO o ATENDIDO?}
  D -- No --> E3[409 · RN-30]
  D -- Sí --> F{¿Asunto, descripción y archivo válidos?}
  F -- No --> E4[422 · RN-19, RN-20, RN-33]
  F -- Sí --> G{¿Estaba en TRABAJANDO?}
  G -- Sí --> H[Guardar; ATENDIDO, historial] --> R[200 Solicitud]
  G -- No --> I[Guardar; historial: Selección técnica modificada] --> R
```

## 6. HU4 · Cotizar y enviar

### Guardar sin enviar

```mermaid
flowchart TD
  A[PUT /solicitudes/id/cotizacion] --> B{¿Existe?}
  B -- No --> E1[404 · RN-07]
  B -- Sí --> C{¿Es el Ejecutivo dueño?}
  C -- No --> E2[403 · RN-05]
  C -- Sí --> D{¿Está en ATENDIDO?}
  D -- No --> E3[409 · RN-36]
  D -- Sí --> F{¿Lo que llegó es válido?}
  F -- No --> E4[422 · RN-19, RN-20, RN-36]
  F -- Sí --> G[Reemplazar los datos · RN-37] --> H{¿Llegó un archivo?}
  H -- Sí --> I[Reemplazar el anterior] --> J[Historial: Cotización guardada]
  H -- No --> J
  J --> R[200, sigue en ATENDIDO]
```

### Enviar

```mermaid
flowchart TD
  A[POST /solicitudes/id/cotizacion/envio] --> B{¿Existe?}
  B -- No --> E1[404 · RN-07]
  B -- Sí --> L[Bloquear la solicitud · RN-55] --> C{¿Es el Ejecutivo dueño?}
  C -- No --> E2[403 · RN-05]
  C -- Sí --> D{¿Está en ATENDIDO?}
  D -- No --> E3[409 · RN-36, RN-39: ya enviada u otro estado]
  D -- Sí --> F{¿Cotización completa y con archivo?}
  F -- No --> E4[422 · RN-38]
  F -- Sí --> G[Registrar fecha_envio, correo simulado] --> H[ENVIADO, historial] --> R[200 Solicitud]
```

## 7. HU5 · Registrar resultado

```mermaid
flowchart TD
  A[POST /solicitudes/id/resultado] --> B{¿Existe?}
  B -- No --> E1[404 · RN-07]
  B -- Sí --> C{¿Es el Ejecutivo dueño?}
  C -- No --> E2[403 · RN-05]
  C -- Sí --> D{¿Está en ENVIADO?}
  D -- No --> E3[409 · RN-30]
  D -- Sí --> F{¿Resultado válido y comentario de hasta 1000?}
  F -- No --> E4[422 · RN-19, RN-40]
  F -- Sí --> G{¿Cuál es?}
  G -- ADJUDICADO --> H[ADJUDICADO, historial] --> R[200 Solicitud]
  G -- PERDIDO --> I{¿Motivo del catálogo?}
  I -- No --> E5[422 · RN-41]
  I -- Sí --> J[PERDIDO, historial con motivo y comentario] --> R
  G -- REVISION --> K[Original en REVISION, historial con comentario] --> Q{¿Están en el disco los archivos por copiar?}
  Q -- No --> E6[500, no se guarda nada · RN-42]
  Q -- Sí --> M[Crear la siguiente revisión con datos y copia de los archivos de Comercial · RN-42] --> N[OPORTUNIDAD, historial: Revisión de SOL-0001] --> R2[200 con la nueva]
```

## 8. HU6 · Detalle, historial y control

### Ver el detalle o un archivo

```mermaid
flowchart TD
  A[GET /solicitudes/id o GET /documentos/id] --> B{¿Existe?}
  B -- No --> E1[404 · RN-07]
  B -- Sí --> C{¿Es de un borrador ajeno?}
  C -- Sí --> E2[404 · RN-06]
  C -- No --> D[Calcular semáforo, revisiones y acciones_permitidas · RN-51, RN-54] --> R[200 Solicitud o archivo]
```

### Descartar y reasignar

Empieza después de comprobar existencia, permiso y estado, como en HU3 (404, 403 y 409).

```mermaid
flowchart TD
  A[POST /solicitudes/id/acciones] --> B{¿Qué acción es?}
  B -- DESCARTAR --> C{¿Motivo de 1 a 1000 caracteres?}
  C -- No --> E1[422 · RN-43, RN-19]
  C -- Sí --> D[DESCARTADO, historial con motivo] --> R[200 Solicitud]
  B -- REASIGNAR --> F{¿Ingeniero activo?}
  F -- No --> E2[422 · RN-17]
  F -- Sí --> G{¿Es distinto del actual?}
  G -- No --> E3[422 · RN-44]
  G -- Sí --> H[Cambiar ingeniero, mismo estado, historial: Reasignado a X] --> R
```

### Quitar un archivo

```mermaid
flowchart TD
  A[DELETE /documentos/id] --> B{¿Existe?}
  B -- No --> E1[404 · RN-07]
  B -- Sí --> C{¿Le corresponde según su origen?}
  C -- No --> E2[403 · RN-05, RN-06, RN-27]
  C -- Sí --> D{¿El estado lo permite?}
  D -- No --> E3[409 · RN-27]
  D -- Sí --> F{¿Es de un borrador?}
  F -- Sí --> G[Borrar, sin historial] --> R[204]
  F -- No --> H{¿Es el único de Comercial o de la selección?}
  H -- Sí --> E4[409 · RN-26]
  H -- No --> I[Borrar; historial: Archivo eliminado] --> R
```
