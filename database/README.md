# Base de datos

La aplicación utiliza PostgreSQL. En producción, Neon provisiona la base y entrega su cadena `DATABASE_URL`; el backend garantiza las tablas al iniciar mediante `backend/src/infrastructure/database.service.ts`.

## Esquema de referencia

`scripts/schema.sql` contiene el esquema relacional PostgreSQL para inspección o ejecución manual en la base de Neon. La ejecución normal de la aplicación crea/verifica las tablas automáticamente.

## Conexión

Configura `DATABASE_URL` en el `.env` de la raíz o como variable secreta en el proveedor de despliegue. Usa la cadena generada por Neon y mantenla privada. Para PostgreSQL local, puedes dejar `DATABASE_URL` vacío y configurar `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD` y `DB_NAME`.

## Datos heredados

`backend/data/sonrisa.json` es un archivo local opcional de importación inicial, no el almacenamiento activo. Cuando se usa `DATABASE_URL`, la importación requiere `IMPORT_LEGACY_DATA=true` para evitar enviar datos locales a la nube accidentalmente. `DATA_FILE` permite indicar otra ruta. El archivo se mantiene fuera del control de versiones.
