import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger'
import { randomUUID } from 'node:crypto'
import { JwtAuthGuard, Roles, RolesGuard } from '../../security/auth'
import { DatabaseService, type DoctorRecord } from '../../infrastructure/database.service'
import { DoctorDto } from '../../presentation/dtos'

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
