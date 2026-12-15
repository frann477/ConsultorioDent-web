import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  NotFoundException,
  Param,
  Patch,
  Post,
  Put,
  Req,
  Res,
  ServiceUnavailableException,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import { ApiBearerAuth, ApiOperation, ApiParam, ApiProduces, ApiProperty, ApiPropertyOptional, ApiResponse, ApiTags } from '@nestjs/swagger'
import { IsBoolean, IsDateString, IsEmail, IsIn, IsInt, IsOptional, IsString, Matches, MaxLength, Min, MinLength } from 'class-validator'
import { compare, hash } from 'bcryptjs'
import { randomBytes, randomUUID, createHash } from 'node:crypto'
import { createTransport } from 'nodemailer'
import PDFDocument from 'pdfkit'
import type { Request, Response } from 'express'
import { AuthenticatedRequest, CurrentUser, JwtAuthGuard, Roles, RolesGuard } from '../security/auth'
import { AppointmentRecord, DatabaseService, DoctorRecord, PatientRecord, UserRecord } from '../infrastructure/database.service'

const passwordStrength = (password: string) => {
  let score = 0
  if (password.length >= 8) score++
  if (/[A-Z]/.test(password)) score++
  if (/[0-9]/.test(password)) score++
  if (/[^A-Za-z0-9]/.test(password)) score++
  return score >= 2
}

class LoginDto {
  @ApiProperty({ example: 'admin@sonrisa.com' }) @IsEmail() email!: string
  @ApiProperty({ minLength: 1, maxLength: 128 }) @IsString() @MinLength(1) @MaxLength(128) password!: string
  @ApiProperty({ format: 'uuid' }) @IsString() captchaId!: string
  @ApiProperty({ minimum: 0 }) @IsInt() @Min(0) captchaAnswer!: number
}

class EmailDto {
  @ApiProperty({ example: 'admin@sonrisa.com' }) @IsEmail() email!: string
}

class ResetPasswordDto {
  @ApiProperty({ description: 'Token de recuperación enviado por correo' }) @IsString() token!: string
  @ApiProperty({ minLength: 8, maxLength: 128 }) @IsString() @MinLength(8) @MaxLength(128) password!: string
}

class UserDto {
  @ApiProperty({ minLength: 2, maxLength: 100 }) @IsString() @MinLength(2) @MaxLength(100) @Matches(/\S/) name!: string
  @ApiProperty({ format: 'email' }) @IsEmail() email!: string
  @ApiProperty({ enum: ['admin', 'secretary'] }) @IsString() @IsIn(['admin', 'secretary']) role!: 'admin' | 'secretary'
  @ApiPropertyOptional({ minLength: 8, maxLength: 128 }) @IsOptional() @IsString() @MinLength(8) @MaxLength(128) password?: string
}

class PatientDto {
  @ApiProperty({ minLength: 2, maxLength: 100 }) @IsString() @MinLength(2) @MaxLength(100) @Matches(/\S/) name!: string
  @ApiProperty({ format: 'email' }) @IsEmail() email!: string
  @ApiProperty({ pattern: '^(?=.*\\d)[+\\d\\s()-]{7,25}$' }) @IsString() @Matches(/^(?=.*\d)[+\d\s()-]{7,25}$/) phone!: string
  @ApiPropertyOptional({ format: 'date' }) @IsOptional() @IsDateString() birth?: string
  @ApiPropertyOptional({ maxLength: 1000 }) @IsOptional() @IsString() @MaxLength(1000) notes?: string
}

class DoctorDto {
  @ApiProperty({ minLength: 2, maxLength: 100 }) @IsString() @MinLength(2) @MaxLength(100) @Matches(/\S/) name!: string
  @ApiProperty({ minLength: 2, maxLength: 100 }) @IsString() @MinLength(2) @MaxLength(100) @Matches(/\S/) specialty!: string
  @ApiProperty({ format: 'email' }) @IsEmail() email!: string
  @ApiProperty({ pattern: '^(?=.*\\d)[+\\d\\s()-]{7,25}$' }) @IsString() @Matches(/^(?=.*\d)[+\d\s()-]{7,25}$/) phone!: string
  @ApiPropertyOptional() @IsOptional() @IsBoolean() available?: boolean
}

