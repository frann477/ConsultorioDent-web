import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  NotFoundException,
  Post,
  Req,
  ServiceUnavailableException,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger'
import { compare, hash } from 'bcryptjs'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import type { Request } from 'express'
import { AuthenticatedRequest, CurrentUser, JwtAuthGuard } from '../../security/auth'
import { DatabaseService } from '../../infrastructure/database.service'
import { EmailDto, LoginDto, passwordStrength, ResetPasswordDto, safeUser } from '../../presentation/dtos'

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
      const resetUrl = new URL(process.env.APP_URL || 'http://localhost:5173')
      resetUrl.pathname = '/'
      resetUrl.search = ''
      resetUrl.searchParams.set('reset', token)
      await this.sendRecoveryEmail(user.email, resetUrl.toString())
    }
    return { message: 'Si el correo está registrado, recibirás instrucciones para recuperar tu contraseña.' }
  }

  private async sendRecoveryEmail(email: string, resetUrl: string) {
    const apiKey = process.env.BREVO_API_KEY?.trim()
    if (!apiKey) {
      if (process.env.NODE_ENV === 'production') {
        throw new ServiceUnavailableException('Configura BREVO_API_KEY para enviar correos de recuperación.')
      }
      console.info(`Enlace de recuperación de ${email}: ${resetUrl}`)
      return
    }

    const senderEmail = process.env.BREVO_FROM_MAIL?.trim()
    if (!senderEmail) {
      throw new ServiceUnavailableException('Configura BREVO_FROM_MAIL con un remitente verificado en Brevo.')
    }

    const safeResetUrl = resetUrl
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
    const senderName = process.env.BREVO_FROM_NAME?.trim()
    let response: Response
    try {
      response = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          accept: 'application/json',
          'api-key': apiKey,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          sender: {
            email: senderEmail,
            ...(senderName ? { name: senderName } : {}),
          },
          to: [{ email }],
          subject: 'Recuperación de acceso a Sonrisa',
          textContent: `Restablece tu contraseña en 15 minutos: ${resetUrl}`,
          htmlContent: `
            <div style="font-family:Arial,sans-serif;line-height:1.6;color:#24324a;max-width:560px;margin:0 auto;padding:24px">
              <h1 style="font-size:22px">Recupera tu acceso a Sonrisa</h1>
              <p>Recibimos una solicitud para cambiar la contraseña de tu cuenta.</p>
              <p><a href="${safeResetUrl}" style="display:inline-block;background:#2368d8;color:#fff;padding:12px 20px;border-radius:6px;text-decoration:none">Crear nueva contraseña</a></p>
              <p>El enlace es de un solo uso y vence en 15 minutos.</p>
              <p>Si no solicitaste este cambio, puedes ignorar este mensaje.</p>
            </div>
          `,
        }),
        signal: AbortSignal.timeout(10_000),
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Error desconocido'
      console.error(`No se pudo conectar con Brevo para enviar la recuperación: ${message}`)
      throw new ServiceUnavailableException('No se pudo conectar con Brevo para enviar el correo de recuperación.')
    }

    if (!response.ok) {
      let errorDetails = 'sin detalles adicionales'
      const errorBody = await response.text()
      try {
        const brevoError = JSON.parse(errorBody) as { code?: unknown; message?: unknown }
        const code = typeof brevoError.code === 'string' ? brevoError.code : ''
        const message = typeof brevoError.message === 'string' ? brevoError.message : ''
        errorDetails = [code, message].filter(Boolean).join(': ') || errorDetails
      } catch {
        console.error(`Brevo devolvió una respuesta de error no JSON (HTTP ${response.status}).`)
      }
      console.error(`Brevo rechazó el correo de recuperación (HTTP ${response.status}): ${errorDetails}`)
      throw new ServiceUnavailableException(`Brevo rechazó el correo de recuperación (HTTP ${response.status}).`)
    }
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
