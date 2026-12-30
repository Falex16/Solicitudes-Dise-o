# 05 · Conexiones e integraciones

## 1. Del stack de la guía al de este proyecto

La guía supone FastAPI; el cambio está decidido en ADR-0001.

| En la guía | Aquí | Dónde vive |
|---|---|---|
| Python | Java 17 (el JDK puede ser posterior; se compila para 17) | `backend/pom.xml` |
| FastAPI, router | Spring Boot 3.5.16 o un parche posterior de la 3.5, `@RestController` | `…/{modulo}/*Controller.java` |
| Dependencias (`Depends`) | Spring Security para sesión, CSRF y Gerencia; el service para dueño y rol | `…/config/SeguridadConfig.java`, service |
| Pydantic, `schemas.py` | `record` de entrada y salida; validación en el service, que devuelve todos los errores juntos en `campos` | `…/{modulo}/*Service.java` |
| `service.py` | `@Service` con `@Transactional` | `…/{modulo}/*Service.java` |
| `repository.py`, SQLAlchemy | `@Repository` con `JdbcClient` y SQL con parámetros; sin JPA | `…/{modulo}/*Repository.java` |
| `models.py` | `record` del dominio | `…/{modulo}/*.java` |
| Alembic, `alembic upgrade head` | Flyway: migra solo al arrancar. Para PostgreSQL necesita también el módulo `flyway-database-postgresql`. Avisa con PostgreSQL 18: límite conocido (`docs/ARQUITECTURA.md` §7) | `backend/src/main/resources/db/migration/` |
| pytest, `python -m pytest` | JUnit 5 con peticiones HTTP reales (`Navegador`), `./mvnw test` | `backend/src/test/java/` |
| `HTTPException` | excepción propia y `@RestControllerAdvice` | `…/config/ErroresHandler.java` |
| `.env` con pydantic-settings | `spring.config.import` del `.env` | `application.yml` |
| uvicorn | Tomcat incluido, puerto 8080 | `application.yml` |
| `/docs` | `docs/contrato/openapi.yaml`, escrito primero; no se genera desde Java | contrato |

`…` es `backend/src/main/java/pe/frioandino/solicitudes/`. Módulos: `solicitudes` (con selección, cotización, documentos e historial), `clientes`, `usuarios` (con la sesión) y `catalogos`; `config` para lo común.

## 2. Sistemas

| Sistema | Para qué | Cómo se conecta | Variables |
|---|---|---|---|
| Frontend | Consume la API | `http://localhost:8080/api`; en desarrollo Vite reenvía `/api` desde `http://localhost:5173` con `VITE_API=real` | `CORS_ORIGIN` |
| PostgreSQL, aplicación | Datos y migraciones | JDBC, base `solicitudes_diseno`, usuario `solicitudes_app`, dueño de la base | `DB_URL`, `DB_USER`, `DB_PASSWORD` |
| PostgreSQL, pruebas | Pruebas de JUnit | JDBC, base `solicitudes_diseno_test`, mismo usuario | `DB_TEST_URL` |
| PostgreSQL, lector | MCP y consultas del Módulo 3 | usuario `solicitudes_lector`, solo vistas del esquema `consulta` (`03-modelo-datos.md` §5) | `DB_LECTOR_USER`, `DB_LECTOR_PASSWORD` |
| Disco local | Archivos adjuntos | carpeta fuera de `src`, ignorada por git | `UPLOADS_DIR` |
| ERP | Clientes | **Simulado**: filas de `cliente` con origen `ERP` | — |
| Correo | Enviar cotización | **Simulado**: solo se guarda `fecha_envio`. No se usa Mailpit | — |
| API de Claude | Módulo 3 | Todavía no se usa | `ANTHROPIC_API_KEY` |

### Frontend y CORS
- El navegador llama a su mismo origen y Vite reenvía, pero la cabecera `Origin` llega con `http://localhost:5173` y el `Host` cambia a `localhost:8080`. Para Spring es otro origen: sin `CORS_ORIGIN=http://localhost:5173`, las escrituras fallan con 403.
- Se permite solo ese origen, con credenciales, los métodos `GET`, `POST`, `PUT` y `DELETE` y las cabeceras `Content-Type` y `X-XSRF-TOKEN`. Nunca `*`.