class AppointmentDto {
  @ApiProperty({ format: 'uuid' }) @IsString() patientId!: string
  @ApiProperty({ format: 'uuid' }) @IsString() doctorId!: string
  @ApiProperty({ format: 'date' }) @IsDateString() date!: string
  @ApiProperty({ example: '09:30' }) @IsString() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) time!: string
  @ApiProperty({ minLength: 2, maxLength: 120 }) @IsString() @MinLength(2) @MaxLength(120) @Matches(/\S/) treatment!: string
  @ApiPropertyOptional({ enum: ['pendiente', 'atendida', 'cancelada'] }) @IsOptional() @IsString() @IsIn(['pendiente', 'atendida', 'cancelada']) status?: AppointmentRecord['status']
  @ApiPropertyOptional({ maxLength: 1000 }) @IsOptional() @IsString() @MaxLength(1000) notes?: string
}

class AppointmentStatusDto {
  @ApiProperty({ enum: ['pendiente', 'atendida', 'cancelada'] }) @IsString() @IsIn(['pendiente', 'atendida', 'cancelada']) status!: AppointmentRecord['status']
}

const safeUser = ({ passwordHash: _passwordHash, ...user }: UserRecord) => user

// Capa de presentación HTTP para autenticación, CAPTCHA y recuperación de contraseña.
@ApiTags('Autenticación')
@Controller('auth')
export class AuthController {
  constructor(private readonly database: DatabaseService, private readonly jwt: JwtService) {}

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Valida la sesión actual' })
  async me(@CurrentUser() user: AuthenticatedRequest['user']) {
    const account = await this.database.findActiveUserById(user.sub)
    if (!account) throw new UnauthorizedException('La cuenta ya no está activa.')
    return safeUser(account)
  }

  @Post('captcha')
  @HttpCode(200)
  @ApiOperation({ summary: 'Crea un reto CAPTCHA de suma con vencimiento' })
  async captcha() {
    const left = Math.floor(Math.random() * 8) + 2
    const right = Math.floor(Math.random() * 8) + 1
    const id = randomUUID()
    await this.database.createCaptcha(id, left + right, Date.now() + 5 * 60_000)
    return { id, question: `¿Cuánto es ${left} + ${right}?` }
  }

  @Post('login')
  @HttpCode(200)
  @ApiOperation({ summary: 'Inicia sesión con CAPTCHA; bloquea la cuenta tras 3 intentos' })
  @ApiResponse({ status: 200, description: 'Autenticación exitosa con token JWT y datos del usuario.' })
  @ApiResponse({ status: 401, description: 'Correo, contraseña o CAPTCHA incorrectos.' })
  @ApiResponse({ status: 429, description: 'Cuenta bloqueada temporalmente por intentos fallidos.' })
  async login(@Body() body: LoginDto, @Req() request: Request) {
    const email = body.email.trim().toLowerCase()
    const now = Date.now()
    const lock = await this.database.getLoginAttempt(email)
    if (lock?.lockedUntil && lock.lockedUntil > now) {
      throw new HttpException(
        `Cuenta bloqueada. Intenta de nuevo en ${Math.ceil((lock.lockedUntil - now) / 60_000)} minuto(s).`,
        HttpStatus.TOO_MANY_REQUESTS,
      )
    }

    const captchaValid = await this.database.consumeCaptcha(body.captchaId, body.captchaAnswer, now)
    const candidate = await this.database.findUserByEmail(email)
    const user = candidate && candidate.status === 'active' ? candidate : null
    const passwordValid = user ? await compare(body.password, user.passwordHash) : false
    if (!captchaValid || !user || !passwordValid) {
      const attempts = await this.database.recordLoginFailure(
        email,
        request.ip || '',
        request.get('user-agent') || 'Desconocido',
        new Date().toISOString(),
        now,
      )
      if (attempts >= 3) {
        throw new HttpException('Cuenta bloqueada durante 15 minutos por intentos fallidos.', HttpStatus.TOO_MANY_REQUESTS)
      }
      throw new UnauthorizedException('Correo, contraseña o CAPTCHA incorrectos.')
    }

    await this.database.clearLoginAttempt(email)
    await this.database.recordAccessLog(
      user,
      request.ip || '',
      'ingreso',
      request.get('user-agent') || 'Desconocido',
      new Date().toISOString(),
    )
    const accessToken = await this.jwt.signAsync({ sub: user.id, email: user.email, role: user.role, name: user.name })
    return { accessToken, user: safeUser(user) }
  }

