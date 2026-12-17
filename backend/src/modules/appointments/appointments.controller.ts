import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger'
import { randomUUID } from 'node:crypto'
import { JwtAuthGuard } from '../../security/auth'
import { DatabaseService, type AppointmentRecord } from '../../infrastructure/database.service'
import { AppointmentDto, AppointmentStatusDto } from '../../presentation/dtos'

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
