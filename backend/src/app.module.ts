import { Module } from '@nestjs/common'
import { JwtModule } from '@nestjs/jwt'
import { JwtAuthGuard, RolesGuard } from './security/auth'
import {
  AccessLogsController,
  AppointmentsController,
  AuthController,
  DoctorsController,
  HealthController,
  PatientsController,
  ReportsController,
  UsersController,
} from './presentation/app.controller'
import { DatabaseService } from './infrastructure/database.service'

// Composición del backend: enlaza rutas, controles de acceso y persistencia.
@Module({
  imports: [
    JwtModule.registerAsync({
      useFactory: () => ({
        secret: process.env.JWT_SECRET || 'development-secret-change-before-deploying',
        signOptions: { expiresIn: '8h' },
      }),
    }),
  ],
  controllers: [
    AuthController,
    UsersController,
    PatientsController,
    DoctorsController,
    AppointmentsController,
    ReportsController,
    AccessLogsController,
    HealthController,
  ],
  providers: [DatabaseService, JwtAuthGuard, RolesGuard],
})
export class AppModule {}
