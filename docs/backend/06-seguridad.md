# 06 · Seguridad en 6 capas

`…` es `backend/src/main/java/pe/frioandino/solicitudes/`. El backend se construye por fases: las fases 1 a 4 cubren la base de datos, el usuario lector, la sesión, CSRF, CORS, el formato de los errores, la lista, el registro, los archivos y la atención; lo demás fija dónde vivirá cada control.

## 1. Capas

| # | Capa | Riesgo en este proyecto | Control | Dónde vive | Cómo se comprueba |
|---|---|---|---|---|---|
| 1 | Entrada | Un formulario con datos imposibles, un ejecutable renombrado o un archivo enorme | Tipos, longitudes, catálogos y archivos (RN-10 a RN-21); límites de Tomcat | contrato, `…/solicitudes/Formulario.java`, `SolicitudService.java`, `…/config/WebConfig.java`, `application.yml` | una prueba 422 por campo y una 413 |
| 1 | Entrada | Un archivo subido que se ejecuta o se abre como página | Nombre en disco propio (UUID), fuera de `src`; se entrega como `octet-stream`, `attachment` y `nosniff` | `…/solicitudes/ArchivoStorage.java`, `DocumentoController.java` | nombre `../../x.pdf` no sale de `UPLOADS_DIR` |
| 1 | Entrada | Un error que revela SQL o rutas | 500 genérico; el detalle, solo en el registro | `…/config/ErroresHandler.java` | prueba que fuerza un fallo |
| 2 | Identidad | Cualquiera elige cualquier rol | `POST /sesion` solo con el perfil `demo`, apagado por defecto y limitado a `127.0.0.1` | `…/usuarios/SesionDemoController.java` (`@Profile("demo")`), `application-demo.yml` | sin perfil, `POST /sesion` responde 401 |
| 2 | Permisos | Cambiar un id en la URL para tocar lo de otro o leer un borrador ajeno | Rol y dueño en el service, con una sola tabla que también calcula `acciones_permitidas` (RN-05, RN-06, RN-54) | `…/solicitudes/Reglas.java` | la matriz de 17 operaciones × 10 estados × 5 usuarios de `transiciones.test.ts`, repetida en JUnit |
| 2 | Permisos | Otra página escribe usando la sesión abierta | Token CSRF, `SameSite=Lax`, CORS con un solo origen | `…/config/SeguridadConfig.java` | escritura sin token: 403 |
| 3 | Negocio | Enviar dos veces la misma cotización | Transacción con `SELECT … FOR UPDATE` sobre la solicitud (RN-39, RN-55) | `…/solicitudes/SolicitudService.java` | dos envíos a la vez: un 200 y un 409 |
| 3 | Negocio | Cambiar el estado sin dejar rastro, o a medias | Estado e historial en la misma transacción (RN-50) | `…/solicitudes/SolicitudService.java`, `AtencionService.java` | la prueba de la matriz cuenta filas del historial |
| 3 | Negocio | Que el cliente mande el código, el estado o la fecha de envío | Los calcula el servidor; el `record` de entrada no los tiene (RN-56) | `…/solicitudes/` | enviarlos no cambia nada |
| 4 | Datos | Inyección SQL en la búsqueda `q` | `JdbcClient` con parámetros; nunca se une texto. `%` y `_` se escapan para `LIKE` | `…/{modulo}/*Repository.java` | buscar `' OR 1=1 --` y `%` no devuelve todo |
| 4 | Datos | Que el motor del Módulo 3 borre datos o lea borradores | Usuario lector con `SELECT` solo sobre vistas (`03-modelo-datos.md` §5) | `V3__lector.sql` | conectado como lector, `UPDATE` y `public.solicitud` fallan |
| 4 | Datos | Un error de programación deja datos incoherentes | `CHECK`, claves foráneas y únicas | `V1__esquema.sql` | insertar una enviada sin monto falla |
| 5 | Secretos | Subir la clave de la base o de la API de Claude | `.env` ignorado; `.env.example` sin valores | `.gitignore`, `.env.example` | `git log --all -- .env` vacío |
| 6 | Entorno de la IA | Que la IA lea `.env`, borre archivos o suba cambios sola | `deny` para `.env` en cualquier carpeta y `rm`; `ask` para `git push` e instalar | `.claude/settings.json` | pedirle leer `.env` se bloquea |
| 6 | Entorno de la IA | Una skill o MCP de terceros con código malicioso | Revisión previa con Cisco Skill Scanner; el MCP de base de datos usará el lector | `PROMPTS.md` | registro de cada uno |

## 2. Riesgos aceptados en el MVP

- **La extensión no garantiza el contenido.** No se revisa la firma ni hay antivirus. El archivo nunca se ejecuta en el servidor. Antes de producción hay que agregarlo.
- **`solicitudes_app` es dueño de la base** y también migra. En producción convendría separar el usuario que migra del que atiende.
- **Todos ven los montos** de las solicitudes registradas. Es una decisión de negocio (HU2 CA6).
- **El cuerpo JSON no tiene límite de tamaño propio.** Solo lo alcanza quien ya tiene sesión, en este mismo equipo.
- **Cookie sin `Secure`**: la demostración usa HTTP en este equipo.

## 3. Checklist de la guía 15

"Definido" = escrito en el expediente, falta programarlo y probarlo.

| Capa | Control | Estado |
|---|---|---|
| 1 | Cada endpoint valida tipos, longitudes, formatos y rangos | **cumplido** en lista, registro, archivos y atención (`RegistroTest`, `DocumentoTest`, `AtencionTest`); definido en cotización |
| 1 | Fechas `YYYY-MM-DD` y enumeraciones cerradas | **cumplido** (`RegistroTest`) |
| 1 | 422 sin detalles internos | **cumplido** (`SeguridadTest`) |
| 2 | Matriz rol → acción escrita | **cumplido** (`01-reglas-y-permisos.md` §4) |
| 2 | Sin inicio de sesión: escrito y justificado | **cumplido** (ADR-0002) |
| 2 | 401 y 403; ningún dato ajeno por cambiar un id | **cumplido** en lo programado; la matriz completa, en la fase 5 |
| 3 | Reglas en el service | **cumplido** en lo programado |
| 3 | Transacción todo o nada | **cumplido** en registro, archivos y atención (`DocumentoTest`, `AtencionTest`) |
| 3 | Totales, estados y fechas los calcula el servidor | **cumplido** en el registro (`RegistroTest`) |
| 4 | Ninguna consulta une texto | **cumplido** (`ListaTest`) |
| 4 | Usuario lector solo `SELECT` | **cumplido** (`LectorTest`) |
| 4 | Solo datos ficticios | **cumplido** (`DatosDemo`) |
| 5 | `.env` ignorado y nunca subido | **cumplido** (historial revisado el 30-dic-2026) |
| 5 | `.env.example` completo y sin valores | **cumplido** |
| 5 | Ninguna clave en código, `CLAUDE.md` ni `PROMPTS.md` | **cumplido** |
| 6 | `settings.json` con allow, ask y deny | **cumplido** |
| 6 | Skills y MCP de terceros auditados y registrados | parcial: Ponytail revisado; falta revisar Context7 (`PROMPTS.md`) |
| 6 | MCP de base de datos con el usuario lector | pendiente: Módulo 3 |
| 6 | Una persona aprueba los planes que tocan datos o seguridad | **cumplido** (`PROMPTS.md`) |
