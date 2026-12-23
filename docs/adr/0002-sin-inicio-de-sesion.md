# ADR-0002 · El MVP no tiene inicio de sesión

Fecha: 2026-12-23 · Estado: aceptado

## Contexto
La aplicación se migrará a GESTOR, el portal interno, que ya tiene sesión propia con los usuarios del ERP. El checklist de seguridad del curso (capa 2) pide que, si el MVP no tiene sesión de usuario, esté escrito y justificado.

## Opciones
1. Pantalla de ingreso propia con correo y clave.
2. Entrada directa con usuarios de prueba y un selector "Ver como".

## Decisión
Opción 2, como modo demostración.

## Por qué
Un ingreso propio se desecharía al migrar y obligaría a guardar y proteger claves que no hacen falta. La identidad vendrá de GESTOR.

## Qué se mantiene
- Los permisos por rol y por dueño se validan en el servidor (hoy, el simulador): 401 sin sesión, 403 sin permiso, 409 si el estado no lo permite. Ocultar un botón no es un permiso.
- "Ver como" solo cambia el usuario de prueba; no da permisos que su rol no tenga.

## Consecuencias
- **Esta versión es de demostración y no debe publicarse en internet**: cualquiera podría elegir cualquier rol. Solo se usa en local y con datos ficticios.
- En el backend, `POST /sesion` solo debe existir con un perfil de demostración, apagado por defecto.
- Al migrar se eliminan `frontend/src/demo/`, su uso en `App.tsx` y `POST /sesion`. `GET /sesion` devolverá el usuario de GESTOR y las pantallas no cambian.
- Pendiente: definir cómo comparte GESTOR su sesión y cómo se asigna el rol a cada usuario del ERP.
