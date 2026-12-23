# CLAUDE.md · Control de Solicitudes de Diseño

Lee primero @docs/SPEC.md, @docs/ARQUITECTURA.md y `docs/contrato/openapi.yaml`.
Si un pedido contradice alguno, detente y pregunta.

## Contexto de negocio
- Roles: EJECUTIVO, INGENIERO, GERENCIA (solo lectura, 403 ante cualquier escritura).
- Nunca puede fallar: transiciones de estado (SPEC §4, fuera de tabla = 409), no enviar dos veces una cotización, historial de cada cambio.
- Datos siempre ficticios. Nada de la empresa real en este repositorio.

## Contexto tecnológico
- `frontend/`: React 18, TypeScript, Vite, TanStack Query, React Router.
- `backend/`: Java 17, Spring Boot 3.5, Spring JDBC (sin JPA), Flyway, PostgreSQL.
- Usa Context7 antes de usar o configurar una librería.

## Contexto arquitectónico
- El contrato OpenAPI es la fuente de verdad; los tipos del frontend se generan de él, no se escriben a mano.
- snake_case, montos en céntimos enteros, fechas YYYY-MM-DD, enumeraciones en MAYÚSCULAS.
- Backend por capas: controller → service → repository. Reglas solo en service.
- El frontend nunca accede a la base de datos; la IA solo se llama desde el backend.

## Contexto de ingeniería
- Toda pantalla tiene estados cargando, vacío, error y éxito. Accesibilidad básica.
- El diseño de referencia es `docs/prototipo/index.html` (aprobado).
- Escribe solo lo que la historia necesita; reutiliza lo existente.
- Comandos de `frontend/`: `npm run dev`, `npm run build`, `npm run lint`, `npm test`; `npm run tipos` al cambiar el contrato. Los de `backend/` se añadirán al crearlo.
- Backend simulado en `frontend/src/mocks/` (MSW); las reglas de SPEC §4 están en `reglas.ts`. `VITE_API=real` lo desactiva.

## Contexto operativo
- No leas ni edites `.env`. No instales dependencias sin decir cuál y por qué.
- Plan antes de código; contrato antes que pantalla.
- Registra en PROMPTS.md los prompts que generen partes importantes y lo que se corrigió.
