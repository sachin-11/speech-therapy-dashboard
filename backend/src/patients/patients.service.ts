import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePatientDto } from './dto/create-patient.dto';
import type { JwtPayload } from '../auth/types/jwt-payload.type';

@Injectable()
export class PatientsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreatePatientDto, requester: JwtPayload) {
    return this.prisma.patient.create({
      data: {
        name: dto.name,
        dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : undefined,
        phone: dto.phone,
        notes: dto.notes,
        therapistId: requester.sub,
      },
    });
  }

  /** THERAPIST sees only their own patients; ADMIN sees everyone's. */
  async findAll(requester: JwtPayload) {
    const where = requester.role === Role.ADMIN ? {} : { therapistId: requester.sub };
    return this.prisma.patient.findMany({ where, orderBy: { name: 'asc' } });
  }

  async findById(id: string, requester: JwtPayload) {
    const patient = await this.prisma.patient.findUnique({ where: { id } });
    if (!patient) {
      throw new NotFoundException('Patient not found');
    }
    if (requester.role !== Role.ADMIN && patient.therapistId !== requester.sub) {
      throw new ForbiddenException('You do not have access to this patient');
    }
    return patient;
  }
}
