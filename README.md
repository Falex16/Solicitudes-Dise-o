# Control de Solicitudes de Diseño

Seguimiento de solicitudes de diseño entre Comercial e Ingeniería, de la oportunidad al resultado.
Proyecto integrador del Diploma de Ingeniería de Software con IA. **Todos los datos son ficticios.**

## Estado
| Entrega | Estado |
|---|---|
| Especificación, prototipo, arquitectura, ADR, contrato v0 | listo |
| Frontend (React) | en curso: fase 4 de 5 (tablero y lista, registro, detalle y todas las acciones) |
| Backend (Spring Boot + PostgreSQL) | pendiente |
| Consultas en lenguaje natural | pendiente |
| Agentes | pendiente |

## Ejecutar el frontend
Requiere Node 20 o superior.

```
cd frontend
npm install
npm run dev
```

Abre http://localhost:5173 en Chrome o Edge. El backend está simulado: los datos se reinician al recargar la página.

**Modo demostración:** no hay inicio de sesión. Entra como Ana Torres (Ejecutivo) y el selector "Ver como" del menú cambia de usuario:

| Rol | Usuarios ficticios |
|---|---|
| Ejecutivo Comercial | Ana Torres, Bruno Quispe |
| Ingeniero de Diseño | Diego Salas, Lucía Paredes |
| Gerencia | Carla Montes |

> No publiques esta versión en internet: cualquiera podría elegir cualquier rol. El motivo está en `docs/adr/0002-sin-inicio-de-sesion.md`.

Otros comandos: `npm run build`, `npm run lint`, `npm test` y `npm run tipos` (regenera los tipos desde el contrato).

## Ver el prototipo
Abre `docs/prototipo/index.html` con doble clic.

## Documentos
`docs/SPEC.md` · `docs/ARQUITECTURA.md` · `docs/adr/` · `docs/contrato/openapi.yaml` · `PROMPTS.md`
