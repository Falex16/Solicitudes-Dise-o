# 03 · Modelo de datos (PostgreSQL)

Mismos nombres que el contrato, `snake_case`, montos en céntimos (`bigint`), fechas `date`, momentos `timestamptz` y enumeraciones en MAYÚSCULAS como texto con `CHECK`.
Las migraciones están en `backend/src/main/resources/db/migration/` y las comprueban `EsquemaTest` y `LectorTest`.

## 1. Diagrama

```mermaid
erDiagram
  CLIENTE ||--o{ SOLICITUD : pide
  USUARIO ||--o{ SOLICITUD : "es ejecutivo de"
  USUARIO |o--o{ SOLICITUD : "es ingeniero de"
  SOLICITUD |o--o{ SOLICITUD : "origina revisión"
  SOLICITUD ||--o{ SOLICITUD_TIPO : tiene
  TIPO_OPORTUNIDAD ||--o{ SOLICITUD_TIPO : clasifica
  SOLICITUD ||--o{ SOLICITUD_MARCA : tiene
  MARCA ||--o{ SOLICITUD_MARCA : aparece
  MARCA ||--o{ MARCA_TIPO : corresponde
  TIPO_OPORTUNIDAD ||--o{ MARCA_TIPO : admite
  SECTOR |o--o{ CLIENTE : agrupa
  SOLICITUD ||--o| SELECCION : recibe
  SOLICITUD ||--o| COTIZACION : recibe
  SOLICITUD ||--o{ DOCUMENTO : adjunta
  SOLICITUD ||--o{ HISTORIAL_ESTADO : registra
  USUARIO ||--o{ HISTORIAL_ESTADO : realiza
```

## 2. Tablas

Todas tienen `id bigint` identidad como clave primaria y `creado_en timestamptz` obligatorio, por defecto `now()`. En `historial_estado`, esa fecha se llama `fecha_hora`, como en el contrato. No se repiten abajo.

### usuario
| Campo | Tipo | Oblig. | Clave | Descripción |
|---|---|---|---|---|
| nombre | varchar(150) | sí | | |
| correo | varchar(254) | sí | única | identifica al usuario en el modo demostración |
| rol | varchar(10) | sí | | `EJECUTIVO`, `INGENIERO`, `GERENCIA` |
| activo | boolean | sí | | por defecto `true` |

### cliente
| Campo | Tipo | Oblig. | Clave | Descripción |
|---|---|---|---|---|
| numero_documento | varchar(11) | sí | única | 8 dígitos = DNI, 11 = RUC (`CHECK`) |
| nombre | varchar(200) | sí | | |
| sector | varchar(50) | no | FK `sector.nombre` | |
| correo | varchar(254) | no | | |
| telefono | varchar(30) | no | | |
| origen | varchar(5) | sí | | `ERP`, `NUEVO` |

### solicitud
| Campo | Tipo | Oblig. | Clave | Descripción |
|---|---|---|---|---|
| numero | integer | no | única con numero_revision | de la secuencia `solicitud_numero_seq`; vacío solo en `BORRADOR` (`CHECK`) |
| numero_revision | integer | sí | única con numero | por defecto 1 |
| codigo | varchar(30) | no | | columna generada: `SOL-0001`, `SOL-0001-R2`, `SOL-12345` |
| solicitud_origen_id | bigint | no | FK `solicitud` | la revisión anterior; vacío en la primera |
| estado | varchar(12) | sí | | los 10 valores de `Estado` |
| cliente_id | bigint | sí | FK `cliente` | |
| ejecutivo_id | bigint | sí | FK `usuario` | dueño |
| ingeniero_id | bigint | * | FK `usuario` | asignado |
| proyecto | varchar(150) | * | | |
| asunto | varchar(150) | * | | |
| descripcion | varchar(4000) | * | | |
| observaciones | varchar(2000) | no | | |
| tipo_proyecto | varchar(30) | * | | `SUMINISTRO`, `SUMINISTRO_E_INSTALACION` |
| prioridad | varchar(5) | * | | `ALTA`, `MEDIA`, `BAJA` |
| fecha_requerida | date | * | | |
| motivo_observacion | varchar(1000) | no | | obligatorio en `OBSERVADO` (`CHECK`); lo vacían Reenviar y la nueva revisión |

\* Obligatorio salvo en `BORRADOR` y `DESCARTADO` (`CHECK`).

`codigo` se genera así, porque `lpad` solo recortaría los números de 5 cifras:

```sql
'SOL-' || CASE WHEN numero < 10000 THEN lpad(numero::text, 4, '0') ELSE numero::text END
       || CASE WHEN numero_revision > 1 THEN '-R' || numero_revision::text ELSE '' END
```

