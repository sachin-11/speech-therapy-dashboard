import { BadRequestException, Controller, Post, Query, Res, UseGuards } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import type { Response } from 'express';
import { TwilioSignatureGuard } from './twilio-signature.guard';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Twilio calls this webhook, not a browser - it's not part of the public
// API surface, so keep it out of Swagger.
@ApiExcludeController()
@Controller('twilio')
export class TwilioVoiceController {
  constructor(private readonly configService: ConfigService) {}

  @UseGuards(TwilioSignatureGuard)
  @Post('voice')
  handleVoice(@Query('sessionId') sessionId: string, @Res() res: Response) {
    if (!sessionId || !UUID_RE.test(sessionId)) {
      throw new BadRequestException('Missing or invalid sessionId query parameter');
    }

    const publicUrl = this.configService.get<string>('publicUrl')!;
    const streamUrl = `${publicUrl.replace(/^http/, 'ws')}/twilio/media-stream`;

    // <Start><Stream> runs the media stream ALONGSIDE the call rather than
    // replacing it (that's <Connect><Stream>, which hands the whole call
    // over to the stream and hangs up when it ends) - the call stays open
    // for <Say>/<Pause> while we listen in for transcription.
    const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Start>
    <Stream url="${streamUrl}">
      <Parameter name="sessionId" value="${sessionId}" />
    </Stream>
  </Start>
  <Say>You are now connected to your speech therapy session.</Say>
  <Pause length="3600" />
</Response>`;

    res.status(200).type('text/xml').send(twiml);
  }
}