  @Post('logout')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Registra salida de la sesión' })
  async logout(@CurrentUser() user: AuthenticatedRequest['user'], @Req() request: Request) {
    const account = await this.database.findUserById(user.sub)
    if (account) {
      await this.database.recordAccessLog(
        account,
        request.ip || '',
        'salida',
        request.get('user-agent') || 'Desconocido',
        new Date().toISOString(),
      )
    }
    return { message: 'Sesión cerrada.' }
  }

  @Post('forgot-password')
  @HttpCode(200)
  @ApiOperation({ summary: 'Envía enlace de recuperación con token de un solo uso (15 min)' })
  async forgotPassword(@Body() body: EmailDto) {
    const user = await this.database.findUserByEmail(body.email.trim())
    if (user) {
      const token = randomBytes(32).toString('hex')
      const tokenHash = createHash('sha256').update(token).digest('hex')
      await this.database.createResetToken(user.id, tokenHash, Date.now() + 15 * 60_000)
      const resetUrl = `${process.env.APP_URL || 'http://localhost:5173'}/?reset=${encodeURIComponent(token)}`
      if (process.env.SMTP_HOST) {
        const transporter = createTransport({
          host: process.env.SMTP_HOST,
          port: Number(process.env.SMTP_PORT || 587),
          secure: process.env.SMTP_SECURE === 'true',
          auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } : undefined,
        })
        await transporter.sendMail({
          from: process.env.SMTP_FROM || process.env.SMTP_USER,
          to: user.email,
          subject: 'Recuperación de acceso a Sonrisa',
          text: `Restablece tu contraseña en 15 minutos: ${resetUrl}`,
        })
      } else if (process.env.NODE_ENV === 'production') {
        throw new ServiceUnavailableException('Configura SMTP_HOST para enviar correos de recuperación en producción.')
      } else {
        console.info(`Enlace de recuperación de ${user.email}: ${resetUrl}`)
      }
    }
    return { message: 'Si el correo está registrado, recibirás instrucciones para recuperar tu contraseña.' }
  }

  @Post('reset-password')
  @HttpCode(200)
  @ApiOperation({ summary: 'Restablece la contraseña usando un token único de recuperación' })
  async resetPassword(@Body() body: ResetPasswordDto) {
    if (!passwordStrength(body.password)) {
      throw new BadRequestException('La contraseña debe tener al menos 8 caracteres y cumplir dos criterios de seguridad.')
    }
    const tokenHash = createHash('sha256').update(body.token).digest('hex')
    const passwordHash = await hash(body.password, 12)
    const updated = await this.database.consumeResetTokenAndUpdatePassword(tokenHash, passwordHash, Date.now())
    if (!updated) throw new BadRequestException('El enlace no es válido o ya venció.')
    return { message: 'Contraseña actualizada. Ya puedes iniciar sesión.' }
  }
}

// Administración de cuentas y permisos de usuario (solo admin).
@ApiTags('Usuarios')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
@Controller('users')
export class UsersController {
  constructor(private readonly database: DatabaseService) {}

  @Get()
  @ApiOperation({ summary: 'Lista los usuarios activos' })
  async list() {
    const users = await this.database.listUsers()
    return users.map(safeUser)
  }