### solicitud_tipo
| Campo | Tipo | Oblig. | Clave | Descripción |
|---|---|---|---|---|
| solicitud_id | bigint | sí | FK `solicitud`, se borra con ella | única con tipo_oportunidad |
| tipo_oportunidad | varchar(30) | sí | FK `tipo_oportunidad.codigo` | |

### solicitud_marca
| Campo | Tipo | Oblig. | Clave | Descripción |
|---|---|---|---|---|
| solicitud_id | bigint | sí | FK `solicitud`, se borra con ella | única con marca |
| marca | varchar(50) | sí | FK `marca.nombre` | |

### seleccion
| Campo | Tipo | Oblig. | Clave | Descripción |
|---|---|---|---|---|
| solicitud_id | bigint | sí | FK `solicitud`, única | una por solicitud |
| asunto | varchar(150) | sí | | |
| descripcion | varchar(4000) | sí | | |

### cotizacion
| Campo | Tipo | Oblig. | Clave | Descripción |
|---|---|---|---|---|
| solicitud_id | bigint | sí | FK `solicitud`, única | una por solicitud |
| codigo | varchar(30) | sí | única | el de la solicitud con `COT` en lugar de `SOL` |
| correo_destino | varchar(254) | ** | | |
| asunto | varchar(150) | ** | | |
| descripcion | varchar(4000) | ** | | |
| monto_centimos | bigint | ** | | de 1 a 9007199254740991, el mayor entero exacto en JavaScript (`CHECK`) |
| moneda | varchar(3) | ** | | `PEN`, `USD`; los montos no se suman entre monedas |
| fecha_envio | timestamptz | no | | vacía = guardada sin enviar |

\*\* Obligatorio cuando hay `fecha_envio` (`CHECK`).

### documento
| Campo | Tipo | Oblig. | Clave | Descripción |
|---|---|---|---|---|
| solicitud_id | bigint | sí | FK `solicitud`, se borra con ella | |
| nombre | varchar(255) | sí | | el que subió el usuario; solo para mostrar |
| ruta | varchar(100) | sí | única | nombre en disco (UUID), relativo a `UPLOADS_DIR`; nunca sale en la API |
| origen | varchar(10) | sí | | `COMERCIAL`, `INGENIERIA`, `COTIZACION` |

### historial_estado
| Campo | Tipo | Oblig. | Clave | Descripción |
|---|---|---|---|---|
| solicitud_id | bigint | sí | FK `solicitud` | |
| estado | varchar(12) | sí | | el que queda tras la acción |
| estado_anterior | varchar(12) | no | | vacío si la solicitud nace en esta fila; `BORRADOR` si se registró un borrador; igual a `estado` si es una nota sin cambio |
| usuario_id | bigint | sí | FK `usuario` | |
| fecha_hora | timestamptz | sí | | por defecto `now()` |
| motivo | varchar(1000) | no | | con `estado = 'PERDIDO'` solo admite los 5 valores de `Motivo` (`CHECK`) |
| comentario | varchar(1000) | no | | |

Se lee en orden de `id`. Solo es cambio de estado si `estado_anterior IS DISTINCT FROM estado`.

### Catálogos
| Tabla | Campos | Claves |
|---|---|---|
| `sector` | nombre varchar(50) | nombre única |
| `tipo_oportunidad` | codigo varchar(30), nombre varchar(50) | codigo única |
| `marca` | nombre varchar(50) | nombre única |
| `marca_tipo` | marca, tipo_oportunidad | FK a `marca.nombre` y `tipo_oportunidad.codigo`; únicas juntas |

Todos sus campos son obligatorios. Las tablas apuntan al nombre o código, no al `id`, para que las columnas digan lo mismo que el contrato y las consultas del Módulo 3 necesiten menos uniones.

**Contenido** (migración, en este orden, que es el que devuelve la API):
- `sector`: Administrador, Alimentos, Arquitectura, Automotriz, Banco, Cliente Final, Constructora, Educación, Horeca, Industria, Ingeniería, Inmobiliaria, Instalador, Mina, Retail, Salud, Transporte.
- `tipo_oportunidad`: `VRF_VRV` (VRF / VRV), `VENTILACION_MECANICA` (Ventilación Mecánica), `REFRIGERACION` (Refrigeración), `HVAC_R` (HVAC-R).
- `marca` y `marca_tipo`:

| Marca | Tipos |
|---|---|
| LG, Midea, Daikin | `VRF_VRV`, `HVAC_R` |
| S&P | `VENTILACION_MECANICA`, `HVAC_R` |
| Elgin, Copeland | `REFRIGERACION`, `HVAC_R` |

