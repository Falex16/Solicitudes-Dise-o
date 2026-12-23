# ADR-0001 · Elección del stack

Fecha: 2026-12-23 · Estado: aceptado

## Contexto
Una aplicación que crecerá con cuatro módulos (frontend, backend, NL2SQL, agentes) y que después se integrará al portal interno de la empresa, hecho en Spring Boot y React. Un solo desarrollador.

## Opciones
1. React + FastAPI + PostgreSQL (recomendado por el curso).
2. React + Spring Boot + PostgreSQL.

## Decisión
Opción 2.

## Por qué
El código se podrá migrar al portal sin reescribirlo y es el stack de trabajo del autor. PostgreSQL y el contrato OpenAPI se mantienen, así que los módulos 3 y 4 no cambian.

## Consecuencias
- Se reutiliza menos código del Módulo 2 (FastAPI); Alembic y pytest pasan a ser Flyway y JUnit.
- Las reglas, el formato de capas y los revisores del Módulo 2 sí se reutilizan.
