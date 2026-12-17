import { Controller, Get, UseGuards } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger'
import { JwtAuthGuard, Roles, RolesGuard } from '../../security/auth'
import { DatabaseService } from '../../infrastructure/database.service'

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
