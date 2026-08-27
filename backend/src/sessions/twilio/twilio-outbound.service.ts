import { Injectable, InternalServerErrorException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import twilio from 'twilio';

@Injectable()
export class TwilioOutboundService {
  // Built lazily, NOT in the constructor: the Twilio SDK validates
  // accountSid's format synchronously in its own constructor and throws if
  // it doesn't look real. Building it eagerly here means that throw happens
  // during Nest's dependency-injection bootstrap - with no real Twilio
  // account configured (the common case in dev, or for anyone not using
  // phone sessions), that crashes the ENTIRE backend on startup, not just
  // this one feature. Deferring construction to first real use means a
  // missing/placeholder credential only breaks the call, when it's
  // actually attempted.
  private client: ReturnType<typeof twilio> | null = null;

  constructor(private readonly configService: ConfigService) {}

  private getClient(): ReturnType<typeof twilio> {
    if (this.client) return this.client;

    const accountSid = this.configService.get<string>('twilio.accountSid');
    const authToken = this.configService.get<string>('twilio.authToken');
    if (!accountSid || !authToken) {
      throw new ServiceUnavailableException('Twilio is not configured (TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN)');
    }

    try {
      this.client = twilio(accountSid, authToken);
    } catch (error) {
      throw new ServiceUnavailableException(`Twilio client could not be created: ${(error as Error).message}`);
    }
    return this.client;
  }

  /**
   * Dials the patient's phone and, once they pick up, points Twilio at our
   * /twilio/voice webhook with this sessionId - that's what starts the
   * media stream that feeds TranscriptionService. We're the caller here;
   * the patient is the one whose phone rings.
   */
  async callPatient(toPhoneNumber: string, sessionId: string): Promise<string> {
    const from = this.configService.get<string>('twilio.phoneNumber');
    const publicUrl = this.configService.get<string>('publicUrl');
    if (!from) {
      throw new ServiceUnavailableException('TWILIO_PHONE_NUMBER is not configured');
    }

    const client = this.getClient();

    try {
      const call = await client.calls.create({
        to: toPhoneNumber,
        from,
        url: `${publicUrl}/twilio/voice?sessionId=${sessionId}`,
      });
      return call.sid;
    } catch (error) {
      // Twilio's client throws its own RestException with a useful message
      // (bad number, unverified trial destination, insufficient balance,
      // etc.) - surface that instead of a generic 500.
      throw new InternalServerErrorException((error as Error).message || 'Could not place the call');
    }
  }
}
