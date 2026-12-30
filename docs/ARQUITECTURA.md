# Arquitectura · v1.2 (30-dic-2026)

## 1. Vista general
```mermaid
flowchart LR
  N[Navegador: React + TS] -->|HTTP/JSON, contrato OpenAPI| B[API Spring Boot en capas]
  B -->|SQL| P[(PostgreSQL)]
  B --> F[Archivos en disco]
  B -. Módulo 3 .-> C[API de Claude: NL2SQL, usuario lector]
  A[Módulo 4: agente frontend y agente backend] -. construyen .-> N
  A -.-> B
```

## 2. Stack
| Capa | Tecnología | Origen |
|---|---|---|
| Frontend | React 18, TypeScript 5, Vite 8, TanStack Query 5, React Router 7 | recomendado |
| Contrato | OpenAPI 3.0 | recomendado |
| Backend | Java 17, Spring Boot 3.5, Spring Security, Spring JDBC | propio (ADR-0001) |
| Base de datos | PostgreSQL | recomendado |
| Migraciones | Flyway | propio (ADR-0001) |
| IA embebida | API de Claude | recomendado |

## 3. Compatibilidad
| Par | Puente | Riesgo |
|---|---|---|
| Frontend ↔ contrato | `openapi-typescript` genera los tipos | tipos desactualizados: regenerar al cambiar el contrato |
| Contrato ↔ backend | contrato escrito primero; pruebas por endpoint | no se genera solo desde Java: revisar diferencias |
| Backend ↔ base de datos | Spring JDBC + Flyway | SQL manual: siempre con parámetros |
| Base de datos ↔ NL2SQL | usuario `solicitudes_lector`, solo vistas del esquema `consulta` | un borrador no debe verse: las vistas los excluyen |
| Repositorio ↔ agentes | CLAUDE.md y `.claude/agents` | — |

## 4. Capas
- Frontend `frontend/src/`: `pages/`, `components/`, `api/` (cliente y tipos generados), `mocks/`, `demo/` (acceso automático y "Ver como").
- Backend: paquetes por módulo (`solicitudes`, `clientes`, `usuarios`, `catalogos`), cada uno controller → service → repository. El detalle está en `docs/backend/`.

## 5. Convenciones
Entidades con el mismo nombre en SPEC, contrato, base y frontend. Dominio en español; interfaz en español.

## 6. Seguridad
Sin inicio de sesión en el MVP (ADR-0002): en modo demostración, `POST /sesion` abre la sesión del usuario de prueba elegido. Al migrar a GESTOR se eliminan `frontend/src/demo/` y ese endpoint, que solo existe con el perfil `demo`, apagado por defecto; las pantallas siguen leyendo el usuario de `GET /sesion`.

Sesión con cookie y CSRF; 401 sin sesión y 403 sin permiso; permisos por rol y por dueño en el service; validación de entrada; archivos por tipo y tamaño; secretos en `.env`. Las 6 capas están en `docs/backend/06-seguridad.md`.

## 7. Riesgos y pendientes
- Los prompts del curso asumen FastAPI: la correspondencia está en `docs/backend/05-conexiones.md` §1.
- Simulados: ERP de clientes, envío de correo e identidad del usuario.
- **Límite conocido:** Flyway 11.7, el que trae Spring Boot 3.5, está verificado hasta PostgreSQL 17 y aquí se usa el 18. Migra bien, pero avisa "Flyway upgrade recommended" en cada arranque. Se resuelve al subir de versión de Spring Boot; no se cambia Flyway por separado.
- La demostración no debe publicarse en internet: cualquiera podría elegir cualquier rol.
- Falta definir con GESTOR cómo comparte su sesión y cómo se asigna el rol a cada usuario del ERP.
- Falta definir con GESTOR si corregir los datos de un cliente también actualiza el ERP. Hoy solo cambia en este sistema.
