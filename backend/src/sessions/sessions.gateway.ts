import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  WsException,
} from '@nestjs/websockets';
import { Logger, UseFilters, UsePipes, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { OnEvent } from '@nestjs/event-emitter';
import { Server, Socket } from 'socket.io';
import { SessionsService, type SessionLifecycleEvent } from './sessions.service';
import { SessionIdDto } from './dto/session-id.dto';
import { SessionAudioChunkDto } from './dto/session-audio-chunk.dto';
import { WsExceptionFilter } from './ws-exception.filter';
import { BROWSER_AUDIO_FORMAT, TranscriptionService, type TranscriptEvent } from './transcription/transcription.service';
import type { JwtPayload } from '../auth/types/jwt-payload.type';

function sessionRoom(sessionId: string) {
  return `session:${sessionId}`;
}

@WebSocketGateway({ namespace: '/sessions', cors: { origin: '*' } })
@UseFilters(WsExceptionFilter)
@UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))
export class SessionsGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(SessionsGateway.name);

  constructor(
    private readonly sessionsService: SessionsService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly transcriptionService: TranscriptionService,
  ) {}

  afterInit() {
    this.logger.log('Sessions WebSocket gateway initialized');
  }

  async handleConnection(client: Socket) {
    const token = client.handshake.auth?.token as string | undefined;
    if (!token) {
      client.emit('session:error', { message: 'Missing auth token' });
      client.disconnect(true);
      return;
    }

    try {
      const payload = await this.jwtService.verifyAsync<JwtPayload>(token, {
        secret: this.configService.get<string>('jwt.secret'),
      });
      client.data.user = payload;
      this.logger.log(`Client ${client.id} connected as ${payload.email}`);
    } catch {
      client.emit('session:error', { message: 'Invalid or expired token' });
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket) {
    this.logger.log(`Client ${client.id} disconnected`);
    // No auto-end here on purpose: a dropped connection (network blip, tab
    // reload, phone call hiccup) shouldn't kill a live therapy session.
    // Only an explicit session:end (below) transitions status to ENDED.
  }

  /**
   * Joins the room WITHOUT transitioning the session to IN_PROGRESS - used
   * by a browser that's only watching a phone-call session (Step: outbound
   * calling). session:start (below) would mark the session live the moment
   * the therapist's page loads, before the patient has even picked up;
   * here, the room join alone is enough to receive session:started (fired
   * once Twilio's stream actually connects), live transcript, and
   * session:ended.
   */
  @SubscribeMessage('session:join')
  async handleJoin(@ConnectedSocket() client: Socket, @MessageBody() dto: SessionIdDto) {
    const user = this.requireUser(client);
    await this.sessionsService.findById(dto.sessionId, user); // 404/ownership check only
    await client.join(sessionRoom(dto.sessionId));
  }

  @SubscribeMessage('session:start')
  async handleStart(@ConnectedSocket() client: Socket, @MessageBody() dto: SessionIdDto) {
    const user = this.requireUser(client);
    // Join BEFORE transitioning: the session.started listener below
    // broadcasts to the room as soon as the transition happens, and this
    // client needs to already be a member to receive its own echo of it.
    await client.join(sessionRoom(dto.sessionId));
    await this.sessionsService.start(dto.sessionId, user);
  }

  @SubscribeMessage('session:audio-chunk')
  async handleAudioChunk(@ConnectedSocket() client: Socket, @MessageBody() dto: SessionAudioChunkDto) {
    this.requireUser(client);

    if (!client.rooms.has(sessionRoom(dto.sessionId))) {
      throw new WsException('Join the session with session:start before sending audio');
    }

    try {
      await this.transcriptionService.transcribeChunk(dto.sessionId, Buffer.from(dto.chunk, 'base64'), BROWSER_AUDIO_FORMAT);
    } catch (error) {
      // A single bad/dropped chunk (or a still-connecting Deepgram socket)
      // shouldn't kill the audio stream - log and keep listening for the
      // next chunk rather than throwing, which would surface as a
      // session:error and could make the client think the session died.
      this.logger.warn(`Failed to forward audio chunk for session ${dto.sessionId}: ${(error as Error).message}`);
    }
  }

  @SubscribeMessage('session:end')
  async handleEnd(@ConnectedSocket() client: Socket, @MessageBody() dto: SessionIdDto) {
    const user = this.requireUser(client);
    await this.sessionsService.end(dto.sessionId, user);
    await this.transcriptionService.endSession(dto.sessionId);
  }

  /** Fired by SessionsService for ANY path that starts a session - browser session:start, or Twilio's stream connecting. */
  @OnEvent('session.started')
  handleSessionStartedEvent(event: SessionLifecycleEvent) {
    this.server.to(sessionRoom(event.sessionId)).emit('session:started', {
      sessionId: event.sessionId,
      status: event.status,
      startedAt: event.startedAt,
    });
  }

  /** Fired by SessionsService for ANY path that ends a session - browser session:end, Twilio's stream stopping, or the REST PATCH :id/end. */
  @OnEvent('session.ended')
  async handleSessionEndedEvent(event: SessionLifecycleEvent) {
    this.server.to(sessionRoom(event.sessionId)).emit('session:ended', {
      sessionId: event.sessionId,
      status: event.status,
      endedAt: event.endedAt,
    });
    await this.server.in(sessionRoom(event.sessionId)).socketsLeave(sessionRoom(event.sessionId));
  }

  /** TranscriptionService (Step D) emits this per speech-to-text result, from either audio source. */
  @OnEvent('session.transcript')
  handleTranscriptEvent(event: TranscriptEvent) {
    this.server.to(sessionRoom(event.sessionId)).emit('session:transcript', { text: event.text, isFinal: event.isFinal });

    // Only finals get persisted - interim results are revised/superseded
    // moments later (see useSessionSocket on the frontend) and would just
    // leave fragments of half-finished sentences baked into the saved
    // transcript if we saved every one of them.
    if (event.isFinal) {
      this.sessionsService.appendTranscript(event.sessionId, event.text).catch((error: Error) => {
        this.logger.warn(`Failed to persist transcript for session ${event.sessionId}: ${error.message}`);
      });
    }
  }

  private requireUser(client: Socket): JwtPayload {
    const user = client.data.user as JwtPayload | undefined;
    if (!user) {
      throw new WsException('Not authenticated');
    }
    return user;
  }
}
