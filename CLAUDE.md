# CLAUDE.md · Control de Solicitudes de Diseño

Lee primero @docs/SPEC.md, @docs/ARQUITECTURA.md y `docs/contrato/openapi.yaml`.
Para el backend, además, el expediente `docs/backend/` (01 a 07). Si un pedido contradice alguno, o falta un dato, detente y pregunta.

## Contexto de negocio
- Reglas y permisos: @docs/backend/01-reglas-y-permisos.md. Cita la regla (RN-XX) en la prueba que la comprueba.
- Roles: EJECUTIVO, INGENIERO, GERENCIA (solo lectura, 403 ante cualquier escritura).
- Nunca puede fallar: transiciones de estado (fuera de tabla = 409), no enviar dos veces una cotización, una fila de historial por cada cambio.
- Orden de los errores: 401, 403 (CSRF o Gerencia), 400 o 413, 404, 403 (rol o dueño), 409, 422.
- Datos siempre ficticios. Nada de la empresa real en este repositorio.

## Contexto tecnológico
- `frontend/`: React 18, TypeScript, Vite, TanStack Query, React Router.
- `backend/`: Java 17, Spring Boot 3.5, Spring Security, Spring JDBC (`JdbcClient`, sin JPA), Flyway, JUnit 5, PostgreSQL 18 instalado en Windows (sin Docker).
- La guía del curso habla de FastAPI, Pydantic, Alembic y pytest: la correspondencia está en `docs/backend/05-conexiones.md` §1.
- Usa Context7 antes de usar o configurar una librería.

## Contexto arquitectónico
- El contrato OpenAPI es la fuente de verdad; ningún endpoint se programa si no está en él. Los tipos del frontend se generan de él, no se escriben a mano.
- snake_case, montos en céntimos enteros (`BIGINT`), fechas YYYY-MM-DD, enumeraciones en MAYÚSCULAS. Mismos nombres en SPEC, contrato, base y frontend.
- Backend por capas: controller → service → repository, con `record` como modelos. Reglas y transacciones solo en service; SQL solo en repository y siempre con parámetros.
- Modelo de datos: `docs/backend/03-modelo-datos.md`. El esquema cambia solo con una migración nueva de Flyway; no se edita una ya aplicada.
- `POST /sesion` y los datos ficticios existen solo con el perfil `demo`, apagado por defecto.
- El frontend nunca accede a la base de datos; la IA solo se llama desde el backend y lee con `solicitudes_lector`.

## Contexto de ingeniería
- Toda pantalla tiene estados cargando, vacío, error y éxito. Accesibilidad básica.
- El diseño de referencia es `docs/prototipo/index.html` (aprobado).
- Escribe solo lo que la historia necesita; reutiliza lo existente.
- Cada endpoint tiene pruebas del caso feliz y de cada error de `docs/backend/04-contrato-errores.md`, contra `DB_TEST_URL`. Los textos de error son los de ese documento.
- Backend simulado en `frontend/src/mocks/` (MSW); la tabla de estados y permisos está en `reglas.ts`. `VITE_API=real` lo desactiva. Si cambia una regla, cambian el expediente, el simulador y sus pruebas.

## Contexto operativo
- Comandos de `frontend/`: `npm run dev`, `npm run build`, `npm run lint`, `npm test`; `npm run tipos` al cambiar el contrato.
- Comandos de `backend/` (cuando exista): `./mvnw spring-boot:run "-Dspring-boot.run.profiles=demo"` levanta y migra; `./mvnw test` prueba.
- No leas ni edites `.env`; toda variable nueva va en `.env.example` con `cambia-esto`. No instales dependencias sin decir cuál y por qué.
- Plan antes de código; contrato antes que pantalla. Un plan que toca datos o seguridad lo aprueba una persona.
- Registra en PROMPTS.md los prompts que generen partes importantes y lo que se corrigió.
