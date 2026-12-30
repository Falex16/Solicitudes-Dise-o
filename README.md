# Control de Solicitudes de Diseño

Seguimiento de solicitudes de diseño entre Comercial e Ingeniería, de la oportunidad al resultado.
Proyecto integrador del Diploma de Ingeniería de Software con IA. **Todos los datos son ficticios.**

## Estado
| Entrega | Estado |
|---|---|
| Especificación, prototipo, arquitectura, ADR, contrato v1 | listo |
| Frontend (React), con backend simulado | listo |
| Expediente del backend (`docs/backend/`) | listo |
| Backend (Spring Boot + PostgreSQL) | en curso: fase 4 de 6 (base de datos, sesión, consultas, lista, registro, archivos y atención) |
| Consultas en lenguaje natural | pendiente |
| Agentes | pendiente |

## Ejecutar desde cero
1. Instala [Node.js](https://nodejs.org) 22.13 o posterior de la versión 22, o la versión 24.
2. Abre una terminal en la carpeta `frontend` de este proyecto.
3. Instala las dependencias: `npm ci`
4. Inicia la aplicación: `npm run dev`
5. Abre http://localhost:5173 en Chrome o Edge.

No hace falta base de datos ni archivo `.env`: el backend está simulado en el navegador. Los datos se reinician al recargar la página.

**Modo demostración:** no hay inicio de sesión. Entra como Ana Torres (Ejecutivo) y el selector "Ver como" del menú cambia de usuario:

| Rol | Usuarios ficticios |
|---|---|
| Ejecutivo Comercial | Ana Torres, Bruno Quispe |
| Ingeniero de Diseño | Diego Salas, Lucía Paredes |
| Gerencia | Carla Montes |

> No publiques esta versión en internet: cualquiera podría elegir cualquier rol. El motivo está en `docs/adr/0002-sin-inicio-de-sesion.md`.

Comprobar el código: `npm run build`, `npm run lint` y `npm test`. Al cambiar el contrato: `npm run tipos`.

## Ver el prototipo
Abre `docs/prototipo/index.html` con doble clic.

## Documentos
`docs/SPEC.md` · `docs/ARQUITECTURA.md` · `docs/adr/` · `docs/contrato/openapi.yaml` · `docs/backend/` · `PROMPTS.md`
