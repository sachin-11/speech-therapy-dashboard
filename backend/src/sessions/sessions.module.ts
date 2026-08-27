import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { SessionsController } from './sessions.controller';
import { SessionsService } from './sessions.service';
import { SessionsGateway } from './sessions.gateway';
import { TwilioVoiceController } from './twilio/twilio-voice.controller';
import { TwilioSignatureGuard } from './twilio/twilio-signature.guard';
import { TwilioMediaStreamServer } from './twilio/twilio-media-stream.server';
import { TranscriptionService } from './transcription/transcription.service';
import { SessionPresenceService } from './presence/session-presence.service';
import { TwilioOutboundService } from './twilio/twilio-outbound.service';

@Module({
  imports: [JwtModule.register({})],
  controllers: [SessionsController, TwilioVoiceController],
  providers: [
    SessionsService,
    SessionsGateway,
    TwilioSignatureGuard,
    TwilioMediaStreamServer,
    TranscriptionService,
    SessionPresenceService,
    TwilioOutboundService,
  ],
  exports: [SessionsService],
})
export class SessionsModule {}
