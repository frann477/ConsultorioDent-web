# Sonrisa · Clínica dental

Sistema para administrar pacientes, odontólogos, citas y cuentas de acceso. La interfaz React consume una API NestJS conectada a Neon con PostgreSQL local como respaldo.

## Tecnologías

- Frontend: React 19, Vite 8 y Oxlint.
- Backend: NestJS 11, TypeScript, JWT, Swagger y `pg` (node-postgres).
- Base de datos: Neon (PostgreSQL) con respaldo local configurable.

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
  vercel.json
  .env.example
  package.json
  vite.config.js
backend/
  src/
    config/        Variables de entorno
    infrastructure/ Persistencia PostgreSQL
    modules/       Módulos NestJS por función clínica
    presentation/  DTOs compartidos para validar peticiones
    security/      Guards JWT y roles
  data/            Datos JSON heredados locales (ignorado por Git)
  package.json
database/
  scripts/schema.sql
  README.md
docs/
  architecture.md
.env.example       Plantilla de configuración local
README.md
```

Consulta [docs/architecture.md](./docs/architecture.md) para el flujo entre capas y [database/README.md](./database/README.md) para el esquema y la persistencia.

## Requisitos

- Node.js 20.19 o posterior y npm.
- Una base PostgreSQL disponible en Neon y una instancia local para el respaldo.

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

Frontend: `http://localhost:5173`. API: `http://localhost:3000/api`; Swagger: `http://localhost:3000/docs`; Scalar: `http://localhost:3000/reference`; esquema OpenAPI JSON: `http://localhost:3000/docs-json`. En desarrollo, Vite reenvía esas rutas al backend.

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
| `DATABASE_URL` | Conexión principal a Neon; usa la cadena pooled con `sslmode=require`. Si está vacía, se usa PostgreSQL local directamente. |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | Conexión PostgreSQL local para uso directo o como respaldo de Neon. |
| `DB_SSL` | `true` si el PostgreSQL local requiere TLS; por defecto `false`. |
| `DB_SYNC` | `true` para crear/verificar tablas al iniciar; usa `false` si administras el esquema manualmente. |
| `FRONTEND_PORT`, `LOCAL_DB_PORT` | Puertos publicados por Docker Compose; por defecto `8080` y `5433`. |
| `ADMIN_EMAIL` | Correo para la cuenta administradora inicial. |
| `ADMIN_PASSWORD` | Contraseña inicial opcional para el administrador; si se omite se genera una aleatoria en el log. |
| `DATA_FILE` | Ruta opcional del JSON heredado para importación inicial. |
| `APP_URL` | URL del frontend usada en enlaces de recuperación. |
| `CORS_ORIGINS` | Orígenes frontend exactos permitidos, separados por coma y sin rutas; no admite `*`. |
| `BREVO_API_KEY`, `BREVO_FROM_MAIL`, `BREVO_FROM_NAME` | API transaccional de Brevo; requiere una clave API y un remitente verificado. |
| `VITE_API_URL` | URL base de la API en el frontend; por defecto `/api`. |

No publiques `.env` ni datos clínicos. `.env` está excluido por `.gitignore`; rota cualquier secreto que haya sido expuesto fuera de un entorno seguro.

## Base de datos

Con `DATABASE_URL` configurada, Neon es la base principal. Si Neon no responde al iniciar, o pierde la conexión mientras corre la API, el backend cambia a PostgreSQL local. Si la URL está vacía, usa la base local directamente. Los errores de credenciales, permisos o esquema no activan el respaldo: se muestran para corregir la configuración.

El backend crea/verifica las tablas al iniciar si `DB_SYNC=true`. Al activar el respaldo, prepara también el esquema y los datos iniciales en PostgreSQL local. Si ambas bases están vacías, la importación del JSON heredado en `backend/data/sonrisa.json` puede ejecutarse; el archivo se excluye de Git.

