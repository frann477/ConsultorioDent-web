import { Module } from '@nestjs/common'
import { AccessLogsModule } from './modules/access-logs/access-logs.module'
import { AppointmentsModule } from './modules/appointments/appointments.module'
import { AuthModule } from './modules/auth/auth.module'
import { DatabaseModule } from './infrastructure/database.module'
import { DoctorsModule } from './modules/doctors/doctors.module'
import { HealthModule } from './modules/health/health.module'
import { PatientsModule } from './modules/patients/patients.module'
import { ReportsModule } from './modules/reports/reports.module'
import { SecurityModule } from './security/security.module'
import { UsersModule } from './modules/users/users.module'

@Module({
  imports: [
    DatabaseModule,
    SecurityModule,
    AuthModule,
    PatientsModule,
    DoctorsModule,
    AppointmentsModule,
    UsersModule,
    ReportsModule,
    AccessLogsModule,
    HealthModule,
  ],
})
export class AppModule {}
