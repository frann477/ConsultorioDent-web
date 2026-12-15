# Sonrisa · Gestión de clínica dental

Aplicación para administrar pacientes, odontólogos, citas y cuentas de acceso de una clínica dental. El repositorio separa el frontend React/Vite, la API NestJS y los recursos de base de datos.

## Tecnologías

- Frontend: React 19, Vite 8 y Oxlint.
- Backend: NestJS 11, TypeScript, JWT, Swagger/Scalar y `pg` (node-postgres).
- Base de datos: PostgreSQL en Neon.
- Despliegue: Vercel (Frontend y Backend Serverless), Docker Compose, Nginx y Kubernetes.

## Estructura

```text
frontend/
  src/
    assets/        Recursos de la interfaz
    components/    Componentes reutilizables (Icon)
    pages/         Aplicación clínica y autenticación
    services/      Cliente HTTP de la API
    styles/        Estilos globales y de página
    utils/         Utilidades compartidas
  public/
  package.json
  vite.config.js
  Dockerfile
backend/
  src/
    config/        Variables de entorno
    infrastructure/ Persistencia PostgreSQL y migración de datos
    presentation/  Controladores HTTP y validación de peticiones
    security/      Guards JWT y roles
  data/            Datos JSON heredados locales (ignorado por Git)
  package.json
  Dockerfile
database/
  scripts/schema.sql
  README.md
docs/
  architecture.md
k8s/               Manifiestos Kubernetes
.env.example       Plantilla de configuración local
docker-compose.yml
README.md
```

Consulta [docs/architecture.md](./docs/architecture.md) para el flujo entre capas y [database/README.md](./database/README.md) para el esquema y la persistencia.

## Requisitos

- Node.js 20.19 o posterior y npm.
- Una base PostgreSQL disponible; Neon es la opción de despliegue documentada.

## Instalación y ejecución local

Desde la raíz, instala las dependencias de cada aplicación:

```powershell
npm run install:frontend
npm run install:backend
```

Inicia la API en una terminal:

```powershell
npm run dev:api
```

Inicia Vite en otra terminal:

```powershell
npm run dev
```

Frontend: `http://localhost:5173`. API: `http://localhost:3000/api`; documentación Swagger: `http://localhost:3000/docs`; referencia Scalar: `http://localhost:3000/reference`; esquema OpenAPI JSON: `http://localhost:3000/docs-json`. En desarrollo, Vite reenvía `/api`, `/docs`, `/docs-json` y `/reference` al backend.

Comandos de validación y compilación disponibles desde la raíz:

```powershell
npm run lint
npm run build
npm run typecheck:api
npm run build:api
```

También puedes ejecutar los comandos directamente en cada paquete con `npm --prefix frontend run <script>` o `npm --prefix backend run <script>`.

## Variables de entorno

El backend carga `.env` desde la raíz o desde su carpeta. Si todavía no tienes uno, copia la plantilla sin sobrescribir un `.env` existente:

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Variables principales:

| Variable | Uso |
| --- | --- |
| `PORT` | Puerto de la API; por defecto `3000`. |
| `JWT_SECRET` | Secreto de firma JWT; obligatorio en producción. |
| `DATABASE_URL` | Cadena de conexión PostgreSQL; en Neon usa la URL con `sslmode=require`. |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | Conexión PostgreSQL local en desarrollo si `DATABASE_URL` está vacía; puerto `5432`, usuario `postgres`, base `clinica_dental`. No sustituye `DATABASE_URL` en producción. |
| `ADMIN_EMAIL` | Correo para la cuenta administradora inicial. |
| `ADMIN_PASSWORD` | Contraseña inicial opcional para el administrador; si se omite se genera una aleatoria en el log. |
| `DATA_FILE` | Ruta opcional del JSON heredado para importación inicial. |
| `IMPORT_LEGACY_DATA` | Debe ser `true` para importar explícitamente el JSON cuando se usa `DATABASE_URL`; por defecto los datos locales no se envían a Neon. |
| `APP_URL` | URL del frontend usada en enlaces de recuperación. |
| `CORS_ORIGINS` | Orígenes frontend permitidos, separados por coma. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`, `SMTP_SECURE` | Entrega por correo de enlaces de recuperación. |
| `VITE_API_URL` | URL base de la API en el frontend; por defecto `/api`. |

No publiques `.env` ni datos clínicos. `.env` está excluido por `.gitignore`; rota cualquier secreto que haya sido expuesto fuera de un entorno seguro.

## Base de datos

Neon crea la base y proporciona `DATABASE_URL`; el backend crea/verifica las tablas dentro de esa base al iniciar. El esquema PostgreSQL de referencia está en [database/scripts/schema.sql](./database/scripts/schema.sql).

Si las tablas están vacías, el backend inicializa datos de demostración. El JSON local `backend/data/sonrisa.json` no se importa automáticamente a una base indicada mediante `DATABASE_URL`; para autorizar esa importación, establece `IMPORT_LEGACY_DATA=true` y verifica primero que el archivo no contenga datos personales que no quieras subir. El archivo está excluido de Git. En Docker, `DATA_FILE` apunta al volumen `/app/data/sonrisa.json`.

Cambiar la conexión de MySQL a Neon no copia registros que ya existan en una base MySQL. La importación opcional solo lee el JSON heredado; para datos que estén únicamente en MySQL hace falta una migración/exportación aparte.

## Docker Compose

Copia `.env.example` a `.env` si aún no existe y configura `DATABASE_URL` con una cadena PostgreSQL de Neon. Docker Compose ejecuta el backend en modo producción y requiere `DATABASE_URL`; las variables `DB_*` son una alternativa solo para desarrollo local fuera de Docker.

```powershell
docker compose up --build
```

Frontend: `http://localhost:8080`; API: `http://localhost:8080/api`; Swagger: `http://localhost:8080/docs`; Scalar: `http://localhost:8080/reference`. Nginx sirve el frontend y proxifica las solicitudes al backend. Los datos del backend persisten en el volumen `sonrisa-data`.