  @Post()
  @ApiOperation({ summary: 'Crea un nuevo usuario con contraseña encriptada' })
  async create(@Body() body: UserDto) {
    if (!body.password || !passwordStrength(body.password)) {
      throw new BadRequestException('La contraseña debe ser intermedia o fuerte.')
    }
    if (await this.database.userEmailExists(body.email)) {
      throw new ConflictException('El correo ya está registrado.')
    }
    const user: UserRecord = {
      id: randomUUID(),
      name: body.name.trim(),
      email: body.email.trim().toLowerCase(),
      role: body.role,
      passwordHash: await hash(body.password, 12),
      status: 'active',
      deleted: false,
    }
    await this.database.createUser(user)
    return safeUser(user)
  }

  @Put(':id')
  @ApiOperation({ summary: 'Actualiza los datos o rol de un usuario' })
  @ApiParam({ name: 'id', description: 'ID UUID del usuario' })
  async update(@Param('id') id: string, @Body() body: UserDto, @CurrentUser() actor: AuthenticatedRequest['user']) {
    const existing = await this.database.findActiveUserById(id)
    if (!existing) throw new NotFoundException('Usuario no encontrado.')
    if (await this.database.userEmailExists(body.email, id)) {
      throw new ConflictException('El correo ya está registrado.')
    }
    if (id === actor.sub && body.role !== 'admin') {
      throw new BadRequestException('No puedes quitarte el permiso de administrador.')
    }
    let passwordHash: string | undefined
    if (body.password) {
      if (!passwordStrength(body.password)) {
        throw new BadRequestException('La contraseña debe ser intermedia o fuerte.')
      }
      passwordHash = await hash(body.password, 12)
    }
    const updated = await this.database.updateUser(id, {
      name: body.name.trim(),
      email: body.email.trim().toLowerCase(),
      role: body.role,
      passwordHash,
    })
    if (!updated) throw new NotFoundException('Usuario no encontrado.')
    return safeUser(updated)
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Desactiva lógicamente un usuario' })
  @ApiParam({ name: 'id', description: 'ID UUID del usuario' })
  async remove(@Param('id') id: string, @CurrentUser() actor: AuthenticatedRequest['user']) {
    const user = await this.database.findActiveUserById(id)
    if (!user) throw new NotFoundException('Usuario no encontrado.')
    if (id === actor.sub) throw new BadRequestException('No puedes desactivar tu propia cuenta.')
    if (user.role === 'admin' && (await this.database.countActiveAdmins()) <= 1) {
      throw new BadRequestException('Debe existir al menos un administrador activo.')
    }
    await this.database.softDeleteUser(id)
    return { message: 'Usuario desactivado.' }
  }
}

// CRUD de pacientes y validación de correos duplicados.
@ApiTags('Pacientes')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('patients')
export class PatientsController {
  constructor(private readonly database: DatabaseService) {}

  @Get()
  @ApiOperation({ summary: 'Lista los pacientes activos' })
  list() {
    return this.database.listPatients()
  }

  @Post()
  @ApiOperation({ summary: 'Registra un nuevo paciente' })
  async create(@Body() body: PatientDto) {
    if (await this.database.patientEmailExists(body.email)) {
      throw new ConflictException('El correo ya pertenece a un paciente.')
    }
    const patient: PatientRecord = {
      id: randomUUID(),
      name: body.name.trim(),
      email: body.email.trim().toLowerCase(),
      phone: body.phone.trim(),
      birth: body.birth || '',
      notes: body.notes || '',
      deleted: false,
    }
    return this.database.createPatient(patient)
  }