### Sesión y CSRF
- El prefijo `/api` va en la ruta de los controllers, no en `server.servlet.context-path`: con él, la cookie `XSRF-TOKEN` se limitaría a `/api` y la página, que está en `/`, no podría leerla.
- Las cookies de `localhost` se comparten entre puertos. Con el nombre por defecto, `JSESSIONID`, chocaría con cualquier otra aplicación Java abierta en este equipo. Por lo mismo, la del simulador se llama `SIM_SESION`.
- Cookie `SOLICITUDES_SESION` (`server.servlet.session.cookie.name`) con `HttpOnly` y `SameSite=Lax`, en memoria: reiniciar el servidor la cierra. Dura 8 horas sin uso, para no perder un formulario largo.
- La sesión guarda solo el id del usuario. En cada petición se lee de la base si sigue activo (RN-01).
- La cookie `XSRF-TOKEN` debe poder leerla JavaScript y salir en la respuesta de `POST /sesion`. En Spring Security 6 el token es diferido y viene enmascarado: hace falta `CookieCsrfTokenRepository.withHttpOnlyFalse()` y `CsrfTokenRequestAttributeHandler` con `setCsrfRequestAttributeName(null)`. El token nunca va en el cuerpo de una respuesta, así que no necesita la máscara.
- La gestión de sesiones de Spring Security está apagada (`sessionManagement` y `requestCache`): la sesión la abre `POST /sesion`. Encendida, renovaba la sesión y el token en cada petición, y dos a la vez se expulsaban entre sí.
- El filtro CSRF actúa antes de revisar la sesión. Para respetar el orden de `01-reglas-y-permisos.md` §1, si no hay sesión se responde 401 aunque también falte el token.
- `POST /sesion` abre siempre una sesión nueva y cierra la anterior ("Ver como").

### Archivos
- Se guardan con un UUID como nombre y sin extensión; el nombre original solo está en `documento.nombre`.
- Al subir, primero se escribe el archivo y luego la fila; si la transacción falla, se borra lo escrito. Al eliminar, primero se confirma la transacción y luego se borra del disco. Lo peor que puede quedar es un archivo sin fila, nunca una fila sin archivo.
- La revisión (RN-42) copia los archivos: cada fila tiene el suyo.

| Propiedad | Valor | Por qué |
|---|---|---|
| `spring.servlet.multipart.max-file-size` | `51MB` | por defecto es 1 MB. El límite de 10 MB lo revisa el service, para responder 422 con su campo |
| `spring.servlet.multipart.max-request-size` | `51MB` | por defecto es 10 MB. `WebConfig` suma los archivos y aplica los 50 MB de RN-21; el margen es para los textos. Los dos casos responden el mismo 413 |
| `server.tomcat.max-part-count` | `50`, escrito | el formulario más grande tiene unas 35 partes, y el valor por defecto cambió entre parches de la 3.5 |
| `server.tomcat.max-part-header-size` | `2KB` | por defecto 512 B: un nombre de 255 caracteres con tildes no cabría |
| `server.tomcat.max-swallow-size` | `-1` | por defecto 2 MB: al rechazar algo mayor, Tomcat corta la conexión y el navegador no recibe el 413 |

### Hora
"Hoy" es la fecha en `America/Lima`, desde un `Clock` único que las pruebas pueden fijar. Los momentos se guardan en `timestamptz`.

## 3. Preparar PostgreSQL (una vez)

Está instalado PostgreSQL 18 como servicio de Windows (`postgresql-x64-18`). No se usa Docker.

1. Inicia el servicio desde una terminal de administrador: `Start-Service postgresql-x64-18`.
2. Entra como administrador de la base: `& "C:\Program Files\PostgreSQL\18\bin\psql.exe" -U postgres`.
3. Ejecuta:

