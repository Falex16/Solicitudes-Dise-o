# Control de Solicitudes de Diseño

Seguimiento de solicitudes de diseño entre Comercial e Ingeniería, de la oportunidad al resultado.
Proyecto integrador del Diploma de Ingeniería de Software con IA. **Todos los datos son ficticios.**

## Estado
| Entrega | Estado |
|---|---|
| Especificación, prototipo, arquitectura, ADR, contrato v0 | listo |
| Frontend (React) | en curso: fase 1 de 5 (base, simulador, ingreso y menú) |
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
Usuarios ficticios (clave `prueba123`):

| Correo | Rol |
|---|---|
| ana@frioandino.test, bruno@frioandino.test | Ejecutivo Comercial |
| diego@frioandino.test, lucia@frioandino.test | Ingeniero de Diseño |
| carla@frioandino.test | Gerencia |

Otros comandos: `npm run build`, `npm run lint`, `npm test` y `npm run tipos` (regenera los tipos desde el contrato).

## Ver el prototipo
Abre `docs/prototipo/index.html` con doble clic.

## Documentos
`docs/SPEC.md` · `docs/ARQUITECTURA.md` · `docs/adr/` · `docs/contrato/openapi.yaml` · `PROMPTS.md`
