# Arquitectura

El repositorio contiene dos aplicaciones desplegables y una capa de documentación/esquema de base de datos. No comparten paquetes de ejecución: cada aplicación conserva su propio `package.json` y lockfile.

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
    infrastructure/       Acceso PostgreSQL, consultas y migración de datos
    presentation/         Controladores HTTP y validación de peticiones
    security/             Guards JWT y control de roles
database/
  scripts/schema.sql      Esquema relacional de referencia
docs/                     Documentación técnica
k8s/                      Manifiestos Kubernetes
```

## Flujo de datos

1. Las pantallas React llaman a `frontend/src/services/api.js`.
2. En desarrollo, Vite reenvía `/api`, `/docs` y `/docs-json` al backend en `localhost:3000`; en Docker, Nginx proxifica `/api` y `/docs`.
3. NestJS enruta solicitudes mediante controladores en `backend/src/presentation/`, valida DTOs con el pipe global y aplica guards de `backend/src/security/`.
4. `backend/src/infrastructure/database.service.ts` administra el pool PostgreSQL, consultas y carga opcional del JSON heredado.

La lógica actual de validación y coordinación de casos de uso vive en los controladores NestJS; las consultas y el mapeo de registros permanecen en la capa de infraestructura. Se conservaron estas responsabilidades y comportamientos durante los movimientos.

## Entorno y persistencia

- El `.env` local está en la raíz y permanece excluido de Git. `backend/src/config/env.ts` busca el archivo desde el directorio de ejecución y su padre.
- El JSON de migración se conserva en `backend/data/` y está ignorado por Git. Con una `DATABASE_URL` remota, importarlo exige `IMPORT_LEGACY_DATA=true`.
- Docker Compose publica el frontend por el puerto 8080 y expone la API a través del proxy. El volumen `sonrisa-data` monta los datos del backend en `/app/data`.
- Kubernetes usa los manifiestos de `k8s/`; las credenciales se entregan mediante Secrets.