  @Put(':id')
  @ApiOperation({ summary: 'Actualiza los datos de un paciente' })
  @ApiParam({ name: 'id', description: 'ID UUID del paciente' })
  async update(@Param('id') id: string, @Body() body: PatientDto) {
    const existing = await this.database.findActivePatientById(id)
    if (!existing) throw new NotFoundException('Paciente no encontrado.')
    if (await this.database.patientEmailExists(body.email, id)) {
      throw new ConflictException('El correo ya pertenece a un paciente.')
    }
    const updated = await this.database.updatePatient(id, {
      name: body.name.trim(),
      email: body.email.trim().toLowerCase(),
      phone: body.phone.trim(),
      birth: body.birth || '',
      notes: body.notes || '',
    })
    if (!updated) throw new NotFoundException('Paciente no encontrado.')
    return updated
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Desactiva lógicamente un paciente' })
  @ApiParam({ name: 'id', description: 'ID UUID del paciente' })
  async remove(@Param('id') id: string) {
    const deleted = await this.database.softDeletePatient(id)
    if (!deleted) throw new NotFoundException('Paciente no encontrado.')
    return { message: 'Paciente desactivado.' }
  }
}

// Directorio de odontólogos y reglas de administración.
@ApiTags('Odontólogos')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('doctors')
export class DoctorsController {
  constructor(private readonly database: DatabaseService) {}

  @Get()
  @ApiOperation({ summary: 'Lista los doctores activos' })
  list() {
    return this.database.listDoctors()
  }

  @Post()
  @Roles('admin')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Registra un nuevo doctor (solo admin)' })
  create(@Body() body: DoctorDto) {
    const doctor: DoctorRecord = {
      id: randomUUID(),
      name: body.name.trim(),
      specialty: body.specialty.trim(),
      email: body.email.trim().toLowerCase(),
      phone: body.phone.trim(),
      available: body.available ?? true,
      deleted: false,
    }
    return this.database.createDoctor(doctor)
  }

  @Put(':id')
  @Roles('admin')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Actualiza un doctor (solo admin)' })
  @ApiParam({ name: 'id', description: 'ID UUID del odontólogo' })
  async update(@Param('id') id: string, @Body() body: DoctorDto) {
    const updated = await this.database.updateDoctor(id, {
      name: body.name.trim(),
      specialty: body.specialty.trim(),
      email: body.email.trim().toLowerCase(),
      phone: body.phone.trim(),
      available: body.available,
    })
    if (!updated) throw new NotFoundException('Odontólogo no encontrado.')
    return updated
  }

  @Delete(':id')
  @Roles('admin')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Desactiva lógicamente un doctor (solo admin)' })
  @ApiParam({ name: 'id', description: 'ID UUID del odontólogo' })
  async remove(@Param('id') id: string) {
    const deleted = await this.database.softDeleteDoctor(id)
    if (!deleted) throw new NotFoundException('Odontólogo no encontrado.')
    return { message: 'Odontólogo desactivado.' }
  }
}

// Agenda, validación de relaciones y actualización de estados de citas.
@ApiTags('Citas')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('appointments')
export class AppointmentsController {
  constructor(private readonly database: DatabaseService) {}

  @Get()
  @ApiOperation({ summary: 'Lista las citas activas' })
  list() {
    return this.database.listAppointments()
  }

  @Post()
  @ApiOperation({ summary: 'Agenda una nueva cita' })
  async create(@Body() body: AppointmentDto) {
    if (!(await this.database.findActivePatientById(body.patientId))) {
      throw new BadRequestException('Selecciona un paciente activo.')
    }
    if (!(await this.database.findActiveDoctorById(body.doctorId))) {
      throw new BadRequestException('Selecciona un odontólogo activo.')
    }
    const appointment: AppointmentRecord = {
      id: randomUUID(),
      patientId: body.patientId,
      doctorId: body.doctorId,
      date: body.date,
      time: body.time,
      treatment: body.treatment.trim(),
      status: body.status || 'pendiente',
      notes: body.notes || '',
      deleted: false,
    }
    return this.database.createAppointment(appointment)
  }

