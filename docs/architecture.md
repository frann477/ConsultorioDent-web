# Arquitectura

El proyecto separa una interfaz React/Vite, una API NestJS y la persistencia PostgreSQL en Neon con respaldo local.

```text
frontend/                 React + Vite
  src/
    components/           Elementos de interfaz reutilizables
    pages/                Aplicación clínica y pantalla de autenticación
    services/             Cliente HTTP de la API
    styles/               Estilos globales y de pantalla
    utils/                Funciones compartidas de presentación/dominio
    assets/               Recursos de frontend
backend/                  NestJS + PostgreSQL
  src/
    config/               Carga de variables de entorno
    infrastructure/       Acceso PostgreSQL y esquema
    modules/               Módulos por función clínica
    presentation/         DTOs compartidos para validar peticiones
    security/             Guards JWT y control de roles
database/
  scripts/schema.sql      Esquema relacional de referencia
docs/                     Documentación técnica
```

## Flujo de datos

1. Las pantallas React llaman a `frontend/src/services/api.js`.
2. En desarrollo, Vite reenvía `/api`, `/docs` y `/docs-json` al backend en `localhost:3000`.
3. NestJS enruta solicitudes mediante controladores en `backend/src/modules/`, valida DTOs compartidos en `backend/src/presentation/` y aplica guards de `backend/src/security/`.
4. `backend/src/infrastructure/database.service.ts` administra el pool PostgreSQL, las consultas y la carga opcional del JSON heredado.

La lógica actual de validación y coordinación de casos de uso vive en los controladores NestJS; las consultas y el mapeo de registros permanecen en la capa de infraestructura. Se conservaron estas responsabilidades y comportamientos durante los movimientos.

## Entorno y persistencia

- El `.env` local está en la raíz y permanece excluido de Git. `backend/src/config/env.ts` busca el archivo desde el directorio de ejecución y su padre.
- `DATABASE_URL` selecciona Neon como base principal; `DB_*` configura el pool PostgreSQL local usado como respaldo o de forma directa.
- Ante fallos de conexión, la API cambia al pool local durante la vida del proceso y reintenta la operación una vez. No hay replicación ni failback automático; si el servidor remoto aplicó una escritura pero se perdió la respuesta, ambas bases pueden divergir.
- El JSON de migración se conserva en `backend/data/` y está ignorado por Git.
- Docker Compose ejecuta frontend, backend y PostgreSQL local; los despliegues externos se configuran manualmente.