```sql
CREATE ROLE solicitudes_app LOGIN;
CREATE ROLE solicitudes_lector LOGIN;
ALTER ROLE solicitudes_lector SET search_path = consulta;
ALTER ROLE solicitudes_lector SET default_transaction_read_only = on;
ALTER ROLE solicitudes_lector SET statement_timeout = '5s';
CREATE DATABASE solicitudes_diseno OWNER solicitudes_app;
CREATE DATABASE solicitudes_diseno_test OWNER solicitudes_app;
\password solicitudes_app
\password solicitudes_lector
```

`\password` pide la clave sin mostrarla ni guardarla en el historial. Las tablas, las vistas y los permisos del lector los crea Flyway. El rol `solicitudes_lector` debe existir antes de la primera migración.

## 4. Variables

`.env.example` las lista todas con `cambia-esto`; `.env` está en la raíz, ignorado por git.

| Variable | Forma |
|---|---|
| `DB_URL`, `DB_TEST_URL` | `jdbc:postgresql://localhost:5432/{base}` |
| `DB_USER`, `DB_PASSWORD` | `solicitudes_app` y su clave |
| `DB_LECTOR_USER`, `DB_LECTOR_PASSWORD` | `solicitudes_lector` (nombre fijo: la migración le da permisos) y su clave |
| `UPLOADS_DIR` | ruta absoluta con `/`, no `\` |
| `CORS_ORIGIN` | `http://localhost:5173` |
| `ANTHROPIC_API_KEY` | vacía hasta el Módulo 3 |

Spring no lee `.env` por sí solo: `application.yml` lo importa con `spring.config.import: "optional:file:../.env[.properties]"`, porque los comandos se ejecutan en `backend/`. Se interpreta como archivo de propiedades: una `\` dentro de una clave se escribe `\\`. Usa solo caracteres sin tilde ni ñ en claves y rutas: Spring lee estos archivos en ISO-8859-1. En este equipo la carpeta del usuario tiene una Ñ, así que `UPLOADS_DIR` debe estar fuera de ella.

## 5. Perfil `demo`

Está **apagado por defecto**. No hay variable para él en `.env.example`: se enciende a propósito en cada arranque.

| | Sin perfil | Con `demo` |
|---|---|---|
| `POST /sesion` | no existe; sin sesión todo responde 401 | elige un usuario de prueba sin clave |
| Datos ficticios | no se cargan | se cargan si `usuario` está vacía, o de nuevo con `--reiniciar-datos` |
| Dirección | — | `server.address=127.0.0.1`: solo este equipo |

Sin el perfil nadie puede entrar. Es lo esperado hasta la migración a GESTOR, que traerá la identidad.

## 6. Comandos

| Para | Comando, dentro de `backend/` |
|---|---|
| Arrancar la demostración (crea las tablas) | `./mvnw spring-boot:run "-Dspring-boot.run.profiles=demo"` |
| Volver a los datos del principio, con las fechas de hoy | `./mvnw spring-boot:run "-Dspring-boot.run.profiles=demo" "-Dspring-boot.run.arguments=--reiniciar-datos"` |
| Probar | `./mvnw test` |
| Frontend contra la API real | `$env:VITE_API='real'; npm run dev`, dentro de `frontend/` |

El reinicio **borra todo lo registrado** (solicitudes, clientes, usuarios y sus archivos), carga los datos ficticios y deja la aplicación encendida. Hay que apagar antes el backend. Se niega, sin borrar nada, si la base no es `solicitudes_diseno` ni termina en `_test`, o si tiene algún usuario cuyo correo no sea `@frioandino.test`. Sin el perfil `demo` la opción no hace nada. Úsalo una vez; para los arranques normales, el comando de siempre.

Las pruebas usan `DB_TEST_URL`, vacían y migran esa base al empezar y cargan sus propios datos. Si el nombre de la base no termina en `_test`, se niegan a correr. Los archivos van a `backend/target/uploads-pruebas`, no a `UPLOADS_DIR`. Nunca tocan `solicitudes_diseno`.
