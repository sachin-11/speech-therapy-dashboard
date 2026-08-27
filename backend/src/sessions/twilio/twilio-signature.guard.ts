import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import twilio from 'twilio';

@Injectable()
export class TwilioSignatureGuard implements CanActivate {
  constructor(private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const signature = request.headers['x-twilio-signature'];
    const authToken = this.configService.get<string>('twilio.authToken');
    const publicUrl = this.configService.get<string>('publicUrl');

    if (!authToken || !publicUrl) {
      throw new UnauthorizedException('Twilio integration is not configured');
    }
    if (typeof signature !== 'string') {
      throw new UnauthorizedException('Missing Twilio signature');
    }

    // Twilio signs the exact public URL it called, including query string.
    // Behind a proxy/tunnel (ngrok, load balancer) this MUST be the
    // externally-visible URL - req.originalUrl alone is only the path.
    const url = `${publicUrl}${request.originalUrl}`;

    const isValid = twilio.validateRequest(authToken, signature, url, request.body as Record<string, string>);
    if (!isValid) {
      throw new UnauthorizedException('Invalid Twilio signature');
    }
    return true;
  }
}
