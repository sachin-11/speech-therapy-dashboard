import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { WebSocketServer, type RawData, type WebSocket } from 'ws';
import { SessionsService } from '../sessions.service';
import { TWILIO_AUDIO_FORMAT, TranscriptionService } from '../transcription/transcription.service';

interface TwilioConnectedMessage {
  event: 'connected';
}

interface TwilioStartMessage {
  event: 'start';
  start: {
    streamSid: string;
    callSid: string;
    customParameters?: Record<string, string>;
    mediaFormat: { encoding: string; sampleRate: number; channels: number };
  };
}

interface TwilioMediaMessage {
  event: 'media';
  media: { track: string; chunk: string; timestamp: string; payload: string };
}

interface TwilioStopMessage {
  event: 'stop';
  stop: { callSid: string; streamSid: string };
}

type TwilioMessage = TwilioConnectedMessage | TwilioStartMessage | TwilioMediaMessage | TwilioStopMessage;

/**
 * Twilio Media Streams speaks plain WebSocket + JSON text frames - NOT the
 * Socket.io protocol our SessionsGateway (Step B) uses. A Socket.io server
 * only understands Socket.io's own handshake (its `/socket.io/` path,
 * `EIO=`/`transport=` query params, packet framing on top of WS); a client
 * that just opens a bare WebSocket to it - which is exactly what Twilio
 * does - never completes that handshake. So this has to be a second,
 * independent `ws` server mounted on a different path of the same HTTP
 * server; Socket.io and this one don't collide because each only claims
 * upgrade requests for its own path.
 */
@Injectable()
export class TwilioMediaStreamServer implements OnModuleInit {
  private readonly logger = new Logger(TwilioMediaStreamServer.name);
  private readonly sessionIdBySocket = new WeakMap<WebSocket, string>();

  constructor(
    private readonly httpAdapterHost: HttpAdapterHost,
    private readonly sessionsService: SessionsService,
    private readonly transcriptionService: TranscriptionService,
  ) {}

  onModuleInit() {
    const httpServer = this.httpAdapterHost.httpAdapter.getHttpServer();

    // IMPORTANT: `new WebSocketServer({ server, path })` looks like the
    // simple way to attach this, but it isn't safe on a server that also
    // runs Socket.io (our SessionsGateway, Step B): `ws` auto-registers an
    // 'upgrade' listener that runs for EVERY upgrade request on that server,
    // and on a path mismatch it calls abortHandshake() - which destroys the
    // socket - instead of leaving it alone. That silently killed Socket.io's
    // own upgrade requests (path /socket.io/), breaking Step B's gateway
    // entirely. `noServer: true` + a manual 'upgrade' listener that only
    // acts on a path match (and otherwise just returns, leaving the socket
    // untouched for Socket.io's own listener) avoids that collision.
    const wss = new WebSocketServer({ noServer: true });

    httpServer.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
      const { pathname } = new URL(req.url ?? '', 'http://localhost');
      if (pathname !== '/twilio/media-stream') return;
      wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
    });

    wss.on('connection', (socket) => this.handleConnection(socket));
    this.logger.log('Twilio media stream listening at /twilio/media-stream');
  }

  private handleConnection(socket: WebSocket) {
    socket.on('message', (raw) => void this.handleMessage(socket, raw));
    socket.on('close', () => this.sessionIdBySocket.delete(socket));
  }

  private async handleMessage(socket: WebSocket, raw: RawData) {
    let message: TwilioMessage;
    try {
      message = JSON.parse(raw.toString());
    } catch {
      this.logger.warn('Received non-JSON message on Twilio media stream');
      return;
    }

    switch (message.event) {
      case 'connected':
        this.logger.log('Twilio media stream connected');
        return;
      case 'start':
        return this.handleStart(socket, message);
      case 'media':
        return this.handleMedia(socket, message);
      case 'stop':
        return this.handleStop(socket, message);
    }
  }

  private async handleStart(socket: WebSocket, message: TwilioStartMessage) {
    const sessionId = message.start.customParameters?.sessionId;
    if (!sessionId) {
      this.logger.warn(`Stream ${message.start.streamSid} started without a sessionId parameter - closing`);
      socket.close();
      return;
    }

    try {
      // No JWT requester here - a phone call has no logged-in browser
      // session. TwilioSignatureGuard already verified this call came from
      // Twilio; that's the authentication for this whole path.
      await this.sessionsService.startUnchecked(sessionId);
    } catch (error) {
      this.logger.error(`Could not start session ${sessionId} from Twilio stream: ${(error as Error).message}`);
      socket.close();
      return;
    }

    this.sessionIdBySocket.set(socket, sessionId);
    const { encoding, sampleRate, channels } = message.start.mediaFormat;
    this.logger.log(`Stream ${message.start.streamSid} bound to session ${sessionId} (${encoding} @ ${sampleRate}Hz, ${channels}ch)`);
  }

  private async handleMedia(socket: WebSocket, message: TwilioMediaMessage) {
    const sessionId = this.sessionIdBySocket.get(socket);
    if (!sessionId) return; // media before/without a valid start - ignore

    try {
      await this.transcriptionService.transcribeChunk(
        sessionId,
        Buffer.from(message.media.payload, 'base64'),
        TWILIO_AUDIO_FORMAT,
      );
    } catch (error) {
      this.logger.warn(`Failed to forward Twilio audio chunk for session ${sessionId}: ${(error as Error).message}`);
    }
  }

  private async handleStop(socket: WebSocket, message: TwilioStopMessage) {
    const sessionId = this.sessionIdBySocket.get(socket);
    if (sessionId) {
      await this.transcriptionService.endSession(sessionId);
      await this.sessionsService.endUnchecked(sessionId).catch((error: Error) => {
        this.logger.warn(`Could not end session ${sessionId} from Twilio stream stop: ${error.message}`);
      });
    }
    this.logger.log(`Stream ${message.stop.streamSid} stopped`);
  }
}
