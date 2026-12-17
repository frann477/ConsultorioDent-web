import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator'
import type { AppointmentRecord, UserRecord } from '../infrastructure/database.service'

export const passwordStrength = (password: string) => {
  let score = 0
  if (password.length >= 8) score++
  if (/[A-Z]/.test(password)) score++
  if (/[0-9]/.test(password)) score++
  if (/[^A-Za-z0-9]/.test(password)) score++
  return score >= 2
}

export const safeUser = ({ passwordHash: _passwordHash, ...user }: UserRecord) => user

export class LoginDto {
  @ApiProperty({ example: 'admin@sonrisa.com' }) @IsEmail() email!: string
  @ApiProperty({ minLength: 1, maxLength: 128 }) @IsString() @MinLength(1) @MaxLength(128) password!: string
  @ApiProperty({ format: 'uuid' }) @IsString() captchaId!: string
  @ApiProperty({ minimum: 0 }) @IsInt() @Min(0) captchaAnswer!: number
}

export class EmailDto {
  @ApiProperty({ example: 'admin@sonrisa.com' }) @IsEmail() email!: string
}

export class ResetPasswordDto {
  @ApiProperty({ description: 'Token de recuperación enviado por correo' }) @IsString() token!: string
  @ApiProperty({ minLength: 8, maxLength: 128 }) @IsString() @MinLength(8) @MaxLength(128) password!: string
}

export class UserDto {
  @ApiProperty({ minLength: 2, maxLength: 100 }) @IsString() @MinLength(2) @MaxLength(100) @Matches(/\S/) name!: string
  @ApiProperty({ format: 'email' }) @IsEmail() email!: string
  @ApiProperty({ enum: ['admin', 'secretary'] }) @IsString() @IsIn(['admin', 'secretary']) role!: 'admin' | 'secretary'
  @ApiPropertyOptional({ minLength: 8, maxLength: 128 }) @IsOptional() @IsString() @MinLength(8) @MaxLength(128) password?: string
}

export class PatientDto {
  @ApiProperty({ minLength: 2, maxLength: 100 }) @IsString() @MinLength(2) @MaxLength(100) @Matches(/\S/) name!: string
  @ApiProperty({ format: 'email' }) @IsEmail() email!: string
  @ApiProperty({ pattern: '^(?=.*\\d)[+\\d\\s()-]{7,25}$' }) @IsString() @Matches(/^(?=.*\d)[+\d\s()-]{7,25}$/) phone!: string
  @ApiPropertyOptional({ format: 'date' }) @IsOptional() @IsDateString() birth?: string
  @ApiPropertyOptional({ maxLength: 1000 }) @IsOptional() @IsString() @MaxLength(1000) notes?: string
}

export class DoctorDto {
  @ApiProperty({ minLength: 2, maxLength: 100 }) @IsString() @MinLength(2) @MaxLength(100) @Matches(/\S/) name!: string
  @ApiProperty({ minLength: 2, maxLength: 100 }) @IsString() @MinLength(2) @MaxLength(100) @Matches(/\S/) specialty!: string
  @ApiProperty({ format: 'email' }) @IsEmail() email!: string
  @ApiProperty({ pattern: '^(?=.*\\d)[+\\d\\s()-]{7,25}$' }) @IsString() @Matches(/^(?=.*\d)[+\d\s()-]{7,25}$/) phone!: string
  @ApiPropertyOptional() @IsOptional() @IsBoolean() available?: boolean
}

export class AppointmentDto {
  @ApiProperty({ format: 'uuid' }) @IsString() patientId!: string
  @ApiProperty({ format: 'uuid' }) @IsString() doctorId!: string
  @ApiProperty({ format: 'date' }) @IsDateString() date!: string
  @ApiProperty({ example: '09:30' }) @IsString() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) time!: string
  @ApiProperty({ minLength: 2, maxLength: 120 }) @IsString() @MinLength(2) @MaxLength(120) @Matches(/\S/) treatment!: string
  @ApiPropertyOptional({ enum: ['pendiente', 'atendida', 'cancelada'] }) @IsOptional() @IsString() @IsIn(['pendiente', 'atendida', 'cancelada']) status?: AppointmentRecord['status']
  @ApiPropertyOptional({ maxLength: 1000 }) @IsOptional() @IsString() @MaxLength(1000) notes?: string
}

export class AppointmentStatusDto {
  @ApiProperty({ enum: ['pendiente', 'atendida', 'cancelada'] }) @IsString() @IsIn(['pendiente', 'atendida', 'cancelada']) status!: AppointmentRecord['status']
}
