# Bitácora de prompts

## Herramientas
- Claude Code.
- Ponytail 5.3.3 (plugin): revisado con Cisco Skill Scanner 2.3.2 el 24-nov-2026, sin hallazgos.
- Context7 (MCP, documentación de librerías): instalado sin revisión con el escáner.
- Caveman: no se instaló, por un hallazgo alto del escáner.

## Definición (23-dic-2026)
| Prompt (resumido) | Resultado | Decisión humana |
|---|---|---|
| Analiza mi propuesta y dime qué mejorar, empresarial y fluida | Lista de mejoras al proceso | Ingeniero seleccionable, no cola; acepté el resto |
| ¿Qué tan necesario es el rol de Gerencia? | Opinión: solo consulta | Gerencia solo lectura; descarta y reasigna el Ejecutivo |
| ¿Listado o tablero como Odoo? | Ambas vistas, sin arrastrar tarjetas | Aprobado |
| Redacta la especificación | `docs/SPEC.md` | Incluye tablero y lista |
| Haz mockups de todas las pantallas | `docs/prototipo/` | Diseño aprobado |
| Arma la estructura antes de React | Este repositorio | Aprobada |

## Frontend (23-dic-2026)
| Prompt (resumido) | Resultado | Decisión humana / corrección |
|---|---|---|
| Lee los documentos y muéstrame un plan por fases del frontend | Plan de 5 fases y 4 vacíos del contrato: marcas, alcance, acciones permitidas y CSRF | Aprobado con 3 ajustes: eliminar borradores, comentario en el historial y descarte con menos datos |
| Fase 1: base, tipos, mocks, ingreso y menú | Contrato 0.2.0, SPEC v1.1, simulador completo, ingreso y menú por rol | Corregido por Claude: MSW no escribe las cookies en la página, las escribe el simulador; router simple en lugar del de datos, que fallaba en las pruebas |
| Actualiza React Router a la 7 y comprueba el móvil en cada fase | `react-router` 7.18.8; 0 avisos de `npm audit` en la aplicación | Decisión humana: no esperar a la fase 5 para el móvil ni aceptar los avisos |
| Fase 2: tablero y lista (HU2) | Filtros en la URL, búsqueda, orden, semáforo, cerradas y borradores | Corregido tras revisar en móvil: la lista desbordaba la página y el menú ocupaba demasiado |
| Quita el inicio de sesión: entrada directa y "Ver como" | Modo demostración en `frontend/src/demo/`, ADR-0002, contrato 0.3.0, SPEC v1.2 | Decisión humana: la identidad vendrá de GESTOR; los permisos se siguen validando en el servidor |
| Fase 3: registro, edición y borradores (HU1, HU3 CA3) | Formulario único para registrar, descartar, borradores y corregir; detalle mínimo con historial | Corregido tras probar en Chrome: campos que sobresalían en móvil y el texto "Sin archivos seleccionados" con archivos ya adjuntos |
| Ajustes a la fase 3: obligatorios, sectores, marcas por tipo, HVAC-R y aviso de salida | Contrato 0.4.0, SPEC v1.3; el simulador valida lo mismo que el formulario | Decisión humana: qué es obligatorio y los catálogos. Corregido por Claude: el aviso de salida exige el enrutador de datos, que reemplaza al simple |
| Corregir sector, correo y teléfono de clientes existentes | Contrato 0.5.0, SPEC v1.4; documento y nombre siguen bloqueados | Decisión humana. Pendiente para GESTOR: si la corrección también actualiza el ERP |
| Fase 4: detalle y acciones por estado y rol (HU3 a HU6) | Detalle completo y formularios de observar, selección, cotización, resultado, reasignar y descartar; prueba del flujo completo | Agregado por Claude: confirmación antes de enviar la cotización, porque solo se envía una vez. Los formularios comparten validación, adjuntos y aviso de salida con el registro |
| Fase 5: calidad (permisos y transiciones, accesibilidad, móvil, criterios, prototipo y README) | Matriz de 17 operaciones × 10 estados × 5 usuarios, axe en todas las pantallas, HU1 a HU6 recorridas en Chrome | Corregido por Claude: el foco se perdía al cambiar de pantalla y tras cada acción, contraste de las columnas vacías, título de la pestaña, pantallas de error sin salida, y textos y detalles distintos del prototipo |
| Cierre del frontend: contraste de los campos y avisos de `npm audit` | Borde de los campos a 3:1; Vite 8, Vitest 5, plugin de React 6 y jsdom 29; 0 avisos | Decisión humana: cambiar el borde del prototipo aprobado. Corregido por Claude: con Vitest 5 las pruebas cargaban React Router dos veces |

## Expediente del backend (30-dic-2026)
| Prompt (resumido) | Resultado | Decisión humana / corrección |
|---|---|---|
| Prepara el expediente en `docs/backend/` sin programar; muéstrame el plan y los huecos | Plan y 10 decisiones pendientes | Aprobadas las 10, con un cambio: el nombre se corrige en clientes de origen `NUEVO` |
| Escribe el expediente (T1 a T6 y T8, adaptados a Spring Boot) | 7 piezas, contrato 1.0.0, SPEC v1.5, `CLAUDE.md` y `.env.example` | Corregido por Claude tras probar el modelo en PostgreSQL 18: `lpad` recorta los números de 5 cifras. Los diagramas y los códigos se compararon con el contrato por programa |
| T7, prueba del tropiezo con un agente sin contexto, dos rondas | 16 preguntas y luego 6; las graves pasaron de 1 a 0 | Decisión humana: una registrada puede cambiar de cliente, salvo en una revisión; si dos corrigen al mismo cliente, gana el último |
| Actualiza el simulador, las pantallas y las pruebas con lo que cambió | Cotización borrada con la selección, historial con cliente e ingeniero, límites, nombre de cliente nuevo | Corregido por Claude tras probar en Chrome: la cookie `JSESSIONID` de otra aplicación de `localhost` impedía entrar a la demostración |

## Backend (desde el 30-dic-2026)
| Prompt (resumido) | Resultado | Decisión humana / corrección |
|---|---|---|
| Guíame para preparar PostgreSQL, un comando a la vez | Dos bases y dos roles; el lector no puede escribir | Las claves las escribió el autor; Claude no las vio |
| Muéstrame el plan del backend por fases y haz la fase 1 | Proyecto Spring Boot 3.5.16, migraciones V1 a V3 y 64 pruebas | Decisión humana: plan de 6 fases con una pausa en cada una. Corregido por Claude: una pérdida sin motivo pasaba el `CHECK`, y el lector podía deducir datos de un borrador por el mensaje de error |
| Revisa el commit, publícalo y haz la fase 2 | Sesión de demostración, CSRF, CORS, errores con un solo formato, datos ficticios y consultas; 129 pruebas | Corregido por Claude tras probar la API en marcha: Spring renovaba la sesión en cada petición y la siguiente daba 401. Las pruebas no lo veían; se agregó una que sí |
| Fase 2 aprobada: sigue con la fase 3 | Lista, detalle, registro, borradores, corrección y archivos; 282 pruebas | Decisión humana: el autor comprobó la fase 2 en Chrome antes de seguir. Recorrido por Claude en el navegador con la API real y la base de pruebas |
| Publica las fases 2 y 3 y haz la fase 4 | Atender, observar, reenviar, selección técnica, descartar y reasignar; 342 pruebas | Decisión humana: el autor aprobó la fase 3 antes de seguir. Recorrido por Claude en Chrome con la API real y la base de pruebas. Corregido por Claude: 1.5 en `ingeniero_id` responde 400, como dice el contrato |