`TipoProyecto`, `Prioridad`, `Moneda` y `Motivo` no son tablas: son enumeraciones fijas del contrato.

**Índices**, además de los que crean las claves: `solicitud(ejecutivo_id)`, `solicitud(ingeniero_id)`, `solicitud(cliente_id)`, `documento(solicitud_id)` e `historial_estado(solicitud_id)`.

## 3. Contrato y columnas

**Campos del contrato sin columna**

| Campo | De dónde sale |
|---|---|
| `semaforo`, `acciones_permitidas` | se calculan en cada lectura (RN-51, RN-54) |
| `revisiones` | las solicitudes con el mismo `numero`, por `numero_revision`, incluida la propia; vacía en un borrador |
| `cliente_nombre` | `cliente.nombre` |
| `ejecutivo`, `ingeniero`, `historial.usuario` | `usuario`, por su id |
| `tipos_oportunidad`, `marcas` | `solicitud_tipo`, `solicitud_marca`; en `Marca`, `marca_tipo` |
| `borrador`, `evaluacion` | solo entrada: deciden el estado |
| `motivo_descarte` | solo entrada: va a `historial_estado.motivo` |
| `accion`, `resultado` | solo entrada: deciden la transición |

**Columnas que no salen en el contrato:** `creado_en`, `usuario.correo`, `usuario.activo`, `solicitud.numero`, `numero_revision`, `solicitud_origen_id`, `documento.ruta`, `historial_estado.estado_anterior` y los `id` de cliente, catálogos, selección, cotización e historial.

## 4. Migraciones y datos

- Flyway, en `backend/src/main/resources/db/migration/`: `V1__esquema.sql` (tablas), `V2__catalogos.sql` (contenido) y `V3__lector.sql` (vistas y permisos). Una migración aplicada no se edita: se agrega otra.
- Los datos ficticios **no** son una migración: los carga el perfil `demo` al arrancar, solo si `usuario` está vacía. Si fueran de Flyway, al apagar el perfil la validación fallaría por una migración que ya no encuentra.
- Los datos ficticios son los de `frontend/src/mocks/datos.ts`: 6 usuarios, 5 clientes de origen `ERP` (el último sin sector ni teléfono) y 14 solicitudes, con fechas relativas al día de la carga. Se insertan de la más antigua a la más reciente, porque la lista ordena por `id`. Al terminar, la secuencia queda en 12 para que la siguiente sea `SOL-0013`. Cada documento apunta a su propia copia de un PDF mínimo.

## 5. Usuario lector (Módulo 3)

`solicitudes_lector` no tiene permisos sobre las tablas. Solo puede hacer `SELECT` en las vistas del esquema `consulta`, que se llaman igual:

| Vista | Diferencia con la tabla |
|---|---|
| `solicitud` | sin borradores |
| `solicitud_tipo`, `solicitud_marca` | solo de solicitudes registradas |
| `documento` | solo de solicitudes registradas y sin `ruta` |
| `usuario` | sin `correo` |
| `cliente`, `seleccion`, `cotizacion`, `historial_estado`, `sector`, `tipo_oportunidad`, `marca`, `marca_tipo` | igual |

- Con `search_path = consulta`, el SQL generado escribe `SELECT ... FROM solicitud` sin prefijo.
- Además tiene `default_transaction_read_only = on` y `statement_timeout = 5s`. La barrera real son los permisos: esos valores los puede cambiar la propia sesión.
- Las cuatro vistas que excluyen borradores llevan `security_barrier`: sin él, una condición como `nombre::int = 1` se evaluaría también sobre un borrador y el error mostraría su contenido.
- Cada vista y sus columnas llevan `COMMENT` en español, para que el motor entienda los datos.
- El rol se crea una vez a mano (`05-conexiones.md` §3), porque su clave no debe estar en una migración.
- `cliente` incluye a los creados desde un borrador, igual que `GET /clientes/{numero_documento}`.

**Cómo se responden las preguntas de la SPEC §7**

| Pregunta | Cálculo |
|---|---|
| Más de 3 días sin atender | `estado = 'OPORTUNIDAD'` y su último cambio a ese estado hace más de 3 días |
| Adjudicado este mes por tipo | cambio a `ADJUDICADO` en el mes (Lima), `sum(monto_centimos)` por `tipo_oportunidad` **y** `moneda`. Una solicitud con varios tipos cuenta en cada uno: los tipos no se suman entre sí |
| Motivo de pérdida más frecuente | `motivo` de las filas con `estado = 'PERDIDO'` |
| Tiempo promedio de atención | primer cambio a `ATENDIDO` menos la primera fila del historial, por solicitud |
