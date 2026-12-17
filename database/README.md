# Base de datos

La API usa Neon como base principal si `DATABASE_URL` está configurada y PostgreSQL local como respaldo mediante `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD` y `DB_NAME`.

## Esquema de referencia

`scripts/schema.sql` contiene el esquema PostgreSQL de referencia. Con `DB_SYNC=true` (predeterminado), el backend crea/verifica las tablas al iniciar.

## Conexión

Guarda en `.env` la cadena pooled de Neon con `sslmode=require`; no la incluyas en el frontend ni en Git. Configura los parámetros locales para el respaldo y `DB_SSL=true` solo si el PostgreSQL local requiere TLS. Para administrar el esquema fuera del arranque automático, establece `DB_SYNC=false`.

Si Neon no está disponible, la API cambia al pool local al iniciar o al detectar una caída de conexión, y reintenta una vez la operación interrumpida. El cambio no replica datos; la API permanece en local hasta reiniciarse. Si Neon aplicó una escritura pero se perdió la respuesta, las bases pueden divergir.

## Datos heredados

`backend/data/sonrisa.json` es un archivo local opcional de importación inicial, no el almacenamiento activo. Si las tablas están vacías, el backend intenta cargarlo; `DATA_FILE` permite indicar otra ruta. El archivo se mantiene fuera del control de versiones.
