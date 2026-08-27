import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { GetUser } from '../auth/decorators/get-user.decorator';
import type { JwtPayload } from '../auth/types/jwt-payload.type';
import { PatientsService } from './patients.service';
import { CreatePatientDto } from './dto/create-patient.dto';

@ApiTags('patients')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.THERAPIST, Role.ADMIN)
@Controller('patients')
export class PatientsController {
  constructor(private readonly patientsService: PatientsService) {}

  @ApiOperation({ summary: 'Add a patient (owned by the creating therapist)' })
  @ApiResponse({ status: 201, description: 'Patient created' })
  @Post()
  create(@Body() dto: CreatePatientDto, @GetUser() user: JwtPayload) {
    return this.patientsService.create(dto, user);
  }

  @ApiOperation({ summary: "List patients (THERAPIST: own patients, ADMIN: everyone's)" })
  @ApiResponse({ status: 200, description: 'Patients' })
  @Get()
  findAll(@GetUser() user: JwtPayload) {
    return this.patientsService.findAll(user);
  }

  @ApiOperation({ summary: 'Get a patient by id' })
  @ApiResponse({ status: 200, description: 'Patient found' })
  @ApiResponse({ status: 404, description: 'Patient not found' })
  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string, @GetUser() user: JwtPayload) {
    return this.patientsService.findById(id, user);
  }
}
