import {
  Body,
  ConflictException,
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
import { JwtAuthGuard } from '../../security/auth'
import { DatabaseService, type PatientRecord } from '../../infrastructure/database.service'
import { PatientDto } from '../../presentation/dtos'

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
