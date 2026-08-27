import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { GetUser } from '../auth/decorators/get-user.decorator';
import type { JwtPayload } from '../auth/types/jwt-payload.type';
import { SessionsService } from './sessions.service';
import { CreateSessionDto } from './dto/create-session.dto';
import { UpdateNotesDto } from './dto/update-notes.dto';

@ApiTags('sessions')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.THERAPIST, Role.ADMIN)
@Controller('sessions')
export class SessionsController {
  constructor(private readonly sessionsService: SessionsService) {}

  @ApiOperation({ summary: 'Create a session for a patient (status: SCHEDULED)' })
  @ApiResponse({ status: 201, description: 'Session created' })
  @ApiResponse({ status: 404, description: 'Patient not found' })
  @Post()
  create(@Body() dto: CreateSessionDto, @GetUser() user: JwtPayload) {
    return this.sessionsService.create(dto, user);
  }

  @ApiOperation({ summary: "List a patient's sessions, most recent first" })
  @ApiResponse({ status: 200, description: 'Sessions' })
  @ApiResponse({ status: 404, description: 'Patient not found' })
  @Get()
  findAllForPatient(@Query('patientId', ParseUUIDPipe) patientId: string, @GetUser() user: JwtPayload) {
    return this.sessionsService.findAllForPatient(patientId, user);
  }

  @ApiOperation({ summary: 'List sessions currently live (Redis-tracked), scoped to what the requester can access' })
  @ApiResponse({ status: 200, description: 'Active sessions' })
  @Get('active')
  listActive(@GetUser() user: JwtPayload) {
    return this.sessionsService.listActive(user);
  }

  @ApiOperation({ summary: 'Get a session by id' })
  @ApiResponse({ status: 200, description: 'Session found' })
  @ApiResponse({ status: 404, description: 'Session not found' })
  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string, @GetUser() user: JwtPayload) {
    return this.sessionsService.findById(id, user);
  }

  @ApiOperation({ summary: 'Replace session notes (used by the live notes editor auto-save)' })
  @ApiResponse({ status: 200, description: 'Notes updated' })
  @Patch(':id/notes')
  updateNotes(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateNotesDto, @GetUser() user: JwtPayload) {
    return this.sessionsService.updateNotes(id, dto, user);
  }

  @ApiOperation({ summary: "Call the patient's phone via Twilio to start this session" })
  @ApiResponse({ status: 201, description: 'Call placed' })
  @ApiResponse({ status: 400, description: 'Patient has no phone number on file' })
  @Post(':id/call')
  initiateCall(@Param('id', ParseUUIDPipe) id: string, @GetUser() user: JwtPayload) {
    return this.sessionsService.initiateCall(id, user);
  }

  @ApiOperation({ summary: 'End a session' })
  @ApiResponse({ status: 200, description: 'Session ended' })
  @ApiResponse({ status: 409, description: 'Session already ended' })
  @Patch(':id/end')
  end(@Param('id', ParseUUIDPipe) id: string, @GetUser() user: JwtPayload) {
    return this.sessionsService.end(id, user);
  }
}
