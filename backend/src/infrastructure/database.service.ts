import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import { randomBytes, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { hash } from 'bcryptjs'
import { Pool, type PoolClient, type QueryResultRow } from 'pg'

type QueryParameter = string | number | boolean | Date | null

// Capa de infraestructura: modelos de persistencia, SQL, transacciones y migración de datos.
export interface UserRecord {
  id: string
  name: string
  email: string
  role: 'admin' | 'secretary'
  passwordHash: string
  status: 'active' | 'disabled'
  deleted: boolean
}

export interface PatientRecord {
  id: string
  name: string
  email: string
  phone: string
  birth: string
  notes: string
  deleted: boolean
}

export interface DoctorRecord {
  id: string
  name: string
  specialty: string
  email: string
  phone: string
  available: boolean
  deleted: boolean
}

export interface AppointmentRecord {
  id: string
  patientId: string
  doctorId: string
  date: string
  time: string
  treatment: string
  status: 'pendiente' | 'atendida' | 'cancelada'
  notes: string
  deleted: boolean
}

export interface AccessLogRecord {
  id: string
  userId: string
  username: string
  ip: string
  event: 'ingreso' | 'salida' | 'fallido'
  browser: string
  timestamp: string
}

interface LegacyDatabaseJson {
  users?: UserRecord[]
  patients?: PatientRecord[]
  doctors?: DoctorRecord[]
  appointments?: AppointmentRecord[]
  accessLogs?: AccessLogRecord[]
}

const mapUser = (row: QueryResultRow): UserRecord => ({
  id: String(row.id),
  name: String(row.nombre),
  email: String(row.correo),
  role: row.rol as UserRecord['role'],
  passwordHash: String(row.password_hash),
  status: row.estado as UserRecord['status'],
  deleted: Boolean(row.eliminado),
})

const mapPatient = (row: QueryResultRow): PatientRecord => ({
  id: String(row.id),
  name: String(row.nombre),
  email: String(row.correo),
  phone: String(row.telefono),
  birth: String(row.fecha_nacimiento || ''),
  notes: String(row.notas || ''),
  deleted: Boolean(row.eliminado),
})

const mapDoctor = (row: QueryResultRow): DoctorRecord => ({
  id: String(row.id),
  name: String(row.nombre),
  specialty: String(row.especialidad),
  email: String(row.correo),
  phone: String(row.telefono),
  available: Boolean(row.disponible),
  deleted: Boolean(row.eliminado),
})

const mapAppointment = (row: QueryResultRow): AppointmentRecord => ({
  id: String(row.id),
  patientId: String(row.paciente_id),
  doctorId: String(row.doctor_id),
  date: String(row.fecha),
  time: String(row.hora),
  treatment: String(row.tratamiento),
  status: row.estado as AppointmentRecord['status'],
  notes: String(row.notas || ''),
  deleted: Boolean(row.eliminado),
})

const mapAccessLog = (row: QueryResultRow): AccessLogRecord => ({
  id: String(row.id),
  userId: String(row.usuario_id || ''),
  username: String(row.usuario),
  ip: String(row.ip || ''),
  event: row.evento as AccessLogRecord['event'],
  browser: String(row.browser || 'Desconocido'),
  timestamp: String(row.fecha_hora),
})

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private pool!: Pool
  private readonly legacyFilePath = process.env.DATA_FILE || join(process.cwd(), 'data', 'sonrisa.json')

  async onModuleInit() {
    const connectionString = process.env.DATABASE_URL
    const connectionUrl = connectionString ? new URL(connectionString) : null
    if (connectionUrl && !['postgres:', 'postgresql:'].includes(connectionUrl.protocol)) {
      throw new Error('DATABASE_URL debe ser una URL de PostgreSQL.')
    }
    if (process.env.NODE_ENV === 'production' && !connectionString) {
      throw new Error('DATABASE_URL es obligatorio en producción.')
    }
    if (connectionUrl && process.env.NODE_ENV === 'production') {
      const sslMode = connectionUrl.searchParams.get('sslmode')
      if (!sslMode || !['require', 'verify-ca', 'verify-full'].includes(sslMode)) {
        throw new Error('DATABASE_URL debe requerir una conexión TLS con PostgreSQL.')
      }
    }
    const poolMax = process.env.VERCEL ? 5 : 10
    this.pool = new Pool(connectionString
      ? { connectionString, max: poolMax, enableChannelBinding: true }
      : {
          host: process.env.DB_HOST || '127.0.0.1',
          port: Number(process.env.DB_PORT || 5432),
          user: process.env.DB_USER || 'postgres',
          password: process.env.DB_PASSWORD ?? '',
          database: process.env.DB_NAME || 'clinica_dental',
          max: poolMax,
        })
    await this.pool.query('SELECT 1')

    await this.ensureSchema()
    await this.seedIfEmpty()
  }

  async onModuleDestroy() {
    if (this.pool) {
      await this.pool.end()
    }
  }

  private async ensureSchema() {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS usuarios (
        id CHAR(36) NOT NULL PRIMARY KEY,
        nombre VARCHAR(100) NOT NULL,
        correo VARCHAR(254) NOT NULL UNIQUE,
        rol VARCHAR(16) NOT NULL DEFAULT 'secretary' CHECK (rol IN ('admin', 'secretary')),
        password_hash VARCHAR(255) NOT NULL,
        estado VARCHAR(16) NOT NULL DEFAULT 'active' CHECK (estado IN ('active', 'disabled')),
        eliminado BOOLEAN NOT NULL DEFAULT FALSE,
        creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `)

    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS pacientes (
        id CHAR(36) NOT NULL PRIMARY KEY,
        nombre VARCHAR(100) NOT NULL,
        correo VARCHAR(254) NOT NULL,
        telefono VARCHAR(25) NOT NULL,
        fecha_nacimiento VARCHAR(20) NOT NULL DEFAULT '',
        notas TEXT NOT NULL,
        eliminado BOOLEAN NOT NULL DEFAULT FALSE,
        creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `)

    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS doctores (
        id CHAR(36) NOT NULL PRIMARY KEY,
        nombre VARCHAR(100) NOT NULL,
        especialidad VARCHAR(100) NOT NULL,
        correo VARCHAR(254) NOT NULL,
        telefono VARCHAR(25) NOT NULL,
        disponible BOOLEAN NOT NULL DEFAULT TRUE,
        eliminado BOOLEAN NOT NULL DEFAULT FALSE,
        creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `)

    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS citas (
        id CHAR(36) NOT NULL PRIMARY KEY,
        paciente_id CHAR(36) NOT NULL,
        doctor_id CHAR(36) NOT NULL,
        fecha VARCHAR(10) NOT NULL,
        hora VARCHAR(5) NOT NULL,
        tratamiento VARCHAR(120) NOT NULL,
        estado VARCHAR(16) NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'atendida', 'cancelada')),
        notas TEXT NOT NULL,
        eliminado BOOLEAN NOT NULL DEFAULT FALSE,
        creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_citas_paciente FOREIGN KEY (paciente_id) REFERENCES pacientes(id),
        CONSTRAINT fk_citas_doctor FOREIGN KEY (doctor_id) REFERENCES doctores(id)
      )
    `)
    await this.pool.query(`CREATE INDEX IF NOT EXISTS idx_citas_fecha_hora ON citas (fecha, hora)`)

    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS logs_acceso (
        id CHAR(36) NOT NULL PRIMARY KEY,
        usuario_id VARCHAR(36) NOT NULL DEFAULT '',
        usuario VARCHAR(254) NOT NULL,
        ip VARCHAR(64) NOT NULL DEFAULT '',
        evento VARCHAR(16) NOT NULL CHECK (evento IN ('ingreso', 'salida', 'fallido')),
        browser VARCHAR(512) NOT NULL DEFAULT 'Desconocido',
        fecha_hora VARCHAR(40) NOT NULL,
        creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `)
    await this.pool.query(`CREATE INDEX IF NOT EXISTS idx_logs_acceso_creado_en ON logs_acceso (creado_en)`)

    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS captcha_challenges (
        id CHAR(36) NOT NULL PRIMARY KEY,
        answer INT NOT NULL,
        expires_at BIGINT NOT NULL
      )
    `)

    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS login_attempts (
        email VARCHAR(254) NOT NULL PRIMARY KEY,
        count INT NOT NULL DEFAULT 0,
        locked_until BIGINT NOT NULL DEFAULT 0
      )
    `)

    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS reset_tokens (
        token_hash CHAR(64) NOT NULL PRIMARY KEY,
        user_id CHAR(36) NOT NULL,
        expires_at BIGINT NOT NULL,
        CONSTRAINT fk_reset_tokens_usuario FOREIGN KEY (user_id) REFERENCES usuarios(id)
      )
    `)
  }

  private async tableCount(table: string): Promise<number> {
    const rows = await this.queryRows(`SELECT COUNT(*) AS total FROM ${table}`)
    return Number(rows[0]?.total || 0)
  }

  private async queryRows<T extends QueryResultRow = QueryResultRow>(
    sql: string,
    values: QueryParameter[] = [],
    client?: PoolClient,
  ): Promise<T[]> {
    const result = await (client ?? this.pool).query<T>(sql, values)
    return result.rows
  }

  private async execute(
    sql: string,
    values: QueryParameter[] = [],
    client?: PoolClient,
  ): Promise<number> {
    const result = await (client ?? this.pool).query(sql, values)
    return result.rowCount ?? 0
  }

  private async readLegacyJson(): Promise<LegacyDatabaseJson | null> {
    try {
      return JSON.parse(await readFile(this.legacyFilePath, 'utf8')) as LegacyDatabaseJson
    } catch {
      return null
    }
  }

  private async seedIfEmpty() {
    const [userCount, doctorCount, patientCount, appointmentCount] = await Promise.all([
      this.tableCount('usuarios'),
      this.tableCount('doctores'),
      this.tableCount('pacientes'),
      this.tableCount('citas'),
    ])

    const allowLegacyImport = !process.env.DATABASE_URL || process.env.IMPORT_LEGACY_DATA === 'true'
    const legacy = allowLegacyImport
      && userCount === 0
      && doctorCount === 0
      && patientCount === 0
      && appointmentCount === 0
      ? await this.readLegacyJson()
      : null

    if (legacy) {
      await this.importLegacyData(legacy)
      return
    }

    if (userCount === 0) {
      const configuredPassword = process.env.ADMIN_PASSWORD?.trim()
      const password = configuredPassword || randomBytes(15).toString('base64url')
      const adminEmail = process.env.ADMIN_EMAIL || 'admin@sonrisa.com'
      const passwordHash = await hash(password, 12)
      await this.execute(
        `INSERT INTO usuarios (id, nombre, correo, rol, password_hash, estado, eliminado)
         VALUES ($1, $2, $3, 'admin', $4, 'active', FALSE)`,
        [randomUUID(), 'Administrador', adminEmail, passwordHash],
      )
      if (configuredPassword) {
        console.log(`Cuenta administradora inicial creada: ${adminEmail}`)
      } else {
        console.log(`Cuenta administradora inicial: ${adminEmail} / ${password}`)
      }
    }

    if (doctorCount === 0) {
      const sampleDoctors: Array<[string, string, string, string, boolean]> = [
        ['Dra. Lucía Morales', 'Odontología general', 'lucia@sonrisa.com', '+52 55 1111 2233', true],
        ['Dr. Andrés Vega', 'Ortodoncia', 'andres@sonrisa.com', '+52 55 2222 3344', true],
        ['Dra. Paula Ríos', 'Endodoncia', 'paula@sonrisa.com', '+52 55 3333 4455', false],
      ]
      for (const [name, specialty, email, phone, available] of sampleDoctors) {
        await this.execute(
          `INSERT INTO doctores (id, nombre, especialidad, correo, telefono, disponible, eliminado)
           VALUES ($1, $2, $3, $4, $5, $6, FALSE)`,
          [randomUUID(), name, specialty, email, phone, available],
        )
      }
    }

    if (patientCount === 0) {
      const samplePatients: Array<[string, string, string, string, string]> = [
        ['Sofía Ramírez', 'sofia.ramirez@email.com', '+52 55 1234 5678', '1992-04-18', 'Limpieza y revisión general'],
        ['Mateo Hernández', 'mateo.h@email.com', '+52 55 2345 6789', '1987-09-02', 'Seguimiento de ortodoncia'],
        ['Valentina Cruz', 'vale.cruz@email.com', '+52 55 3456 7890', '2000-12-11', 'Sensibilidad dental'],
        ['Diego Torres', 'd.torres@email.com', '+52 55 4567 8901', '1978-07-26', 'Tratamiento de conducto'],
        ['Camila Flores', 'camila.f@email.com', '+52 55 5678 9012', '1995-02-05', 'Consulta de rutina'],
      ]
      for (const [name, email, phone, birth, notes] of samplePatients) {
        await this.execute(
          `INSERT INTO pacientes (id, nombre, correo, telefono, fecha_nacimiento, notas, eliminado)
           VALUES ($1, $2, $3, $4, $5, $6, FALSE)`,
          [randomUUID(), name, email, phone, birth, notes],
        )
      }
    }

    if (appointmentCount === 0) {
      const patients = await this.listPatients()
      const doctors = await this.listDoctors()
      if (patients.length >= 5 && doctors.length >= 3) {
        const date = new Date().toISOString().slice(0, 10)
        const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)
        const sampleAppointments: Array<[string, string, string, string, string, AppointmentRecord['status'], string]> = [
          [patients[0].id, doctors[0].id, date, '09:00', 'Limpieza dental', 'atendida', 'Control semestral'],
          [patients[1].id, doctors[1].id, date, '10:30', 'Ajuste de ortodoncia', 'pendiente', ''],
          [patients[2].id, doctors[0].id, date, '12:00', 'Valoración', 'pendiente', ''],
          [patients[3].id, doctors[2].id, date, '13:30', 'Endodoncia', 'cancelada', 'Reagendar'],
          [patients[4].id, doctors[0].id, tomorrow, '09:30', 'Revisión general', 'pendiente', ''],
        ]
        for (const [patientId, doctorId, apptDate, time, treatment, status, notes] of sampleAppointments) {
          await this.execute(
            `INSERT INTO citas (id, paciente_id, doctor_id, fecha, hora, tratamiento, estado, notas, eliminado)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, FALSE)`,
            [randomUUID(), patientId, doctorId, apptDate, time, treatment, status, notes],
          )
        }
      }
    }
  }

  private async importLegacyData(legacy: LegacyDatabaseJson) {
    await this.withTransaction(async (conn) => {
      for (const user of legacy.users || []) {
        await this.execute(
          `INSERT INTO usuarios (id, nombre, correo, rol, password_hash, estado, eliminado)
           VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT DO NOTHING`,
          [user.id, user.name, user.email, user.role, user.passwordHash, user.status, user.deleted],
          conn,
        )
      }
      for (const doctor of legacy.doctors || []) {
        await this.execute(
          `INSERT INTO doctores (id, nombre, especialidad, correo, telefono, disponible, eliminado)
           VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT DO NOTHING`,
          [doctor.id, doctor.name, doctor.specialty, doctor.email, doctor.phone, doctor.available, doctor.deleted],
          conn,
        )
      }
      for (const patient of legacy.patients || []) {
        await this.execute(
          `INSERT INTO pacientes (id, nombre, correo, telefono, fecha_nacimiento, notas, eliminado)
           VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT DO NOTHING`,
          [patient.id, patient.name, patient.email, patient.phone, patient.birth || '', patient.notes || '', patient.deleted],
          conn,
        )
      }
      for (const appointment of legacy.appointments || []) {
        await this.execute(
          `INSERT INTO citas (id, paciente_id, doctor_id, fecha, hora, tratamiento, estado, notas, eliminado)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) ON CONFLICT DO NOTHING`,
          [
            appointment.id,
            appointment.patientId,
            appointment.doctorId,
            appointment.date,
            appointment.time,
            appointment.treatment,
            appointment.status,
            appointment.notes || '',
            appointment.deleted,
          ],
          conn,
        )
      }
      for (const log of legacy.accessLogs || []) {
        await this.execute(
          `INSERT INTO logs_acceso (id, usuario_id, usuario, ip, evento, browser, fecha_hora)
           VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT DO NOTHING`,
          [log.id, log.userId || '', log.username, log.ip || '', log.event, log.browser || 'Desconocido', log.timestamp],
          conn,
        )
      }
    })
  }

  private async withTransaction<T>(handler: (conn: PoolClient) => Promise<T>): Promise<T> {
    const conn = await this.pool.connect()
    try {
      await conn.query('BEGIN')
      const result = await handler(conn)
      await conn.query('COMMIT')
      return result
    } catch (error) {
      await conn.query('ROLLBACK')
      throw error
    } finally {
      conn.release()
    }
  }

  // --- Autenticación, CAPTCHA, bloqueo y recuperación ---

  async findActiveUserById(id: string): Promise<UserRecord | null> {
    const rows = await this.queryRows(
      `SELECT * FROM usuarios WHERE id = $1 AND eliminado = FALSE AND estado = 'active' LIMIT 1`,
      [id],
    )
    return rows[0] ? mapUser(rows[0]) : null
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    const rows = await this.queryRows(`SELECT * FROM usuarios WHERE id = $1 LIMIT 1`, [id])
    return rows[0] ? mapUser(rows[0]) : null
  }

  async findUserByEmail(email: string, includeDeleted = false): Promise<UserRecord | null> {
    const whereDeleted = includeDeleted ? '' : 'AND eliminado = FALSE'
    const rows = await this.queryRows(
      `SELECT * FROM usuarios WHERE LOWER(correo) = LOWER($1) ${whereDeleted} LIMIT 1`,
      [email],
    )
    return rows[0] ? mapUser(rows[0]) : null
  }

  async createCaptcha(id: string, answer: number, expiresAt: number): Promise<void> {
    await this.execute(`DELETE FROM captcha_challenges WHERE expires_at <= $1`, [Date.now()])
    await this.execute(
      `INSERT INTO captcha_challenges (id, answer, expires_at) VALUES ($1, $2, $3)`,
      [id, answer, expiresAt],
    )
  }

  async consumeCaptcha(id: string, answer: number, now: number): Promise<boolean> {
    return this.withTransaction(async (conn) => {
      const rows = await this.queryRows(
        `SELECT answer, expires_at FROM captcha_challenges WHERE id = $1 FOR UPDATE`,
        [id],
        conn,
      )
      await this.execute(`DELETE FROM captcha_challenges WHERE id = $1`, [id], conn)
      const row = rows[0]
      return Boolean(row && Number(row.expires_at) > now && Number(row.answer) === answer)
    })
  }

  async getLoginAttempt(email: string): Promise<{ count: number; lockedUntil: number } | null> {
    const rows = await this.queryRows(
      `SELECT count, locked_until FROM login_attempts WHERE email = $1 LIMIT 1`,
      [email],
    )
    if (!rows[0]) return null
    return { count: Number(rows[0].count), lockedUntil: Number(rows[0].locked_until) }
  }

  async clearLoginAttempt(email: string): Promise<void> {
    await this.execute(`DELETE FROM login_attempts WHERE email = $1`, [email])
  }

  async recordLoginFailure(
    email: string,
    ip: string,
    browser: string,
    timestamp: string,
    now: number,
  ): Promise<number> {
    return this.withTransaction(async (conn) => {
      await this.execute(
        `INSERT INTO login_attempts (email, count, locked_until) VALUES ($1, 0, 0)
         ON CONFLICT (email) DO NOTHING`,
        [email],
        conn,
      )
      const attemptRows = await this.queryRows(
        `SELECT count, locked_until FROM login_attempts WHERE email = $1 FOR UPDATE`,
        [email],
        conn,
      )
      const current = attemptRows[0]
      const previousLockedUntil = current ? Number(current.locked_until) : 0
      const previousCount = current ? Number(current.count) : 0
      const count = (previousLockedUntil && previousLockedUntil < now ? 0 : previousCount) + 1
      const lockedUntil = count >= 3 ? now + 15 * 60_000 : 0

      await this.execute(
        `INSERT INTO login_attempts (email, count, locked_until)
         VALUES ($1, $2, $3)
         ON CONFLICT (email) DO UPDATE SET count = EXCLUDED.count, locked_until = EXCLUDED.locked_until`,
        [email, count, lockedUntil],
        conn,
      )

      const userRows = await this.queryRows(
        `SELECT id FROM usuarios WHERE LOWER(correo) = LOWER($1) LIMIT 1`,
        [email],
        conn,
      )
      const userId = userRows[0] ? String(userRows[0].id) : ''

      await this.execute(
        `INSERT INTO logs_acceso (id, usuario_id, usuario, ip, evento, browser, fecha_hora)
         VALUES ($1, $2, $3, $4, 'fallido', $5, $6)`,
        [randomUUID(), userId, email, ip, browser.slice(0, 512), timestamp],
        conn,
      )

      return count
    })
  }

  async recordAccessLog(
    user: Pick<UserRecord, 'id' | 'email'>,
    ip: string,
    event: 'ingreso' | 'salida',
    browser: string,
    timestamp: string,
  ): Promise<void> {
    await this.execute(
      `INSERT INTO logs_acceso (id, usuario_id, usuario, ip, evento, browser, fecha_hora)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [randomUUID(), user.id, user.email, ip, event, browser.slice(0, 512), timestamp],
    )
  }

  async createResetToken(userId: string, tokenHash: string, expiresAt: number): Promise<void> {
    await this.withTransaction(async (conn) => {
      await this.execute(`DELETE FROM reset_tokens WHERE user_id = $1 OR expires_at <= $2`, [userId, Date.now()], conn)
      await this.execute(
        `INSERT INTO reset_tokens (token_hash, user_id, expires_at) VALUES ($1, $2, $3)`,
        [tokenHash, userId, expiresAt],
        conn,
      )
    })
  }

  async consumeResetTokenAndUpdatePassword(
    tokenHash: string,
    passwordHash: string,
    now: number,
  ): Promise<boolean> {
    return this.withTransaction(async (conn) => {
      const tokenRows = await this.queryRows(
        `SELECT user_id, expires_at FROM reset_tokens WHERE token_hash = $1 FOR UPDATE`,
        [tokenHash],
        conn,
      )
      const tokenRow = tokenRows[0]
      if (!tokenRow || Number(tokenRow.expires_at) <= now) return false

      const userId = String(tokenRow.user_id)
      const userRows = await this.queryRows(
        `SELECT id, correo FROM usuarios WHERE id = $1 LIMIT 1`,
        [userId],
        conn,
      )
      if (!userRows[0]) return false

      await this.execute(`UPDATE usuarios SET password_hash = $1 WHERE id = $2`, [passwordHash, userId], conn)
      await this.execute(`DELETE FROM reset_tokens WHERE user_id = $1`, [userId], conn)
      await this.execute(`DELETE FROM login_attempts WHERE email = $1`, [String(userRows[0].correo).toLowerCase()], conn)
      return true
    })
  }

  async listAccessLogs(): Promise<AccessLogRecord[]> {
    const rows = await this.queryRows(
      `SELECT * FROM logs_acceso ORDER BY creado_en DESC, fecha_hora DESC LIMIT 5000`,
    )
    return rows.map(mapAccessLog)
  }

  // --- Usuarios ---

  async listUsers(): Promise<UserRecord[]> {
    const rows = await this.queryRows(
      `SELECT * FROM usuarios WHERE eliminado = FALSE ORDER BY creado_en ASC`,
    )
    return rows.map(mapUser)
  }

  async userEmailExists(email: string, excludeId?: string): Promise<boolean> {
    const rows = excludeId
      ? await this.queryRows(
          `SELECT id FROM usuarios WHERE LOWER(correo) = LOWER($1) AND id <> $2 LIMIT 1`,
          [email, excludeId],
        )
      : await this.queryRows(
          `SELECT id FROM usuarios WHERE LOWER(correo) = LOWER($1) LIMIT 1`,
          [email],
        )
    return rows.length > 0
  }

  async createUser(user: UserRecord): Promise<UserRecord> {
    await this.execute(
      `INSERT INTO usuarios (id, nombre, correo, rol, password_hash, estado, eliminado)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [user.id, user.name, user.email, user.role, user.passwordHash, user.status, user.deleted],
    )
    return user
  }

  async updateUser(
    id: string,
    fields: { name: string; email: string; role: UserRecord['role']; passwordHash?: string },
  ): Promise<UserRecord | null> {
    if (fields.passwordHash) {
      await this.execute(
        `UPDATE usuarios SET nombre = $1, correo = $2, rol = $3, password_hash = $4 WHERE id = $5 AND eliminado = FALSE`,
        [fields.name, fields.email, fields.role, fields.passwordHash, id],
      )
    } else {
      await this.execute(
        `UPDATE usuarios SET nombre = $1, correo = $2, rol = $3 WHERE id = $4 AND eliminado = FALSE`,
        [fields.name, fields.email, fields.role, id],
      )
    }
    const rows = await this.queryRows(
      `SELECT * FROM usuarios WHERE id = $1 AND eliminado = FALSE LIMIT 1`,
      [id],
    )
    return rows[0] ? mapUser(rows[0]) : null
  }

  async countActiveAdmins(): Promise<number> {
    const rows = await this.queryRows(
      `SELECT COUNT(*) AS total FROM usuarios WHERE rol = 'admin' AND eliminado = FALSE AND estado = 'active'`,
    )
    return Number(rows[0]?.total || 0)
  }

  async softDeleteUser(id: string): Promise<boolean> {
    const affectedRows = await this.execute(
      `UPDATE usuarios SET eliminado = TRUE, estado = 'disabled' WHERE id = $1 AND eliminado = FALSE`,
      [id],
    )
    return affectedRows > 0
  }

  // --- Pacientes ---

  async listPatients(): Promise<PatientRecord[]> {
    const rows = await this.queryRows(
      `SELECT * FROM pacientes WHERE eliminado = FALSE ORDER BY creado_en ASC`,
    )
    return rows.map(mapPatient)
  }

  async findActivePatientById(id: string): Promise<PatientRecord | null> {
    const rows = await this.queryRows(
      `SELECT * FROM pacientes WHERE id = $1 AND eliminado = FALSE LIMIT 1`,
      [id],
    )
    return rows[0] ? mapPatient(rows[0]) : null
  }

  async patientEmailExists(email: string, excludeId?: string): Promise<boolean> {
    const rows = excludeId
      ? await this.queryRows(
          `SELECT id FROM pacientes WHERE LOWER(correo) = LOWER($1) AND eliminado = FALSE AND id <> $2 LIMIT 1`,
          [email, excludeId],
        )
      : await this.queryRows(
          `SELECT id FROM pacientes WHERE LOWER(correo) = LOWER($1) AND eliminado = FALSE LIMIT 1`,
          [email],
        )
    return rows.length > 0
  }

  async createPatient(patient: PatientRecord): Promise<PatientRecord> {
    await this.execute(
      `INSERT INTO pacientes (id, nombre, correo, telefono, fecha_nacimiento, notas, eliminado)
       VALUES ($1, $2, $3, $4, $5, $6, FALSE)`,
      [patient.id, patient.name, patient.email, patient.phone, patient.birth, patient.notes],
    )
    return patient
  }

  async updatePatient(
    id: string,
    fields: Omit<PatientRecord, 'id' | 'deleted'>,
  ): Promise<PatientRecord | null> {
    await this.execute(
      `UPDATE pacientes SET nombre = $1, correo = $2, telefono = $3, fecha_nacimiento = $4, notas = $5 WHERE id = $6 AND eliminado = FALSE`,
      [fields.name, fields.email, fields.phone, fields.birth, fields.notes, id],
    )
    return this.findActivePatientById(id)
  }

  async softDeletePatient(id: string): Promise<boolean> {
    const affectedRows = await this.execute(
      `UPDATE pacientes SET eliminado = TRUE WHERE id = $1 AND eliminado = FALSE`,
      [id],
    )
    return affectedRows > 0
  }

  // --- Doctores ---

  async listDoctors(): Promise<DoctorRecord[]> {
    const rows = await this.queryRows(
      `SELECT * FROM doctores WHERE eliminado = FALSE ORDER BY creado_en ASC`,
    )
    return rows.map(mapDoctor)
  }

  async findActiveDoctorById(id: string): Promise<DoctorRecord | null> {
    const rows = await this.queryRows(
      `SELECT * FROM doctores WHERE id = $1 AND eliminado = FALSE LIMIT 1`,
      [id],
    )
    return rows[0] ? mapDoctor(rows[0]) : null
  }

  async createDoctor(doctor: DoctorRecord): Promise<DoctorRecord> {
    await this.execute(
      `INSERT INTO doctores (id, nombre, especialidad, correo, telefono, disponible, eliminado)
       VALUES ($1, $2, $3, $4, $5, $6, FALSE)`,
      [doctor.id, doctor.name, doctor.specialty, doctor.email, doctor.phone, doctor.available],
    )
    return doctor
  }

  async updateDoctor(
    id: string,
    fields: Omit<DoctorRecord, 'id' | 'deleted' | 'available'> & { available?: boolean },
  ): Promise<DoctorRecord | null> {
    const existing = await this.findActiveDoctorById(id)
    if (!existing) return null
    const nextAvailable = fields.available ?? existing.available
    await this.execute(
      `UPDATE doctores SET nombre = $1, especialidad = $2, correo = $3, telefono = $4, disponible = $5 WHERE id = $6 AND eliminado = FALSE`,
      [fields.name, fields.specialty, fields.email, fields.phone, nextAvailable, id],
    )
    return this.findActiveDoctorById(id)
  }

  async softDeleteDoctor(id: string): Promise<boolean> {
    const affectedRows = await this.execute(
      `UPDATE doctores SET eliminado = TRUE WHERE id = $1 AND eliminado = FALSE`,
      [id],
    )
    return affectedRows > 0
  }

  // --- Citas ---

  async listAppointments(): Promise<AppointmentRecord[]> {
    const rows = await this.queryRows(
      `SELECT * FROM citas WHERE eliminado = FALSE ORDER BY fecha ASC, hora ASC`,
    )
    return rows.map(mapAppointment)
  }

  async findActiveAppointmentById(id: string): Promise<AppointmentRecord | null> {
    const rows = await this.queryRows(
      `SELECT * FROM citas WHERE id = $1 AND eliminado = FALSE LIMIT 1`,
      [id],
    )
    return rows[0] ? mapAppointment(rows[0]) : null
  }

  async createAppointment(appointment: AppointmentRecord): Promise<AppointmentRecord> {
    await this.execute(
      `INSERT INTO citas (id, paciente_id, doctor_id, fecha, hora, tratamiento, estado, notas, eliminado)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, FALSE)`,
      [
        appointment.id,
        appointment.patientId,
        appointment.doctorId,
        appointment.date,
        appointment.time,
        appointment.treatment,
        appointment.status,
        appointment.notes,
      ],
    )
    return appointment
  }

  async updateAppointment(
    id: string,
    fields: Omit<AppointmentRecord, 'id' | 'deleted' | 'status'> & { status?: AppointmentRecord['status'] },
  ): Promise<AppointmentRecord | null> {
    const existing = await this.findActiveAppointmentById(id)
    if (!existing) return null
    const nextStatus = fields.status || existing.status
    await this.execute(
      `UPDATE citas
       SET paciente_id = $1, doctor_id = $2, fecha = $3, hora = $4, tratamiento = $5, estado = $6, notas = $7
       WHERE id = $8 AND eliminado = FALSE`,
      [fields.patientId, fields.doctorId, fields.date, fields.time, fields.treatment, nextStatus, fields.notes, id],
    )
    return this.findActiveAppointmentById(id)
  }

  async updateAppointmentStatus(id: string, status: AppointmentRecord['status']): Promise<AppointmentRecord | null> {
    await this.execute(
      `UPDATE citas SET estado = $1 WHERE id = $2 AND eliminado = FALSE`,
      [status, id],
    )
    return this.findActiveAppointmentById(id)
  }

  async softDeleteAppointment(id: string): Promise<boolean> {
    const affectedRows = await this.execute(
      `UPDATE citas SET eliminado = TRUE WHERE id = $1 AND eliminado = FALSE`,
      [id],
    )
    return affectedRows > 0
  }

  async getAppointmentsReportRows(): Promise<
    Array<{
      date: string
      time: string
      patientName: string
      doctorName: string
      treatment: string
      status: string
    }>
  > {
    const rows = await this.queryRows(`
      SELECT c.fecha, c.hora, p.nombre AS paciente_nombre, d.nombre AS doctor_nombre, c.tratamiento, c.estado
      FROM citas c
      LEFT JOIN pacientes p ON p.id = c.paciente_id
      LEFT JOIN doctores d ON d.id = c.doctor_id
      WHERE c.eliminado = FALSE
      ORDER BY c.fecha ASC, c.hora ASC
    `)
    return rows.map((row) => ({
      date: String(row.fecha),
      time: String(row.hora),
      patientName: row.paciente_nombre ? String(row.paciente_nombre) : 'Paciente',
      doctorName: row.doctor_nombre ? String(row.doctor_nombre) : 'Doctor',
      treatment: String(row.tratamiento),
      status: String(row.estado),
    }))
  }
}
