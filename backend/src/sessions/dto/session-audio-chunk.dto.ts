import { IsInt, IsOptional, IsString, IsUUID, MinLength } from 'class-validator';

export class SessionAudioChunkDto {
  @IsUUID()
  sessionId: string;

  /** Base64-encoded audio bytes for this chunk. */
  @IsString()
  @MinLength(1)
  chunk: string;

  @IsOptional()
  @IsInt()
  seq?: number;
}