## Kubernetes

Los manifiestos están en `k8s/deployment.yaml`. Guarda `DATABASE_URL` y `JWT_SECRET` como Kubernetes Secrets. Antes de desplegar, actualiza imágenes, `APP_URL` y orígenes CORS para tu entorno. No guardes valores secretos en YAML.

## Despliegue gratuito en Vercel + Neon

El repositorio incluye configuración lista para desplegar **backend y frontend en Vercel** conectados a **PostgreSQL en Neon** creando dos proyectos en Vercel desde el mismo repositorio de GitHub:

1. **Backend en Vercel** (`Root Directory`: `backend`):
   - Usa `backend/vercel.json` y el entrypoint serverless `backend/api/index.js`.
   - Configura las variables de entorno en Vercel: `NODE_ENV=production`, `DATABASE_URL` (de Neon con `sslmode=require`), `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` (opcional), `APP_URL` (URL del frontend en Vercel) y `CORS_ORIGINS` (URL del frontend en Vercel).
   - La documentación queda publicada en `/docs` (Swagger UI), `/reference` (Scalar) y `/docs-json` (OpenAPI JSON).
2. **Frontend en Vercel** (`Root Directory`: `frontend`):
   - Usa `frontend/vercel.json`.
   - Configura la variable de entorno `VITE_API_URL` apuntando a `https://<tu-backend>.vercel.app/api`.

También puedes alojar el backend en Render como servicio Docker si prefieres un contenedor persistente. Cloudinary no es necesario porque la aplicación no carga imágenes de usuario. Brevo tampoco es obligatorio como proveedor: la recuperación de contraseña usa SMTP genérico, por lo que configura cualquier SMTP compatible solo si necesitas enviar correos en producción. La verificación CAPTCHA actual es aritmética; Cloudflare Turnstile y UptimeRobot son opcionales y no están integrados.

## API principal

Rutas bajo `/api`:

- `POST /auth/captcha`, `POST /auth/login`, `POST /auth/logout`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `GET /auth/me`.
- `GET/POST/PUT/DELETE /patients`, `/appointments`, `/doctors` y `/users` (usuarios: solo admin).
- `PATCH /appointments/:id/status`.
- `GET /reports/appointments.pdf`.
- `GET /access-logs` (solo admin).

Las rutas de datos requieren `Authorization: Bearer <token>`. Las eliminaciones son lógicas y no borran físicamente el registro.

## Funcionalidades

- Dashboard adaptable con estadísticas y agenda.
- CRUD de pacientes, citas, odontólogos y cuentas de usuario, con roles.
- Validaciones, búsquedas, filtros y eliminación lógica.
- Autenticación con contraseñas bcrypt, CAPTCHA aritmético y bloqueo tras intentos fallidos.
- Recuperación de contraseña mediante token de un solo uso y bitácora de accesos.
- Reporte PDF de citas y gráfico por estado.
- API documentada con Swagger.

> El CAPTCHA aritmético es didáctico. Antes de exponer la aplicación públicamente, configura HTTPS, secretos propios, almacenamiento y respaldos adecuados, controles de acceso y revisión de privacidad para datos clínicos.
