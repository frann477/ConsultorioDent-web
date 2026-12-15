-- Ejecutar dentro de la base PostgreSQL creada en Neon.
CREATE TABLE IF NOT EXISTS usuarios (
  id CHAR(36) PRIMARY KEY,
  nombre VARCHAR(100) NOT NULL,
  correo VARCHAR(254) NOT NULL UNIQUE,
  rol VARCHAR(16) NOT NULL DEFAULT 'secretary' CHECK (rol IN ('admin', 'secretary')),
  password_hash VARCHAR(255) NOT NULL,
  estado VARCHAR(16) NOT NULL DEFAULT 'active' CHECK (estado IN ('active', 'disabled')),
  eliminado BOOLEAN NOT NULL DEFAULT FALSE,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS pacientes (
  id CHAR(36) PRIMARY KEY,
  nombre VARCHAR(100) NOT NULL,
  correo VARCHAR(254) NOT NULL,
  telefono VARCHAR(25) NOT NULL,
  fecha_nacimiento VARCHAR(20) NOT NULL DEFAULT '',
  notas TEXT NOT NULL,
  eliminado BOOLEAN NOT NULL DEFAULT FALSE,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS doctores (
  id CHAR(36) PRIMARY KEY,
  nombre VARCHAR(100) NOT NULL,
  especialidad VARCHAR(100) NOT NULL,
  correo VARCHAR(254) NOT NULL,
  telefono VARCHAR(25) NOT NULL,
  disponible BOOLEAN NOT NULL DEFAULT TRUE,
  eliminado BOOLEAN NOT NULL DEFAULT FALSE,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS citas (
  id CHAR(36) PRIMARY KEY,
  paciente_id CHAR(36) NOT NULL REFERENCES pacientes(id),
  doctor_id CHAR(36) NOT NULL REFERENCES doctores(id),
  fecha VARCHAR(10) NOT NULL,
  hora VARCHAR(5) NOT NULL,
  tratamiento VARCHAR(120) NOT NULL,
  estado VARCHAR(16) NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'atendida', 'cancelada')),
  notas TEXT NOT NULL,
  eliminado BOOLEAN NOT NULL DEFAULT FALSE,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_citas_fecha_hora ON citas (fecha, hora);

CREATE TABLE IF NOT EXISTS logs_acceso (
  id CHAR(36) PRIMARY KEY,
  usuario_id VARCHAR(36) NOT NULL DEFAULT '',
  usuario VARCHAR(254) NOT NULL,
  ip VARCHAR(64) NOT NULL DEFAULT '',
  evento VARCHAR(16) NOT NULL CHECK (evento IN ('ingreso', 'salida', 'fallido')),
  browser VARCHAR(512) NOT NULL DEFAULT 'Desconocido',
  fecha_hora VARCHAR(40) NOT NULL,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_logs_acceso_creado_en ON logs_acceso (creado_en);

CREATE TABLE IF NOT EXISTS captcha_challenges (
  id CHAR(36) PRIMARY KEY,
  answer INT NOT NULL,
  expires_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS login_attempts (
  email VARCHAR(254) PRIMARY KEY,
  count INT NOT NULL DEFAULT 0,
  locked_until BIGINT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS reset_tokens (
  token_hash CHAR(64) PRIMARY KEY,
  user_id CHAR(36) NOT NULL REFERENCES usuarios(id),
  expires_at BIGINT NOT NULL
);
