import { Module } from '@nestjs/common'
import { AccessLogsController } from './access-logs.controller'

@Module({ controllers: [AccessLogsController] })
export class AccessLogsModule {}