El respaldo no replica ni sincroniza datos entre Neon y PostgreSQL local. Si una conexión se corta durante una operación, la API cambia a local y la reintenta una vez; si Neon alcanzó a aplicar una escritura antes de perder la respuesta, ambas bases podrían quedar con cambios distintos. La API permanece en local hasta reiniciarse; al arrancar de nuevo, vuelve a elegir Neon si está disponible. Por eso, los cambios hechos en local durante una caída no aparecerán automáticamente en Neon.

## Funcionalidades

- Inicio con resumen y agenda del día.
- Gestión de pacientes, odontólogos y citas; búsquedas, filtros y estado de las citas.
- Cuentas de administrador y recepción, con permisos por rol.
- Inicio de sesión con contraseñas cifradas, CAPTCHA aritmético y bloqueo temporal por intentos fallidos.
- Recuperación de contraseña por correo mediante Brevo; los enlaces son de un solo uso y vencen en 15 minutos.
- Bitácora de accesos para administradores y reporte PDF de citas.

La API ofrece documentación Swagger y Scalar. Para ejecutar la aplicación con Docker, configura `DB_PASSWORD` y `JWT_SECRET` en `.env`; añade `DATABASE_URL` si quieres usar Neon como base principal. Luego ejecuta:

```powershell
docker compose up --build
```

La aplicación quedará disponible en `http://localhost:8080`; Scalar en `http://localhost:8080/reference`. El servicio `db` proporciona PostgreSQL local para el respaldo y conserva sus datos en un volumen Docker (puerto local `5433`, configurable con `LOCAL_DB_PORT`). Scalar carga su interfaz desde el CDN predeterminado, por lo que el navegador necesita acceso a Internet para mostrarla.

### Render con Docker

Para desplegar solo la API desde este monorepo, configura el servicio Docker de Render así:

- **Root Directory:** `backend`
- **Dockerfile Path:** `Dockerfile`
- **Docker Context Directory:** `.`

El contexto debe ser `backend/`, porque las instrucciones `COPY package*.json`, `COPY src` y `COPY tsconfig*.json` usan rutas relativas a esa carpeta. Si dejas Root Directory vacío, usa **Dockerfile Path** `backend/Dockerfile` y **Docker Context Directory** `backend`.

### Frontend en Vercel

Importa el repositorio en Vercel y configura **Root Directory** como `frontend`, **Framework Preset** como Vite, **Build Command** como `npm run build` y **Output Directory** como `dist`. `frontend/vercel.json` hace que las rutas de la SPA carguen `index.html`.

En las variables de entorno de Vercel define `VITE_API_URL` con la URL de la API de Render, incluyendo `/api` (consulta el valor de ejemplo en `frontend/.env.example`). Después del primer despliegue, copia el dominio público asignado por Vercel y configúralo en el servicio de Render como `CORS_ORIGINS` y `APP_URL`, sin barra final. Vuelve a desplegar el backend para aplicar esos cambios.

El backend permite `localhost:5173` y `localhost:8080` en desarrollo, y los dominios Preview HTTPS del proyecto Vercel `consultorio-dent` bajo el equipo `francis-f70a`. Configura el dominio estable de producción explícitamente en `CORS_ORIGINS` de Render; no uses comodines.

#### Instalar en celular

La aplicación ofrece un manifiesto y un service worker, por lo que puede instalarse desde un navegador compatible una vez publicada bajo HTTPS. En Android, abre el sitio en Chrome y elige **Instalar aplicación** o **Añadir a pantalla de inicio**. En iPhone/iPad, abre el sitio en Safari, pulsa **Compartir** y elige **Añadir a pantalla de inicio**.

El diseño adapta la navegación y los formularios a pantallas pequeñas; las tablas anchas se pueden desplazar horizontalmente. El service worker solo almacena recursos estáticos con hash e iconos. No guarda páginas HTML, respuestas de la API, tokens ni datos clínicos. La aplicación necesita conexión para consultar y modificar información clínica; no ofrece operaciones clínicas offline.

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