  @Put(':id')
  @ApiOperation({ summary: 'Actualiza una cita existente' })
  @ApiParam({ name: 'id', description: 'ID UUID de la cita' })
  async update(@Param('id') id: string, @Body() body: AppointmentDto) {
    const existing = await this.database.findActiveAppointmentById(id)
    if (!existing) throw new NotFoundException('Cita no encontrada.')
    const [patient, doctor] = await Promise.all([
      this.database.findActivePatientById(body.patientId),
      this.database.findActiveDoctorById(body.doctorId),
    ])
    if (!patient || !doctor) {
      throw new BadRequestException('Selecciona un paciente y odontólogo activos.')
    }
    const updated = await this.database.updateAppointment(id, {
      patientId: body.patientId,
      doctorId: body.doctorId,
      date: body.date,
      time: body.time,
      treatment: body.treatment.trim(),
      status: body.status,
      notes: body.notes || '',
    })
    if (!updated) throw new NotFoundException('Cita no encontrada.')
    return updated
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Cambia el estado de una cita' })
  @ApiParam({ name: 'id', description: 'ID UUID de la cita' })
  async updateStatus(@Param('id') id: string, @Body() body: AppointmentStatusDto) {
    const updated = await this.database.updateAppointmentStatus(id, body.status)
    if (!updated) throw new NotFoundException('Cita no encontrada.')
    return updated
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Desactiva lógicamente una cita' })
  @ApiParam({ name: 'id', description: 'ID UUID de la cita' })
  async remove(@Param('id') id: string) {
    const deleted = await this.database.softDeleteAppointment(id)
    if (!deleted) throw new NotFoundException('Cita no encontrada.')
    return { message: 'Cita desactivada.' }
  }
}

// Generación del reporte PDF de citas.
@ApiTags('Reportes')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('reports')
export class ReportsController {
  constructor(private readonly database: DatabaseService) {}

  @Get('appointments.pdf')
  @ApiOperation({ summary: 'Descarga el reporte de citas en PDF' })
  @ApiProduces('application/pdf')
  @ApiResponse({ status: 200, description: 'Archivo PDF generado con la agenda de citas.' })
  async appointments(@Res() response: Response) {
    const rows = await this.database.getAppointmentsReportRows()
    const pdf = new PDFDocument({ size: 'A4', margin: 44 })
    const chunks: Buffer[] = []
    pdf.on('data', (chunk: Buffer) => chunks.push(chunk))
    const completed = new Promise<Buffer>((resolve, reject) => {
      pdf.on('end', () => resolve(Buffer.concat(chunks)))
      pdf.on('error', reject)
    })
    pdf.fontSize(20).fillColor('#267f73').text('Sonrisa · Reporte de citas')
    pdf.moveDown(0.35).fontSize(9).fillColor('#667').text(`Generado: ${new Date().toLocaleString('es-MX')}`)
    pdf.moveDown().fontSize(10).fillColor('#333')
    for (const row of rows) {
      const text = `${row.date} ${row.time} | ${row.patientName} | ${row.doctorName} | ${row.treatment} | ${row.status}`
      pdf.text(text, { width: 505 })
      pdf.moveDown(0.4)
    }
    if (!rows.length) pdf.text('No hay citas registradas.')
    pdf.end()
    response.setHeader('Content-Type', 'application/pdf')
    response.setHeader('Content-Disposition', 'attachment; filename="reporte-citas.pdf"')
    response.send(await completed)
  }
}

// Consulta de bitácora protegida para administradores.
@ApiTags('Auditoría')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
@Controller('access-logs')
export class AccessLogsController {
  constructor(private readonly database: DatabaseService) {}

  @Get()
  @ApiOperation({ summary: 'Lista la bitácora de ingresos, salidas e intentos fallidos (solo admin)' })
  list() {
    return this.database.listAccessLogs()
  }
}

// Comprobación de disponibilidad usada por despliegues y healthchecks.
@ApiTags('Estado')
@Controller('health')
export class HealthController {
  @Get()
  @ApiOperation({ summary: 'Verifica el estado de la API' })
  @ApiResponse({ status: 200, description: 'Servicio operativo.' })
  check() {
    return { status: 'ok', service: 'consultoriodent-api' }
  }
}
