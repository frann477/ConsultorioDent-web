import { Controller, Get } from '@nestjs/common'
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger'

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
