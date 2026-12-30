# 07 · Prueba del tropiezo

El prompt T7 de la guía 13, adaptado a Spring Boot, le pidió a Claude Code leer el repositorio y decir qué le faltaba para construir el backend sin inventar. En cada ronda respondió un agente nuevo, de solo lectura y sin el contexto de quien escribió el expediente. Fecha: 30-dic-2026.

| Ronda | Preguntas | Graves | Medias | Menores |
|---|---|---|---|---|
| Antes de escribir (huecos entre SPEC, contrato y simulador) | 10 | — | — | — |
| 1 | 16 | 1 | 8 | 7 |
| 2, después de corregir | 6 | **0** | 2 | 4 |

"Autor" = lo decidió Fabrizio Peña. "Técnica" = la resolvió Claude Code sin cambiar el negocio.

## Antes de escribir

| # | Pregunta | Respuesta | Decide |
|---|---|---|---|
| 1 | ¿Qué pasa con la cotización guardada al eliminar la selección? | Se borra con su archivo (RN-35) | Autor |
| 2 | ¿Qué archivos se copian a la revisión? | Solo los de Comercial (RN-42) | Autor |
| 3 | ¿Se corrige el nombre de un cliente? | Sí, si su origen es `NUEVO`; en uno del ERP, no (RN-11) | Autor |
| 4 | ¿Qué dice el historial al cambiar de ingeniero editando? | `Datos modificados. Reasignado a …` (RN-50) | Autor |
| 5 | ¿Qué límites faltan? | Longitudes, 10 archivos y 50 MB por envío (RN-19 a RN-21) | Autor |
| 6 | ¿Qué ve el usuario lector? | Vistas sin borradores (03 §5) | Autor |
| 7 | ¿`respuesta_tecnica` o `seleccion`? | `seleccion`, como el contrato; se corrigió la SPEC | Autor |
| 8 | ¿Cómo separar cambios de estado y notas en el historial? | Columna interna `estado_anterior` (03 §2) | Autor |
| 9 | ¿Se confirman los supuestos de la SPEC §11? | Sí: 2 días, 10 MB y hasta el primer `ATENDIDO` | Autor |
| 10 | ¿Dónde corre PostgreSQL? | El instalado en Windows, con otra base para pruebas (05 §3) | Autor |

## Ronda 1

| # | Gravedad | Pregunta | Respuesta | Se corrigió | Decide |
|---|---|---|---|---|---|
| 1 | GRAVE | ¿Una solicitud registrada puede pasar a otro cliente? | Sí, y el historial lo dice; en una revisión, no | SPEC HU3, 01 RN-28 y §5, 02, 04, contrato, simulador y pantalla | Autor |
| 2 | Media | ¿Cómo se cuenta un salto de línea? | Como uno: `\r\n` pasa a `\n` antes de contar | 01 RN-19, 04 §4, simulador | Técnica |
| 3 | Media | ¿Dónde va `/api`? | En los controllers, para que la página pueda leer la cookie CSRF | 05 §2 | Técnica |
| 4 | Media | ¿Qué parche de Spring Boot 3.5? | 3.5.16 o posterior, con `max-part-count` escrito | 05 §1 y §2 | Técnica |
| 5 | Media | ¿Y si dos usan el mismo cliente a la vez? | Al crearlo, el segundo usa el existente. Al corregirlo, gana el último: límite aceptado | 01 RN-11, RN-12 y §7 | Autor |
| 6 | Media | ¿Qué es un correo válido? | El patrón de la pantalla, no `@Email` | 01 RN-15, contrato | Técnica |
| 7 | Media | ¿Dónde escriben archivos las pruebas? | En una carpeta temporal de JUnit | 05 §6 | Técnica |
| 8 | Media | ¿Los 50 MB valen para JSON? | No, solo para formularios; queda como riesgo aceptado | 01 RN-21, 02 §2, 06 §2 | Técnica |
| 9 | Media | ¿Y si falta en el disco un archivo al crear la revisión? | No se guarda nada; 500 | 01 RN-42, 02 §7 | Técnica |
| 10 | Menor | ¿Tildes y ñ en `.env`? | No usarlas: Spring lo lee en ISO-8859-1 | 05 §4 | Técnica |
| 11 | Menor | ¿Qué es "más recientes"? | `id` descendente | 01 RN-53, 03 §4 | Técnica |
| 12 | Menor | ¿Valores repetidos? | Se quitan | 04 §4, simulador | Técnica |
| 13 | Menor | ¿Ruta inexistente, método equivocado y CORS? | 404, 405 y el 403 de Spring en texto plano | 04 §1 y §2 | Técnica |
| 14 | Menor | ¿Tipos estrictos en JSON? | Se acepta lo convertible sin pérdida | 01 RN-57, 04 §4 | Técnica |
| 15 | Menor | ¿Los 50 MB son de archivos o de la petición? | De archivos; Tomcat corta en 51 MB | 01 RN-21, 05 §2, simulador | Técnica |
| 16 | Menor | El simulador aceptaba `2026-02-30` | Ya no | simulador | Técnica |

## Ronda 2

| # | Gravedad | Pregunta | Respuesta | Se corrigió | Decide |
|---|---|---|---|---|---|
| 1 | Media | ¿`PLANO.PDF` vale? ¿Cuánto es 1 MB? | Sí; 1 048 576 bytes | 01 RN-20, contrato | Técnica |
| 2 | Media | La cookie `JSESSIONID` real impide volver al simulador | Nombres propios: `SOLICITUDES_SESION` y `SIM_SESION` | 05 §2, contrato, simulador | Técnica |
| 3 | Menor | ¿En qué orden van archivos, tipos, marcas e ingenieros? | Por `id` | 04 §5 | Técnica |
| 4 | Menor | ¿Gerencia puede usar `POST /sesion`? | Sí, es la excepción | 01 RN-03, contrato | Técnica |
| 5 | Menor | ¿Qué texto lleva Reasignar sin ingeniero? | "Elige un ingeniero activo." | 04 §2 | Técnica |
| 6 | Menor | ¿Un carácter nulo en un texto? | Se quita | 01 RN-19, 04 §4 | Técnica |

La ronda 2 no dejó preguntas graves, así que no se repitió. Los agentes no ejecutaron Spring: lo que depende de su configuración se confirma al programar.
