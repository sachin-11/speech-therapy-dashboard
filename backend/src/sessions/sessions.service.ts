import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Role, SessionStatus, type SpeechSession } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateSessionDto } from './dto/create-session.dto';
import { UpdateNotesDto } from './dto/update-notes.dto';
import { SessionPresenceService } from './presence/session-presence.service';
import { TwilioOutboundService } from './twilio/twilio-outbound.service';
import type { JwtPayload } from '../auth/types/jwt-payload.type';

export interface SessionLifecycleEvent {
  sessionId: string;
  status: SessionStatus;
  startedAt: Date | null;
  endedAt: Date | null;
}

@Injectable()
export class SessionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly presenceService: SessionPresenceService,
    private readonly twilioOutboundService: TwilioOutboundService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async create(dto: CreateSessionDto, requester: JwtPayload) {
    const patient = await this.prisma.patient.findUnique({ where: { id: dto.patientId } });
    if (!patient) {
      throw new NotFoundException('Patient not found');
    }
    this.assertOwnsPatient(patient.therapistId, requester);

    return this.prisma.speechSession.create({
      data: { patientId: dto.patientId, notes: dto.notes },
    });
  }

  async findById(id: string, requester: JwtPayload) {
    const session = await this.findByIdUnchecked(id);
    this.assertOwnsPatient(session.patient.therapistId, requester);
    return session;
  }

  async start(id: string, requester: JwtPayload) {
    const session = await this.findById(id, requester);
    return this.transitionToInProgress(session);
  }

  async end(id: string, requester: JwtPayload) {
    const session = await this.findById(id, requester);
    return this.transitionToEnded(session);
  }

  async updateNotes(id: string, dto: UpdateNotesDto, requester: JwtPayload) {
    const session = await this.findById(id, requester);
    return this.prisma.speechSession.update({
      where: { id: session.id },
      data: { notes: dto.notes },
    });
  }

  /**
   * Dials the patient's phone via Twilio; when they pick up, Twilio hits
   * our /twilio/voice webhook with this sessionId and the media stream
   * (Step C) takes it from there. We never call sessionsService.start()
   * ourselves here - the session only flips to IN_PROGRESS once Twilio's
   * stream actually starts (see TwilioMediaStreamServer.handleStart), which
   * is the real signal that audio is flowing, not just that the phone rang.
   */
  async initiateCall(id: string, requester: JwtPayload) {
    const session = await this.findById(id, requester);
    if (!session.patient.phone) {
      throw new BadRequestException('This patient has no phone number on file');
    }

    const callSid = await this.twilioOutboundService.callPatient(session.patient.phone, session.id);
    return { callSid };
  }

  /**
   * List a patient's sessions, most recent first - the data behind a
   * session-history/review screen.
   */
  async findAllForPatient(patientId: string, requester: JwtPayload) {
    const patient = await this.prisma.patient.findUnique({ where: { id: patientId } });
    if (!patient) {
      throw new NotFoundException('Patient not found');
    }
    this.assertOwnsPatient(patient.therapistId, requester);

    return this.prisma.speechSession.findMany({
      where: { patientId },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Appends one final transcript segment to the session's saved transcript.
   * Called from SessionsGateway's session.transcript listener, which can
   * fire several times in quick succession for the same session - a plain
   * "read current value, concatenate, write back" would risk a lost update
   * if two calls overlap (the DB round-trip is real async time, so a second
   * call can start before the first's write lands). `$executeRaw` does the
   * append atomically in the database itself, so there's nothing to race.
   */
  async appendTranscript(sessionId: string, text: string) {
    await this.prisma.$executeRaw`
      UPDATE "SpeechSession"
      SET transcript = COALESCE(transcript, '') || ${`${text} `}
      WHERE id = ${sessionId}
    `;
  }

  /**
   * Ownership-free variants for the Twilio media-stream path: a phone call
   * has no JWT-authenticated user attached to it, so there's no `requester`
   * to check against a patient's therapist. Authenticity there comes from
   * Twilio's request signature (see TwilioSignatureGuard) instead - by the
   * time a call reaches these methods, we already trust it's really Twilio,
   * and the sessionId came from a `<Parameter>` we ourselves put in the
   * TwiML, not from arbitrary caller input.
   */
  async startUnchecked(id: string) {
    return this.transitionToInProgress(await this.findByIdUnchecked(id));
  }

  async endUnchecked(id: string) {
    return this.transitionToEnded(await this.findByIdUnchecked(id));
  }

  /**
   * Sessions Redis currently considers live (see SessionPresenceService),
   * cross-referenced against Postgres for patient ownership - a THERAPIST
   * only sees their own patients' live sessions, ADMIN sees all.
   */
  async listActive(requester: JwtPayload) {
    const active = await this.presenceService.listActive();
    if (active.length === 0) return [];

    const liveSinceBySessionId = new Map(active.map((entry) => [entry.sessionId, entry.startedAt]));
    const sessions = await this.prisma.speechSession.findMany({
      where: { id: { in: [...liveSinceBySessionId.keys()] } },
      include: { patient: true },
    });

    return sessions
      .filter((session) => this.canAccessPatient(session.patient.therapistId, requester))
      .map((session) => ({
        id: session.id,
        patientId: session.patientId,
        patientName: session.patient.name,
        liveSince: liveSinceBySessionId.get(session.id),
      }));
  }

  private async findByIdUnchecked(id: string) {
    const session = await this.prisma.speechSession.findUnique({
      where: { id },
      include: { patient: true },
    });
    if (!session) {
      throw new NotFoundException('Session not found');
    }
    return session;
  }

  private async transitionToInProgress(session: SpeechSession) {
    if (session.status === SessionStatus.ENDED) {
      throw new ConflictException('Session has already ended');
    }

    const current =
      session.status === SessionStatus.IN_PROGRESS
        ? session // idempotent: reconnecting client re-fires start, just rejoin
        : await this.prisma.speechSession.update({
            where: { id: session.id },
            data: { status: SessionStatus.IN_PROGRESS, startedAt: new Date() },
          });

    // Runs on the reconnect path too, refreshing the TTL - see
    // SessionPresenceService for why that matters.
    await this.presenceService.markLive(current.id, current.startedAt!);

    // Whoever triggered this - browser session:start, or Twilio's stream
    // actually connecting - the gateway's listener broadcasts it to
    // whoever is in the room. That's what lets a browser client that only
    // passively joined (session:join, see the phone-call flow) find out
    // the call was actually picked up, without the gateway needing to know
    // which path caused the transition.
    this.eventEmitter.emit('session.started', {
      sessionId: current.id,
      status: current.status,
      startedAt: current.startedAt,
      endedAt: current.endedAt,
    } satisfies SessionLifecycleEvent);

    return current;
  }

  private async transitionToEnded(session: SpeechSession) {
    if (session.status === SessionStatus.ENDED) {
      throw new ConflictException('Session has already ended');
    }

    const updated = await this.prisma.speechSession.update({
      where: { id: session.id },
      data: { status: SessionStatus.ENDED, endedAt: new Date() },
    });
    await this.presenceService.markEnded(updated.id);

    this.eventEmitter.emit('session.ended', {
      sessionId: updated.id,
      status: updated.status,
      startedAt: updated.startedAt,
      endedAt: updated.endedAt,
    } satisfies SessionLifecycleEvent);

    return updated;
  }

  private canAccessPatient(patientTherapistId: string, requester: JwtPayload): boolean {
    return requester.role === Role.ADMIN || (requester.role === Role.THERAPIST && requester.sub === patientTherapistId);
  }

  private assertOwnsPatient(patientTherapistId: string, requester: JwtPayload) {
    if (!this.canAccessPatient(patientTherapistId, requester)) {
      throw new ForbiddenException('You do not have access to this patient');
    }
  }
}
