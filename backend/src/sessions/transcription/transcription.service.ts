import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { DeepgramClient, ListenV1Encoding, ListenV1Model } from '@deepgram/sdk';
import { SessionPresenceService } from '../presence/session-presence.service';

export interface AudioFormat {
  encoding: (typeof ListenV1Encoding)[keyof typeof ListenV1Encoding];
  sampleRate: number;
  channels: number;
}

export interface TranscriptEvent {
  sessionId: string;
  text: string;
  isFinal: boolean;
}

// Twilio phone audio: 8kHz mono mu-law, fixed by the telephony format
// itself (see TwilioMediaStreamServer). No conversion needed - Deepgram
// accepts mu-law natively.
export const TWILIO_AUDIO_FORMAT: AudioFormat = {
  encoding: ListenV1Encoding.Mulaw,
  sampleRate: 8000,
  channels: 1,
};

// Browser mic audio, once Step F/G capture raw PCM off the same
// AudioContext already used for the waveform (see useLiveWaveform) rather
// than a compressed MediaRecorder format - keeps both ingestion paths in
// the simple/uncompressed PCM family.
export const BROWSER_AUDIO_FORMAT: AudioFormat = {
  encoding: ListenV1Encoding.Linear16,
  sampleRate: 16000,
  channels: 1,
};

@Injectable()
export class TranscriptionService implements OnModuleDestroy {
  private readonly logger = new Logger(TranscriptionService.name);
  private readonly deepgram: DeepgramClient;
  // sessionId -> in-flight/open connection. A Promise (not the resolved
  // socket) so concurrent chunks arriving before the first `connect()`
  // resolves all await the SAME connection instead of racing to open two.
  private readonly connections = new Map<string, ReturnType<DeepgramClient['listen']['v1']['connect']>>();

  constructor(
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    private readonly presenceService: SessionPresenceService,
  ) {
    this.deepgram = new DeepgramClient({ apiKey: this.configService.get<string>('deepgram.apiKey') });
  }

  async transcribeChunk(sessionId: string, chunk: Buffer, format: AudioFormat) {
    // Audio is flowing for this session right now - this is the one place
    // both ingestion paths (browser WS, Twilio media stream) converge, so
    // it's the natural spot for the liveness heartbeat (see
    // SessionPresenceService.touch). Fire-and-forget: a Redis hiccup here
    // shouldn't block transcription.
    void this.presenceService.touch(sessionId);

    const socket = await this.getOrCreateConnection(sessionId, format);
    socket.sendMedia(chunk);
  }

  async endSession(sessionId: string) {
    const pending = this.connections.get(sessionId);
    this.connections.delete(sessionId);
    if (!pending) return;

    const socket = await pending.catch(() => null);
    // Best-effort: the socket may already be closed (bad/expired API key,
    // Deepgram-side disconnect, network blip) - ending a session must never
    // fail just because its transcription connection already died.
    try {
      socket?.sendCloseStream({ type: 'CloseStream' });
      socket?.close();
    } catch (error) {
      this.logger.warn(`Error closing Deepgram connection for session ${sessionId}: ${(error as Error).message}`);
    }
  }

  onModuleDestroy() {
    for (const [sessionId] of this.connections) {
      void this.endSession(sessionId);
    }
  }

  private getOrCreateConnection(sessionId: string, format: AudioFormat) {
    const existing = this.connections.get(sessionId);
    if (existing) return existing;

    const connecting = this.deepgram.listen.v1
      .connect({
        model: ListenV1Model.Nova3Medical,
        encoding: format.encoding,
        sample_rate: format.sampleRate,
        channels: format.channels,
        interim_results: 'true',
        smart_format: 'true',
        punctuate: 'true',
      })
      .then(async (socket) => {
        socket.on('message', (message) => {
          if (message.type !== 'Results') return;
          const text = message.channel.alternatives[0]?.transcript;
          if (!text) return; // Deepgram sends empty-transcript Results during silence

          const event: TranscriptEvent = { sessionId, text, isFinal: message.is_final ?? false };
          this.eventEmitter.emit('session.transcript', event);
        });

        socket.on('error', (error) => {
          this.logger.error(`Deepgram error for session ${sessionId}: ${error.message}`);
        });

        socket.on('close', () => {
          this.logger.log(`Deepgram connection closed for session ${sessionId}`);
          this.connections.delete(sessionId);
        });

        // `deepgram.listen.v1.connect(...)` only CONSTRUCTS the socket - it
        // is not actually connected yet (readyState stays CLOSED) until you
        // call `.connect()` on it and await `.waitForOpen()`. This isn't in
        // the top-level method's obvious surface; it only shows up in the
        // SDK README's usage example. Skip it and every `sendMedia()` call
        // fails immediately with "Socket is not open" - with no 'error' or
        // 'close' event ever firing to explain why, since the socket was
        // never opened in the first place, not opened-then-closed.
        socket.connect();
        await socket.waitForOpen();
        this.logger.log(`Deepgram connection open for session ${sessionId}`);

        return socket;
      });

    connecting.catch((error: Error) => {
      this.logger.error(`Deepgram connection failed for session ${sessionId}: ${error.message}`);
      this.connections.delete(sessionId);
    });

    this.connections.set(sessionId, connecting);
    return connecting;
  }
}
