import {
  BadRequestException,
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
import { hash } from 'bcryptjs'
import { randomUUID } from 'node:crypto'
import { AuthenticatedRequest, CurrentUser, JwtAuthGuard, Roles, RolesGuard } from '../../security/auth'
import { DatabaseService, type UserRecord } from '../../infrastructure/database.service'
import { passwordStrength, safeUser, UserDto } from '../../presentation/dtos'

@ApiTags('Usuarios')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
@Controller('users')
export class UsersController {
  constructor(private readonly database: DatabaseService) {}

  @Get()
  @ApiOperation({ summary: 'Lista los usuarios activos' })
  async list() {
    const users = await this.database.listUsers()
    return users.map(safeUser)
  }

  @Post()
  @ApiOperation({ summary: 'Crea un nuevo usuario con contraseña encriptada' })
  async create(@Body() body: UserDto) {
    if (!body.password || !passwordStrength(body.password)) {
      throw new BadRequestException('La contraseña debe ser intermedia o fuerte.')
    }
    if (await this.database.userEmailExists(body.email)) {
      throw new ConflictException('El correo ya está registrado.')
    }
    const user: UserRecord = {
      id: randomUUID(),
      name: body.name.trim(),
      email: body.email.trim().toLowerCase(),
      role: body.role,
      passwordHash: await hash(body.password, 12),
      status: 'active',
      deleted: false,
    }
    await this.database.createUser(user)
    return safeUser(user)
  }

  @Put(':id')
  @ApiOperation({ summary: 'Actualiza los datos o rol de un usuario' })
  @ApiParam({ name: 'id', description: 'ID UUID del usuario' })
  async update(@Param('id') id: string, @Body() body: UserDto, @CurrentUser() actor: AuthenticatedRequest['user']) {
    const existing = await this.database.findActiveUserById(id)
    if (!existing) throw new NotFoundException('Usuario no encontrado.')
    if (await this.database.userEmailExists(body.email, id)) {
      throw new ConflictException('El correo ya está registrado.')
    }
    if (id === actor.sub && body.role !== 'admin') {
      throw new BadRequestException('No puedes quitarte el permiso de administrador.')
    }
    let passwordHash: string | undefined
    if (body.password) {
      if (!passwordStrength(body.password)) {
        throw new BadRequestException('La contraseña debe ser intermedia o fuerte.')
      }
      passwordHash = await hash(body.password, 12)
    }
    const updated = await this.database.updateUser(id, {
      name: body.name.trim(),
      email: body.email.trim().toLowerCase(),
      role: body.role,
      passwordHash,
    })
    if (!updated) throw new NotFoundException('Usuario no encontrado.')
    return safeUser(updated)
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Desactiva lógicamente un usuario' })
  @ApiParam({ name: 'id', description: 'ID UUID del usuario' })
  async remove(@Param('id') id: string, @CurrentUser() actor: AuthenticatedRequest['user']) {
    const user = await this.database.findActiveUserById(id)
    if (!user) throw new NotFoundException('Usuario no encontrado.')
    if (id === actor.sub) throw new BadRequestException('No puedes desactivar tu propia cuenta.')
    if (user.role === 'admin' && (await this.database.countActiveAdmins()) <= 1) {
      throw new BadRequestException('Debe existir al menos un administrador activo.')
    }
    await this.database.softDeleteUser(id)
    return { message: 'Usuario desactivado.' }
  }
}
